/** Logger próprio (pino, winston...). Qualquer método que faltar usa o console. */
export interface BotGateLogger {
  debug: (message: string, data?: unknown) => void;
  warn: (message: string, data?: unknown) => void;
  error: (message: string, data?: unknown) => void;
}

/** Opções do `new BotGateSDK({...})` */
export interface BotGateSdkConfig {
  /** API Key do bot (painel do bot na BotGate List). Obrigatório. */
  apiKey: string;
  /** Segundos que as configurações de um servidor ficam em cache (padrão: o que a API mandar, hoje 300). */
  cacheTtl?: number;
  /** Quantos servidores ficam no cache, no máximo (padrão: 1000). Os mais antigos saem primeiro. */
  maxCacheSize?: number;
  /** Tempo máximo de cada chamada à API, em milissegundos (padrão: 8000). */
  timeoutMs?: number;
  /** Logs detalhados (padrão: false). Avisos importantes aparecem sempre. */
  debug?: boolean;
  /** Use o seu logger. */
  logger?: Partial<BotGateLogger>;
  /** URL da API. Só para testes. */
  apiUrl?: string;
}

// ─── Mensagens do Dashboard (editor de embed) ─────────────────────────────

export interface EmbedFieldTemplate {
  name: string;
  value: string;
  inline?: boolean;
}

/** Embed salvo pelo editor do Dashboard */
export interface EmbedTemplate {
  enabled?: boolean;
  /** Cor em hexadecimal, ex.: "#5865F2" */
  color?: string;
  author_name?: string;
  author_url?: string;
  author_icon_url?: string;
  title?: string;
  title_url?: string;
  description?: string;
  fields?: EmbedFieldTemplate[];
  image_url?: string;
  thumbnail_url?: string;
  footer_text?: string;
  footer_icon_url?: string;
}

/** Mensagem salva pelo editor do Dashboard: texto + embed opcional */
export interface MessageTemplate {
  content?: string;
  embed?: EmbedTemplate | null;
}

/** Tipos de log que o Dashboard oferece */
export type LogType =
  | "ban_log"
  | "kick_log"
  | "unban_log"
  | "message_delete_log"
  | "message_edit_log"
  | "role_add_log"
  | "role_remove_log";

type LogSettings = { [K in LogType as `${K}_enabled`]?: boolean } & {
  [K in LogType as `${K}_message`]?: MessageTemplate | string;
} & { [K in LogType as `${K}_channel_id`]?: string };

/** Configurações de um servidor salvas pelo dono no Dashboard da BotGate List */
export type GuildSettings = {
  /** Prefixo dos comandos neste servidor */
  prefix?: string;

  welcome_enabled?: boolean;
  welcome_channel_id?: string;
  welcome_message?: MessageTemplate | string;

  leave_enabled?: boolean;
  /** Canal da mensagem de saída (sem ele, usa o canal de boas-vindas) */
  leave_channel_id?: string;
  leave_message?: MessageTemplate | string;

  logs_enabled?: boolean;
  /** Canal padrão dos logs (cada tipo pode ter o seu `<tipo>_channel_id`) */
  logs_channel_id?: string;
} & LogSettings & { [key: string]: unknown };

// ─── Mensagem pronta para o Discord ───────────────────────────────────────

/** Embed no formato da API do Discord (aceito direto por `channel.send({ embeds })` no discord.js) */
export interface APIEmbedLike {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  author?: { name: string; url?: string; icon_url?: string };
  footer?: { text: string; icon_url?: string };
  image?: { url: string };
  thumbnail?: { url: string };
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
}

/** Resultado do `renderMessage`: passe direto para `channel.send(...)` */
export interface RenderedMessage {
  content?: string;
  embeds?: APIEmbedLike[];
}

/** Valores dos placeholders, sem as chaves: `{ "user.name": "Nathan" }` troca `{user.name}` */
export type Placeholders = Record<string, string | number | null | undefined>;

/** Canal + mensagem prontos para um módulo (boas-vindas, saída ou um tipo de log) */
export interface MessageTarget {
  channelId: string;
  message: MessageTemplate;
}

export type BotGateErrorCode =
  | "INVALID_API_KEY"
  | "RATE_LIMITED"
  | "FETCH_FAILED";

export interface BotGateSdkError extends Error {
  code: BotGateErrorCode;
  guildId?: string;
  cause?: unknown;
}

export interface BotGateSdkEvents {
  error: [error: BotGateSdkError];
}
