# @botgate/sdk

[![npm version](https://img.shields.io/npm/v/@botgate/sdk.svg)](https://www.npmjs.com/package/@botgate/sdk)
[![license](https://img.shields.io/npm/l/@botgate/sdk.svg)](https://github.com/nathan-lucca/botgate-sdk/blob/main/LICENSE)

SDK oficial da **[BotGate List](https://list.botgate.com.br)** para ler, no seu bot, as configurações que os donos de servidor salvam no **Dashboard**:

- ⚙️ prefixo;
- 👋 boas-vindas e 🚪 saída (texto + embed do editor);
- 📜 logs (ban, kick, unban, mensagem apagada/editada, cargo adicionado/removido).

E já monta a mensagem pronta para o Discord, com os placeholders trocados (`{@user}`, `{guild.name}`...).

Zero dependências, funciona com `import` e `require`, tipos inclusos. Requer **Node.js 18+**. Funciona com qualquer versão do discord.js (ou outra lib).

## 📦 Instalação

```bash
npm install @botgate/sdk
```

## 🚀 Uso rápido

```javascript
import { Events } from "discord.js";
import { BotGateSDK, renderMessage, memberPlaceholders, getWelcome } from "@botgate/sdk";

const botgate = new BotGateSDK({ apiKey: process.env.BOTGATE_API_KEY }); // mesma chave do painel do bot

// Prefixo por servidor
client.on(Events.MessageCreate, async (message) => {
  if (!message.guild || message.author.bot) return;
  const prefix = await botgate.getPrefix(message.guild.id, "!");
  if (!message.content.startsWith(prefix)) return;
  // ...
});

// Boas-vindas do Dashboard
client.on(Events.GuildMemberAdd, async (member) => {
  const settings = await botgate.getGuildSettings(member.guild.id);
  const welcome = getWelcome(settings); // null se estiver desligado ou incompleto
  if (!welcome) return;

  const channel = await member.guild.channels.fetch(welcome.channelId).catch(() => null);
  const message = renderMessage(welcome.message, memberPlaceholders(member));
  if (channel?.isTextBased() && message) await channel.send(message);
});
```

## 📜 Logs

```javascript
import { getLogTarget, renderMessage, userPlaceholders } from "@botgate/sdk";

client.on(Events.GuildBanAdd, async (ban) => {
  const settings = await botgate.getGuildSettings(ban.guild.id);
  const log = getLogTarget(settings, "ban_log"); // logs ligados + ban ligado + canal + mensagem
  if (!log) return;

  const channel = await ban.guild.channels.fetch(log.channelId).catch(() => null);
  const message = renderMessage(log.message, {
    ...userPlaceholders(ban.user, "target"), // {target.name} {target.id} {target.tag}
    reason: ban.reason ?? "Não informado",
  });
  if (channel?.isTextBased() && message) await channel.send(message);
});
```

Tipos de log: `ban_log`, `kick_log`, `unban_log`, `message_delete_log`, `message_edit_log`, `role_add_log`, `role_remove_log` (lista em `LOG_TYPES`).
Saída: `getLeave(settings)` (usa `leave_channel_id`; sem ele, o canal de boas-vindas).

## 🏷️ Placeholders

| Placeholder                                   | O que vira                         |
| :-------------------------------------------- | :--------------------------------- |
| `{@user}`                                     | menção ao membro                   |
| `{user}` / `{user.name}`                      | nome do membro                     |
| `{user.id}` `{user.tag}` `{user.avatar}`      | ID, @nome e link do avatar         |
| `{guild.name}` / `{guild}` / `{server}`       | nome do servidor                   |
| `{guild.size}` / `{memberCount}`              | quantidade de membros              |
| `{guild.icon}`                                | link do ícone do servidor          |
| `{target.*}` `{moderator.*}` (`name` `id` `tag`) | quem sofreu a ação / moderador  |
| `{reason}` `{duration}`                       | motivo e duração                   |
| `{author.*}` `{channel}` `{content}` `{old_content}` `{new_content}` | logs de mensagem |
| `{role.name}` `{role.id}`                     | logs de cargo                      |

`memberPlaceholders(member)` preenche os de membro e servidor; `userPlaceholders(user, "target")` e `guildPlaceholders(guild)` ajudam nos outros. A lista completa está em `PLACEHOLDERS`. Placeholders sem valor ficam como estão.

O `renderMessage` também respeita os limites do Discord (2000 caracteres, 25 campos...) e ignora links inválidos, para a mensagem nunca ser recusada.

## ⚙️ Opções

| Opção          | Tipo                     | Padrão           | O que faz                                                        |
| :------------- | :----------------------- | :--------------- | :--------------------------------------------------------------- |
| `apiKey`       | `string`                 | **obrigatório**  | Chave do bot no painel da BotGate List.                          |
| `cacheTtl`     | `number` (segundos)      | o da API (300)   | Quanto tempo as configurações ficam no cache.                    |
| `maxCacheSize` | `number`                 | `1000`           | Máximo de servidores no cache (os menos usados saem primeiro).   |
| `timeoutMs`    | `number`                 | `8000`           | Tempo máximo de cada chamada à API.                              |
| `debug`        | `boolean`                | `false`          | Logs detalhados. Avisos importantes aparecem sempre.             |
| `logger`       | `{ debug, warn, error }` | `console`        | Use o seu logger.                                                |

## 🛡️ Nunca derruba o bot

- `getGuildSettings` **nunca lança erro**. Se a API falhar, usa a **última cópia boa do cache** (sem cópia, devolve `{}`).
- Vários pedidos do mesmo servidor ao mesmo tempo viram **uma** chamada.
- API key inválida (401) ou limite mensal (429): avisa **uma vez** e espera antes de tentar de novo.

```javascript
botgate.on("error", (error) => {
  console.warn(error.code, error.message); // INVALID_API_KEY, RATE_LIMITED ou FETCH_FAILED
});
```

## 🛠️ Métodos e funções

| Nome                                       | O que faz                                                      |
| :----------------------------------------- | :------------------------------------------------------------- |
| `getGuildSettings(guildId, forceRefresh?)` | Configurações do servidor (com cache).                         |
| `getPrefix(guildId, fallback = "!")`       | Prefixo do servidor.                                           |
| `clearCache(guildId?)` / `getCacheSize()`  | Limpa o cache (de um ou de todos) / quantos estão no cache.    |
| `renderMessage(template, placeholders)`    | Mensagem do Dashboard → `{ content, embeds }` para `send()`.   |
| `getWelcome` / `getLeave` / `getLogTarget` | Canal + mensagem, se o módulo estiver ligado e completo.       |
| `memberPlaceholders` / `userPlaceholders` / `guildPlaceholders` | Valores dos placeholders.               |
| `applyPlaceholders(text, placeholders)`    | Troca os placeholders num texto qualquer.                      |

Tipos exportados: `GuildSettings`, `MessageTemplate`, `EmbedTemplate`, `LogType`, `RenderedMessage`, `BotGateSdkConfig`...

## 🔗 Links

- [Documentação](https://docs.botgate.com.br/docs/sdk/settings-sdk)
- [BotGate List](https://list.botgate.com.br) · [Status](https://status.botgate.com.br)
- [Suporte no Discord](https://www.discord.gg/xK4r9HqKKf)
- [Changelog](https://github.com/nathan-lucca/botgate-sdk/blob/main/CHANGELOG.md)

## 📄 Licença

MIT. Veja `LICENSE`.
