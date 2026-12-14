import test from "node:test";
import assert from "node:assert/strict";
import { renderMessage, applyPlaceholders, memberPlaceholders, userPlaceholders, getLogTarget, getWelcome, getLeave, LOG_TYPES, PLACEHOLDERS } from "../dist/index.js";

const member = {
  user: { id: "42", username: "nathan", discriminator: "0", displayAvatarURL: () => "https://cdn.discordapp.com/avatars/42/a.png" },
  guild: { name: "BotGate", memberCount: 150, iconURL: () => "https://cdn.discordapp.com/icons/1/b.png" },
};

test("placeholders: troca todos, inclusive com ponto, e deixa os desconhecidos", () => {
  const text = applyPlaceholders("Oi {@user} ({user.name}) — {guild.name} tem {memberCount} membros {nao.existe}", memberPlaceholders(member));
  assert.equal(text, "Oi <@42> (nathan) — BotGate tem 150 membros {nao.existe}");
  assert.equal(applyPlaceholders("{user.name} {username}", { "user.name": "a" }), "a {username}"); // "." não vira coringa
});

test("renderMessage: formato do Dashboard vira payload do Discord", () => {
  const template = {
    content: "Bem-vindo {@user}!",
    embed: {
      enabled: true,
      color: "#5865F2",
      title: "Olá {user.name}",
      title_url: "https://botgate.com.br",
      description: "Você é o membro {memberCount}",
      author_name: "{guild.name}",
      author_icon_url: "{guild.icon}",
      thumbnail_url: "{user.avatar}",
      image_url: "não é link",
      footer_text: "ID {user.id}",
      fields: [{ name: "Campo", value: "{user.tag}", inline: true }, { name: "", value: "sem nome" }],
    },
  };
  const msg = renderMessage(template, memberPlaceholders(member));
  assert.equal(msg.content, "Bem-vindo <@42>!");
  const [e] = msg.embeds;
  assert.equal(e.title, "Olá nathan");
  assert.equal(e.url, "https://botgate.com.br");
  assert.equal(e.color, 0x5865f2);
  assert.equal(e.description, "Você é o membro 150");
  assert.deepEqual(e.author, { name: "BotGate", icon_url: "https://cdn.discordapp.com/icons/1/b.png" });
  assert.deepEqual(e.thumbnail, { url: "https://cdn.discordapp.com/avatars/42/a.png" });
  assert.equal(e.image, undefined); // link inválido não derruba a mensagem
  assert.deepEqual(e.footer, { text: "ID 42" });
  assert.deepEqual(e.fields, [{ name: "Campo", value: "@nathan", inline: true }]);
});

test("renderMessage: texto antigo, vazio, embed desligado e limites do Discord", () => {
  assert.deepEqual(renderMessage("Oi {user}", { user: "x" }), { content: "Oi x" });
  assert.equal(renderMessage(null), null);
  assert.equal(renderMessage(""), null);
  assert.equal(renderMessage({ content: "", embed: { enabled: false, title: "x" } }), null);
  assert.equal(renderMessage({ embed: { enabled: true, color: "#fff" } }), null); // embed vazio
  const long = renderMessage({ content: "a".repeat(5000), embed: { enabled: true, title: "t".repeat(300), fields: Array.from({ length: 30 }, () => ({ name: "n", value: "v" })) } });
  assert.equal(long.content.length, 2000);
  assert.equal(long.embeds[0].title.length, 256);
  assert.equal(long.embeds[0].fields.length, 25);
  assert.equal(long.embeds[0].color, undefined); // sem cor
});

test("getLogTarget / getWelcome / getLeave", () => {
  const settings = {
    logs_enabled: true,
    logs_channel_id: "900",
    ban_log_enabled: true,
    ban_log_message: { content: "{target.name} banido" },
    kick_log_enabled: false,
    kick_log_message: { content: "x" },
    unban_log_enabled: true,
    unban_log_channel_id: "901",
    unban_log_message: { content: "y" },
    role_add_log_enabled: true,
    welcome_enabled: true,
    welcome_channel_id: "800",
    welcome_message: { content: "oi" },
    leave_enabled: true,
    leave_message: { content: "tchau" },
  };
  assert.deepEqual(getLogTarget(settings, "ban_log"), { channelId: "900", message: { content: "{target.name} banido" } });
  assert.equal(getLogTarget(settings, "kick_log"), null); // tipo desligado
  assert.equal(getLogTarget(settings, "unban_log").channelId, "901"); // canal próprio do tipo
  assert.equal(getLogTarget(settings, "role_add_log"), null); // sem mensagem
  assert.equal(getLogTarget({ ...settings, logs_enabled: false }, "ban_log"), null);
  assert.equal(getWelcome(settings).channelId, "800");
  assert.equal(getLeave(settings).channelId, "800"); // sem canal próprio, usa o de boas-vindas
  assert.equal(getLeave({ ...settings, leave_channel_id: "700" }).channelId, "700");
  assert.equal(getWelcome({}), null);
  assert.equal(getLeave(null), null);
  assert.equal(LOG_TYPES.length, 7);
  assert.ok(PLACEHOLDERS.member.some((p) => p.key === "{@user}"));
  assert.deepEqual(userPlaceholders({ id: "7", username: "mod" }, "moderator"), { "moderator.name": "mod", "moderator.id": "7", "moderator.tag": "@mod" });
});
