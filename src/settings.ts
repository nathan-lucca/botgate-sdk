import { toTemplate } from "./render.js";
import type { GuildSettings, LogType, MessageTarget } from "./types.js";

/** Tipos de log que o Dashboard oferece */
export const LOG_TYPES: readonly LogType[] = [
  "ban_log",
  "kick_log",
  "unban_log",
  "message_delete_log",
  "message_edit_log",
  "role_add_log",
  "role_remove_log",
] as const;

function target(channelId: unknown, message: unknown): MessageTarget | null {
  const id =
    typeof channelId === "string"
      ? channelId.trim()
      : typeof channelId === "number"
        ? String(channelId)
        : "";
  const template = toTemplate(message);
  if (!id || !template) return null;
  return { channelId: id, message: template };
}

/**
 * Canal + mensagem de um tipo de log, se estiver tudo ligado e configurado
 * (módulo de logs ligado, o tipo ligado, um canal e uma mensagem).
 *
 *   const log = getLogTarget(settings, "ban_log");
 *   if (log) { const channel = await guild.channels.fetch(log.channelId); ... }
 */
export function getLogTarget(
  settings: GuildSettings | null | undefined,
  type: LogType,
): MessageTarget | null {
  if (!settings || !settings.logs_enabled || !settings[`${type}_enabled`])
    return null;
  return target(
    settings[`${type}_channel_id`] || settings.logs_channel_id,
    settings[`${type}_message`],
  );
}

/** Canal + mensagem de boas-vindas, se estiver ligado e configurado */
export function getWelcome(
  settings: GuildSettings | null | undefined,
): MessageTarget | null {
  if (!settings || !settings.welcome_enabled) return null;
  return target(settings.welcome_channel_id, settings.welcome_message);
}

/** Canal + mensagem de saída, se estiver ligado e configurado (sem canal próprio, usa o de boas-vindas) */
export function getLeave(
  settings: GuildSettings | null | undefined,
): MessageTarget | null {
  if (!settings || !settings.leave_enabled) return null;
  return target(
    settings.leave_channel_id || settings.welcome_channel_id,
    settings.leave_message,
  );
}
