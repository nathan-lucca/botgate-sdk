import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import BotGateSDKDefault, { BotGateSDK, VERSION } from "../dist/index.js";
import { G1, G2, mockApi, ok, quiet } from "./helpers.mjs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
const base = { apiKey: "chave", apiUrl: "http://api.teste", logger: quiet };

test("VERSION igual ao package.json e export default", () => {
  assert.equal(VERSION, pkg.version);
  assert.equal(BotGateSDKDefault, BotGateSDK);
  assert.throws(() => new BotGateSDK({}), /apiKey/);
});

test("busca, guarda no cache e manda a chave + User-Agent certos", async () => {
  const api = mockApi(() => ok({ prefix: "?" }));
  try {
    const sdk = new BotGateSDK(base);
    assert.deepEqual(await sdk.getGuildSettings(G1), { prefix: "?" });
    assert.deepEqual(await sdk.getGuildSettings(G1), { prefix: "?" });
    assert.equal(api.calls.length, 1);
    assert.equal(api.calls[0].path, `/api/dashboard/sdk/guilds/${G1}/settings`);
    assert.equal(api.calls[0].headers.Authorization, "Bearer chave");
    assert.equal(api.calls[0].headers["User-Agent"], `BotGate-SDK/${pkg.version}`);
    assert.equal(await sdk.getPrefix(G1), "?");
    assert.equal(await sdk.getPrefix(G2, "!"), "?"); // G2 também responde { prefix: "?" } nesta API falsa
    await sdk.getGuildSettings(G1, true);
    assert.equal(api.calls.length, 3);
  } finally {
    api.restore();
  }
});

test("vários pedidos ao mesmo tempo para o mesmo servidor viram 1 chamada", async () => {
  const api = mockApi(async () => {
    await new Promise((r) => setTimeout(r, 30));
    return ok({ prefix: "!" });
  });
  try {
    const sdk = new BotGateSDK(base);
    const results = await Promise.all(Array.from({ length: 10 }, () => sdk.getGuildSettings(G1)));
    assert.equal(api.calls.length, 1);
    assert.ok(results.every((r) => r.prefix === "!"));
  } finally {
    api.restore();
  }
});

test("API falhou: usa a última cópia boa do cache (antes devolvia {})", async () => {
  let fail = false;
  const api = mockApi(() => (fail ? { status: 502, json: "<html>Bad Gateway</html>" } : ok({ welcome_enabled: true }, 0.01)));
  try {
    const sdk = new BotGateSDK(base);
    const errors = [];
    sdk.on("error", (e) => errors.push(e));
    assert.deepEqual(await sdk.getGuildSettings(G1), { welcome_enabled: true });
    await new Promise((r) => setTimeout(r, 30)); // cache venceu
    fail = true;
    assert.deepEqual(await sdk.getGuildSettings(G1), { welcome_enabled: true });
    assert.equal(errors.length, 1);
    assert.equal(errors[0].code, "FETCH_FAILED");
    // logo depois de falhar não insiste na API
    await sdk.getGuildSettings(G1);
    assert.equal(api.calls.length, 2);
    // servidor sem cópia: {}
    assert.deepEqual(await sdk.getGuildSettings(G2), {});
  } finally {
    api.restore();
  }
});

test("chave inválida (401): avisa uma vez e para de chamar a API por um tempo", async () => {
  const api = mockApi(() => ({ status: 401, json: { success: false, error: "Invalid API key" } }));
  try {
    const sdk = new BotGateSDK(base);
    const errors = [];
    sdk.on("error", (e) => errors.push(e));
    assert.deepEqual(await sdk.getGuildSettings(G1), {});
    assert.deepEqual(await sdk.getGuildSettings(G2), {});
    assert.deepEqual(await sdk.getGuildSettings(G1, true), {});
    assert.equal(api.calls.length, 1);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].code, "INVALID_API_KEY");
  } finally {
    api.restore();
  }
});

test("limite da API (429): usa o cache e espera", async () => {
  let limited = false;
  const api = mockApi(() => (limited ? { status: 429, json: { success: false, error: "Limite" } } : ok({ prefix: "$" }, 0.01)));
  try {
    const sdk = new BotGateSDK(base);
    const errors = [];
    sdk.on("error", (e) => errors.push(e));
    await sdk.getGuildSettings(G1);
    await new Promise((r) => setTimeout(r, 30));
    limited = true;
    assert.equal((await sdk.getGuildSettings(G1)).prefix, "$");
    assert.equal((await sdk.getGuildSettings(G1)).prefix, "$");
    assert.equal(api.calls.length, 2);
    assert.equal(errors[0].code, "RATE_LIMITED");
  } finally {
    api.restore();
  }
});

test("erro de rede sem ouvinte de error: só um aviso no log, nunca lança", async () => {
  const api = mockApi(() => new TypeError("fetch failed"));
  const warnings = [];
  try {
    const sdk = new BotGateSDK({ ...base, logger: { warn: (m) => warnings.push(m) } });
    assert.deepEqual(await sdk.getGuildSettings(G1), {});
    assert.deepEqual(await sdk.getGuildSettings(G2), {});
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /fetch failed/);
  } finally {
    api.restore();
  }
});

test("cache com limite de tamanho e ID inválido não chama a API", async () => {
  const api = mockApi(() => ok({ prefix: "!" }));
  try {
    const sdk = new BotGateSDK({ ...base, maxCacheSize: 2 });
    await sdk.getGuildSettings("100000000000000001");
    await sdk.getGuildSettings("100000000000000002");
    await sdk.getGuildSettings("100000000000000003");
    assert.equal(sdk.getCacheSize(), 2);
    assert.deepEqual(await sdk.getGuildSettings("../../users/@me"), {});
    assert.deepEqual(await sdk.getGuildSettings(undefined), {});
    assert.equal(api.calls.length, 3);
    sdk.clearCache();
    assert.equal(sdk.getCacheSize(), 0);
  } finally {
    api.restore();
  }
});

test("cacheTtl da config vale mais que o da API", async () => {
  const api = mockApi(() => ok({ prefix: "!" }, 300));
  try {
    const sdk = new BotGateSDK({ ...base, cacheTtl: 0.01 });
    await sdk.getGuildSettings(G1);
    await new Promise((r) => setTimeout(r, 30));
    await sdk.getGuildSettings(G1);
    assert.equal(api.calls.length, 2);
  } finally {
    api.restore();
  }
});

test("timeout vira FETCH_FAILED", async () => {
  const api = mockApi(async () => {
    const error = new Error("aborted");
    error.name = "AbortError";
    return error;
  });
  try {
    const sdk = new BotGateSDK({ ...base, timeoutMs: 10 });
    const errors = [];
    sdk.on("error", (e) => errors.push(e));
    await sdk.getGuildSettings(G1);
    assert.equal(errors[0].code, "FETCH_FAILED");
    assert.match(errors[0].message, /timeout/);
  } finally {
    api.restore();
  }
});
