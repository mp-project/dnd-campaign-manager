import MarkdownIt from "markdown-it";

import type { TextContentFormat } from "#core/text/contentFormat";

/**
 * Text content is stored as typed and made safe when it is shown. Raw HTML is escaped instead of
 * passed on (`html: false`), so Markdown only yields its own fixed set of tags.
 *
 * Links: only `http`, `https` and paths within the app; anything else (`javascript:`, `mailto:`,
 * `data:`, `ftp:`, `//host` …) stays text, written-out mail addresses too. Web addresses are marked `data-external` with
 * `rel="noopener noreferrer nofollow ugc"` and open in a new tab; the client asks before leaving
 * (`SafeHtml`) and opens addresses of its own origin in the app instead. Images never load from
 * other servers (they would see the readers' addresses): they become links to the picture.
 */
const markdown = new MarkdownIt({ html: false, linkify: true, typographer: false });

const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const WEB = /^https?:/i;

markdown.validateLink = (url: string): boolean => {
  const target = url.trim();
  const scheme = SCHEME.exec(target)?.[1]?.toLowerCase();

  if (scheme) return scheme === "http" || scheme === "https";

  // A path in the app or an anchor; `//host` would leave the site without a scheme.
  return !target.startsWith("//") && !target.startsWith("\\");
};

const EXTERNAL_LINK_ATTRIBUTES: Array<[string, string]> = [
  ["rel", "noopener noreferrer nofollow ugc"],
  ["target", "_blank"],
  ["data-external", ""],
];

const defaultLinkOpen =
  markdown.renderer.rules.link_open ??
  ((tokens, index, options, _env, self) => self.renderToken(tokens, index, options));

markdown.renderer.rules.link_open = (tokens, index, options, env, self) => {
  const token = tokens[index];

  if (token && WEB.test(token.attrGet("href") ?? "")) {
    for (const [name, value] of EXTERNAL_LINK_ATTRIBUTES) token.attrSet(name, value);
  }

  return defaultLinkOpen(tokens, index, options, env, self);
};

markdown.renderer.rules.image = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const source = token?.attrGet("src") ?? "";
  const escape = markdown.utils.escapeHtml;
  const label = escape(self.renderInlineAsText(token?.children ?? [], options, env) || source);

  if (!WEB.test(source)) return label;

  const attributes = EXTERNAL_LINK_ATTRIBUTES.map(([name, value]) => ` ${name}="${escape(value)}"`).join("");

  return `<a href="${escape(source)}"${attributes}>${label}</a>`;
};

/**
 * Mentions of content, stored in the text as `@[Display name](type:id)` (the same syntax the
 * frontend parses). They become `<span class="mention" data-mention-type data-mention-id>` with the
 * stored name, which the client resolves live (current name, link) or leaves as plain text when the
 * reader may not see the target. Anything that doesn't match exactly stays text.
 */
const MENTION = /^@\[([^\]\n]+)\]\(([a-z][a-z0-9-]*):([A-Za-z0-9_-]+)\)/;

function mentionHtml(name: string, type: string, id: string): string {
  const escape = markdown.utils.escapeHtml;

  return `<span class="mention" data-mention-type="${escape(type)}" data-mention-id="${escape(id)}">${escape(name)}</span>`;
}

markdown.inline.ruler.before("link", "mention", (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 0x40 /* @ */) return false;

  const match = MENTION.exec(state.src.slice(state.pos));

  if (!match) return false;

  if (!silent) {
    const token = state.push("mention", "", 0);
    token.meta = { name: match[1], type: match[2], id: match[3] };
  }

  state.pos += match[0].length;

  return true;
});

markdown.renderer.rules.mention = (tokens, index) => {
  const meta = tokens[index]?.meta as { name: string; type: string; id: string };

  return mentionHtml(meta.name, meta.type, meta.id);
};

/**
 * The only HTML clients may insert. Raw fields such as `content` and `gmNotes` stay text and
 * must be shown as text. Plain text keeps its paragraphs and line breaks.
 */
export function renderSafeMarkdown(format: TextContentFormat, content: string): string {
  if (format === "MARKDOWN") {
    return markdown.render(content);
  }

  return content
    // Without `\s` between the breaks, so a line of spaces cannot make splitting slow.
    .split(/\r?\n[ \t]*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
    .map((paragraph) => `<p>${plainWithMentions(paragraph).replace(/\r?\n/g, "<br>\n")}</p>\n`)
    .join("");
}

/** Plain text escaped, its mentions as in Markdown. */
function plainWithMentions(text: string): string {
  const parts: string[] = [];
  let rest = text;

  while (rest.length > 0) {
    const at = rest.indexOf("@");

    if (at < 0) break;

    const match = MENTION.exec(rest.slice(at));

    parts.push(markdown.utils.escapeHtml(rest.slice(0, match ? at : at + 1)));

    if (match) {
      parts.push(mentionHtml(match[1]!, match[2]!, match[3]!));
      rest = rest.slice(at + match[0].length);
    } else {
      rest = rest.slice(at + 1);
    }
  }

  parts.push(markdown.utils.escapeHtml(rest));

  return parts.join("");
}
