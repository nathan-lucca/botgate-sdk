// API falsa (troca o fetch global)
export function mockApi(handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ path: url.pathname, headers: init.headers || {} });
    const result = await handler(url.pathname, calls.length);
    if (result instanceof Error) throw result;
    const body = typeof result.json === "string" ? result.json : JSON.stringify(result.json ?? {});
    return new Response(body, { status: result.status ?? 200, headers: { "content-type": "application/json" } });
  };
  return { calls, restore: () => (globalThis.fetch = original) };
}

export const G1 = "111111111111111111";
export const G2 = "222222222222222222";

export const ok = (settings, cacheTtl = 300) => ({ json: { success: true, data: { guildId: G1, settings, updatedAt: null, cacheTtl } } });

export const quiet = { warn: () => {}, error: () => {} };
