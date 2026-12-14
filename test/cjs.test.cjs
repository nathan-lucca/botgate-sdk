const test = require("node:test");
const assert = require("node:assert/strict");

test("require() funciona e expõe as mesmas coisas", () => {
  const sdk = require("../dist/index.cjs");
  assert.equal(typeof sdk.BotGateSDK, "function");
  assert.equal(sdk.default, sdk.BotGateSDK);
  assert.equal(typeof sdk.renderMessage, "function");
  assert.equal(typeof sdk.getLogTarget, "function");
});

test("require pelo nome do pacote resolve para o build CommonJS", () => {
  assert.match(require.resolve("@botgate/sdk"), /index\.cjs$/);
});
