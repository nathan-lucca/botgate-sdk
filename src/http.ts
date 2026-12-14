import { VERSION } from "./version.js";

/**
 * Erro de uma chamada à API da BotGate.
 * Mantém `response.status` e `response.data` (mesmo formato do axios, usado até a 1.0.x).
 */
export class BotGateApiError extends Error {
  readonly status: number | null;
  readonly data: unknown;
  readonly response: { status: number | null; data: unknown };

  constructor(message: string, status: number | null, data: unknown) {
    super(message);
    this.name = "BotGateApiError";
    this.status = status;
    this.data = data;
    this.response = { status, data };
  }
}

export interface HttpOptions {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
}

/** Cliente HTTP pequeno (fetch nativo do Node 18+), sem dependências */
export class HttpClient {
  constructor(private readonly opts: HttpOptions) {}

  static userAgent(): string {
    return `BotGate-SDK/${VERSION}`;
  }

  async get<T = any>(path: string): Promise<T> {
    const url = this.opts.baseUrl.replace(/\/+$/, "") + path;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs);

    let res: Response;
    try {
      res = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${this.opts.apiKey}`,
          Accept: "application/json",
          "User-Agent": HttpClient.userAgent(),
        },
      });
    } catch (error: any) {
      const reason =
        error?.name === "AbortError"
          ? "timeout"
          : error?.message || "network error";
      throw new BotGateApiError(`BotGate API: ${reason}`, null, null);
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    if (!res.ok) {
      const message =
        (data && typeof data === "object" && (data.message || data.error)) ||
        `HTTP ${res.status}`;
      throw new BotGateApiError(`BotGate API: ${message}`, res.status, data);
    }
    return data as T;
  }
}
