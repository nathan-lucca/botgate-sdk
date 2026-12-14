/** Cache com validade e limite de tamanho (os menos usados saem primeiro). Guarda a cópia vencida para usar se a API falhar. */
export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  /** Depois de uma falha, só tenta a API de novo a partir deste momento */
  retryAt: number;
}

export class SettingsCache<T> {
  private readonly map = new Map<string, CacheEntry<T>>();

  constructor(private maxSize: number) {}

  get(key: string): CacheEntry<T> | undefined {
    const entry = this.map.get(key);
    if (entry) {
      // marca como usado agora
      this.map.delete(key);
      this.map.set(key, entry);
    }
    return entry;
  }

  set(key: string, value: T, ttlMs: number): void {
    this.map.delete(key);
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs, retryAt: 0 });
    while (this.map.size > this.maxSize) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}
