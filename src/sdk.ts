import { EventEmitter } from "node:events";
import { SettingsCache } from "./cache.js";
import { BotGateApiError, HttpClient } from "./http.js";
import type {
  BotGateErrorCode,
  BotGateLogger,
  BotGateSdkConfig,
  BotGateSdkError,
  BotGateSdkEvents,
  GuildSettings,
} from "./types.js";

const DEFAULT_API_URL = "https://api-bot.botgate.com.br";
const DEFAULT_TTL_SECONDS = 300;
const DEFAULT_MAX_CACHE = 1000;
const RETRY_AFTER_ERROR_MS = 30_000; // falha de rede/servidor: espera 30 s para tentar o mesmo servidor de novo
const RETRY_AFTER_LIMIT_MS = 60_000; // 429: espera 1 min
const RETRY_AFTER_INVALID_KEY_MS = 5 * 60_000; // 401: espera 5 min
const WARN_EVERY_MS = 60_000; // o mesmo aviso no máximo 1 vez por minuto
const SNOWFLAKE = /^\d{15,25}$/;

function makeLogger(
  custom: Partial<BotGateLogger> | undefined,
  debug: boolean,
): BotGateLogger {
  const prefix = "[BotGate SDK]";
  return {
    debug: (message, data) => {
      if (!debug) return;
      if (custom?.debug) return custom.debug(message, data);
      console.log(`${prefix} [${new Date().toISOString()}] ${message}`);
    },
    warn: (message, data) =>
      custom?.warn
        ? custom.warn(message, data)
        : console.warn(`${prefix} ${message}`),
    error: (message, data) =>
      custom?.error
        ? custom.error(message, data)
        : console.error(`${prefix} ${message}`),
  };
}

interface SdkGuildData {
  guildId: string;
  settings: GuildSettings;
  updatedAt: string | null;
  cacheTtl: number;
}

export interface BotGateSDK {
  on<K extends keyof BotGateSdkEvents>(
    event: K,
    listener: (...args: BotGateSdkEvents[K]) => void,
  ): this;
  once<K extends keyof BotGateSdkEvents>(
    event: K,
    listener: (...args: BotGateSdkEvents[K]) => void,
  ): this;
  off<K extends keyof BotGateSdkEvents>(
    event: K,
    listener: (...args: BotGateSdkEvents[K]) => void,
  ): this;
  emit<K extends keyof BotGateSdkEvents>(
    event: K,
    ...args: BotGateSdkEvents[K]
  ): boolean;
}

/**
 * Lê as configurações que os donos de servidor salvam no Dashboard da BotGate List
 * (prefixo, boas-vindas, saída e logs), com cache local.
 *
 *   const botgate = new BotGateSDK({ apiKey: process.env.BOTGATE_API_KEY });
 *   const settings = await botgate.getGuildSettings(guild.id);
 */
export class BotGateSDK extends EventEmitter {
  private readonly http: HttpClient;
  private readonly cache: SettingsCache<GuildSettings>;
  private readonly inFlight = new Map<string, Promise<GuildSettings>>();
  private readonly logger: BotGateLogger;
  private readonly fixedTtlMs: number | null;
  private readonly lastWarn = new Map<string, number>();
  private blockedUntil = 0;

  constructor(config: BotGateSdkConfig) {
    super();
    if (!config?.apiKey) throw new Error("[BotGate SDK] apiKey é obrigatório.");

    this.logger = makeLogger(config.logger, Boolean(config.debug));
    this.fixedTtlMs =
      typeof config.cacheTtl === "number" && config.cacheTtl >= 0
        ? config.cacheTtl * 1000
        : null;
    this.cache = new SettingsCache<GuildSettings>(
      Math.max(1, config.maxCacheSize ?? DEFAULT_MAX_CACHE),
    );
    this.http = new HttpClient({
      baseUrl: config.apiUrl || DEFAULT_API_URL,
      apiKey: config.apiKey,
      timeoutMs: config.timeoutMs ?? 8000,
    });

    this.logger.debug("✅ BotGate SDK inicializado.");
  }

