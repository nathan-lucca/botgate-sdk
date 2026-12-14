import type {
  APIEmbedLike,
  MessageTemplate,
  Placeholders,
  RenderedMessage,
} from "./types.js";

// Limites do Discord (passar deles faz a mensagem inteira ser recusada)
const LIMITS = {
  content: 2000,
  title: 256,
  description: 4096,
  authorName: 256,
  footerText: 2048,
  fieldName: 256,
  fieldValue: 1024,
  fields: 25,
};

function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Troca `{chave}` pelos valores. Chaves desconhecidas ficam como estão. */
export function applyPlaceholders(
  text: unknown,
  placeholders: Placeholders = {},
): string {
  let result = text === undefined || text === null ? "" : String(text);
  for (const [key, value] of Object.entries(placeholders)) {
    const clean = key.replace(/^\{|\}$/g, "");
    result = result.replace(
      new RegExp(`\\{${escapeRegExp(clean)}\\}`, "g"),
      value === undefined || value === null ? "" : String(value),
    );
  }
  return result;
}

function parseColor(color: unknown): number | undefined {
  if (
    typeof color === "number" &&
    Number.isInteger(color) &&
    color >= 0 &&
    color <= 0xffffff
  )
    return color;
  if (typeof color !== "string") return undefined;
  const hex = color.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return undefined;
  return parseInt(hex, 16);
}

/** Só aceita links http(s); o Discord recusa a mensagem inteira se um link for inválido */
function safeUrl(
  value: unknown,
  placeholders: Placeholders,
): string | undefined {
  if (!value) return undefined;
  const url = applyPlaceholders(value, placeholders).trim();
  return /^https?:\/\/\S+$/i.test(url) ? url : undefined;
}

/** Aceita o formato do Dashboard ({ content, embed }) ou um texto simples */
export function toTemplate(raw: unknown): MessageTemplate | null {
  if (typeof raw === "string") return raw.trim() ? { content: raw } : null;
  if (raw && typeof raw === "object" && !Array.isArray(raw))
    return raw as MessageTemplate;
  return null;
}

/**
 * Transforma a mensagem salva no Dashboard em algo pronto para `channel.send(...)`,
 * já com os placeholders trocados. Devolve `null` se não houver nada para enviar.
 *
 *   const msg = renderMessage(settings.welcome_message, memberPlaceholders(member));
 *   if (msg) await channel.send(msg);
 */
export function renderMessage(
  template: MessageTemplate | string | null | undefined,
  placeholders: Placeholders = {},
): RenderedMessage | null {
  const data = toTemplate(template);
  if (!data) return null;

  const result: RenderedMessage = {};
  const content = applyPlaceholders(data.content, placeholders).trim();
  if (content) result.content = truncate(content, LIMITS.content);

  const e = data.embed;
  if (e && e.enabled) {
    const embed: APIEmbedLike = {};
    const title = applyPlaceholders(e.title, placeholders).trim();
    const description = applyPlaceholders(e.description, placeholders).trim();
    const authorName = applyPlaceholders(e.author_name, placeholders).trim();
    const footerText = applyPlaceholders(e.footer_text, placeholders).trim();

    if (title) embed.title = truncate(title, LIMITS.title);
    const titleUrl = safeUrl(e.title_url, placeholders);
    if (title && titleUrl) embed.url = titleUrl;
    if (description)
      embed.description = truncate(description, LIMITS.description);

    const color = parseColor(e.color);
    if (color !== undefined) embed.color = color;

    if (authorName) {
      embed.author = { name: truncate(authorName, LIMITS.authorName) };
      const authorUrl = safeUrl(e.author_url, placeholders);
      const authorIcon = safeUrl(e.author_icon_url, placeholders);
      if (authorUrl) embed.author.url = authorUrl;
      if (authorIcon) embed.author.icon_url = authorIcon;
    }

    if (footerText) {
      embed.footer = { text: truncate(footerText, LIMITS.footerText) };
      const footerIcon = safeUrl(e.footer_icon_url, placeholders);
      if (footerIcon) embed.footer.icon_url = footerIcon;
    }

    const image = safeUrl(e.image_url, placeholders);
    if (image) embed.image = { url: image };
    const thumbnail = safeUrl(e.thumbnail_url, placeholders);
    if (thumbnail) embed.thumbnail = { url: thumbnail };

    const fields = (Array.isArray(e.fields) ? e.fields : [])
      .map((f) => ({
        name: applyPlaceholders(f?.name, placeholders).trim(),
        value: applyPlaceholders(f?.value, placeholders).trim(),
        inline: Boolean(f?.inline),
      }))
      .filter((f) => f.name && f.value)
      .slice(0, LIMITS.fields)
      .map((f) => ({
        name: truncate(f.name, LIMITS.fieldName),
        value: truncate(f.value, LIMITS.fieldValue),
        inline: f.inline,
      }));
    if (fields.length > 0) embed.fields = fields;

    // Embed precisa de pelo menos um texto ou imagem
    if (
      embed.title ||
      embed.description ||
      embed.author ||
      embed.footer ||
      embed.fields ||
      embed.image ||
      embed.thumbnail
    ) {
      result.embeds = [embed];
    }
  }

  return result.content || result.embeds ? result : null;
}
