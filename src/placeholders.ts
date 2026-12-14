import type { Placeholders } from "./types.js";

/** Lista oficial dos placeholders do Dashboard (a mesma da tela "Placeholders"). */
export const PLACEHOLDERS = {
  member: [
    { key: "{@user}", description: "Menciona o membro" },
    { key: "{user}", description: "Nome do membro (igual a {user.name})" },
    { key: "{user.name}", description: "Nome do membro" },
    { key: "{user.id}", description: "ID do membro" },
    { key: "{user.tag}", description: "@nome do membro" },
    { key: "{user.discriminator}", description: "Discriminador (#0000)" },
    { key: "{user.avatar}", description: "Link do avatar" },
    {
      key: "{guild.name}",
      description: "Nome do servidor (também {guild} e {server})",
    },
    {
      key: "{guild.size}",
      description: "Quantidade de membros (também {memberCount})",
    },
    { key: "{guild.icon}", description: "Link do ícone do servidor" },
  ],
  moderation: [
    { key: "{target.name}", description: "Nome de quem sofreu a ação" },
    { key: "{target.id}", description: "ID de quem sofreu a ação" },
    { key: "{target.tag}", description: "@nome de quem sofreu a ação" },
    { key: "{moderator.name}", description: "Nome do moderador" },
    { key: "{moderator.id}", description: "ID do moderador" },
    { key: "{moderator.tag}", description: "@nome do moderador" },
    { key: "{reason}", description: "Motivo" },
    { key: "{duration}", description: "Duração" },
  ],
  message: [
    { key: "{author.name}", description: "Nome do autor da mensagem" },
    { key: "{author.id}", description: "ID do autor" },
    { key: "{author.tag}", description: "@nome do autor" },
    { key: "{channel}", description: "Canal da mensagem" },
    { key: "{content}", description: "Texto da mensagem apagada" },
    { key: "{old_content}", description: "Texto antes da edição" },
    { key: "{new_content}", description: "Texto depois da edição" },
  ],
  role: [
    { key: "{role.name}", description: "Nome do cargo" },
    { key: "{role.id}", description: "ID do cargo" },
  ],
} as const;

/** O mínimo de um usuário do discord.js (ou de qualquer lib) que usamos */
export interface UserLike {
  id: string;
  username?: string;
  globalName?: string | null;
  discriminator?: string;
  displayAvatarURL?: (options?: any) => string;
}

export interface MemberLike {
  id?: string;
  user: UserLike;
  displayName?: string;
  guild: GuildLike;
}

export interface GuildLike {
  name: string;
  memberCount?: number;
  iconURL?: (options?: any) => string | null;
}

/** Placeholders de um usuário com um prefixo (ex.: "target" → {target.name}, {target.id}, {target.tag}) */
export function userPlaceholders(
  user: UserLike | null | undefined,
  prefix: string,
): Placeholders {
  if (!user) return {};
  const name = user.username ?? "";
  return {
    [`${prefix}.name`]: name,
    [`${prefix}.id`]: user.id,
    [`${prefix}.tag`]: `@${name}`,
  };
}

/** Placeholders de um servidor: {guild.name}, {guild}, {server}, {guild.size}, {memberCount}, {guild.icon} */
export function guildPlaceholders(
  guild: GuildLike | null | undefined,
): Placeholders {
  if (!guild) return {};
  const size = guild.memberCount ?? "";
  return {
    "guild.name": guild.name,
    guild: guild.name,
    server: guild.name,
    "guild.size": size,
    memberCount: size,
    "guild.icon": guild.iconURL?.({ size: 256 }) ?? "",
  };
}

/**
 * Placeholders de boas-vindas/saída a partir de um membro do discord.js:
 *   renderMessage(settings.welcome_message, memberPlaceholders(member))
 */
export function memberPlaceholders(member: MemberLike): Placeholders {
  const user = member.user;
  const name = user.username ?? "";
  return {
    "@user": `<@${user.id}>`,
    user: name,
    "user.name": name,
    "user.id": user.id,
    "user.tag": `@${name}`,
    "user.discriminator": user.discriminator ?? "0",
    "user.avatar": user.displayAvatarURL?.({ size: 256 }) ?? "",
    ...guildPlaceholders(member.guild),
  };
}