  /**
   * Configurações de um servidor. Nunca lança erro: sem configurações (ou se a API falhar
   * e não houver cópia no cache), devolve `{}`.
   *
   * @param guildId ID do servidor
   * @param forceRefresh ignora o cache e busca na API agora
   */
  public async getGuildSettings(
    guildId: string,
    forceRefresh = false,
  ): Promise<GuildSettings> {
    const id = String(guildId ?? "");
    if (!SNOWFLAKE.test(id)) return {};

    const now = Date.now();
    const entry = this.cache.get(id);

    if (!forceRefresh && entry) {
      if (entry.expiresAt > now) return entry.value; // cache válido
      if (entry.retryAt > now || this.blockedUntil > now) return entry.value; // falhou há pouco: usa a cópia
    }
    if (this.blockedUntil > now) return entry?.value ?? {};

    // Junta pedidos iguais (vários eventos do mesmo servidor ao mesmo tempo = 1 chamada)
    const pending = this.inFlight.get(id);
    if (pending) return pending;

    const request = this.fetchSettings(id).finally(() =>
      this.inFlight.delete(id),
    );
    this.inFlight.set(id, request);
    return request;
  }

  /** Prefixo do servidor, ou o `fallback` se não houver (padrão: "!") */
  public async getPrefix(guildId: string, fallback = "!"): Promise<string> {
    const settings = await this.getGuildSettings(guildId);
    return typeof settings.prefix === "string" && settings.prefix.trim()
      ? settings.prefix
      : fallback;
  }

  /** Limpa o cache de um servidor (ou de todos, sem informar) */
  public clearCache(guildId?: string): void {
    if (guildId) {
      this.cache.delete(String(guildId));
      this.logger.debug(`🗑️ Cache limpo para o servidor ${guildId}`);
    } else {
      this.cache.clear();
      this.blockedUntil = 0;
      this.logger.debug("🗑️ Cache limpo.");
    }
  }

  /** Quantos servidores estão no cache agora */
  public getCacheSize(): number {
    return this.cache.size;
  }

  // ─── Internos ───────────────────────────────────────────────────────────

  private async fetchSettings(guildId: string): Promise<GuildSettings> {
    this.logger.debug(`🌐 Buscando as configurações do servidor ${guildId}...`);
    try {
      const res = await this.http.get<{
        success?: boolean;
        data?: SdkGuildData;
        error?: string;
      }>(`/api/dashboard/sdk/guilds/${encodeURIComponent(guildId)}/settings`);
      if (!res?.success || !res.data)
        throw new BotGateApiError(
          `BotGate API: ${res?.error || "resposta inválida"}`,
          200,
          res,
        );

      const raw = res.data.settings;
      const settings: GuildSettings =
        raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
      const ttlMs =
        this.fixedTtlMs ??
        (Number(res.data.cacheTtl) > 0
          ? Number(res.data.cacheTtl) * 1000
          : DEFAULT_TTL_SECONDS * 1000);
      this.cache.set(guildId, settings, ttlMs);
      this.logger.debug(`✅ Configurações do servidor ${guildId} carregadas.`);
      return settings;
    } catch (error: any) {
      return this.handleFailure(guildId, error);
    }
  }

  /** Falhou: avisa (sem repetir) e usa a última cópia boa do cache */
  private handleFailure(guildId: string, error: any): GuildSettings {
    const status = error instanceof BotGateApiError ? error.status : null;
    const now = Date.now();
    let code: BotGateErrorCode = "FETCH_FAILED";
    let wait = RETRY_AFTER_ERROR_MS;
    let message = `⚠️ Não consegui ler as configurações do servidor ${guildId} (${error?.message || error}). Usando a última cópia do cache.`;

    if (status === 401) {
      code = "INVALID_API_KEY";
      wait = RETRY_AFTER_INVALID_KEY_MS;
      this.blockedUntil = now + wait;
      message =
        "❌ API key inválida (401). Confira a chave no painel do bot na BotGate List. Tentando de novo em 5 min.";
    } else if (status === 429) {
      code = "RATE_LIMITED";
      wait = RETRY_AFTER_LIMIT_MS;
      this.blockedUntil = now + wait;
      message =
        "⚠️ Limite mensal da API atingido (429). Usando o cache e tentando de novo em 1 min.";
    }

    const entry = this.cache.get(guildId);
    if (entry) entry.retryAt = now + wait;

    this.warnOnce(code, message, error, guildId);
    return entry?.value ?? {};
  }

  private warnOnce(
    code: BotGateErrorCode,
    message: string,
    cause: unknown,
    guildId: string,
  ): void {
    const now = Date.now();
    if ((this.lastWarn.get(code) ?? 0) + WARN_EVERY_MS > now) {
      this.logger.debug(message);
      return;
    }
    this.lastWarn.set(code, now);
    const error = Object.assign(new Error(message), {
      code,
      cause,
      guildId,
    }) as BotGateSdkError;
    if (this.listenerCount("error") > 0) this.emit("error", error);
    else this.logger.warn(message);
  }
}

export default BotGateSDK;
