import { SITE_URL } from "./env";

/**
 * Branded HTML emails in the herda look (paper background, ink-bordered card,
 * terracotta accent, mustard tape). Table layout and inline styles only, so it
 * renders in Gmail, Outlook and Apple Mail alike.
 */

// Brand tokens (src/styles/tokens.css).
const C = {
  paper: "#f4eee2",
  card: "#fffcf5",
  sunk: "#e8dfcd",
  ink: "#1f1b16",
  ink2: "#4a4236",
  ink3: "#6b5a3c",
  terracotta: "#c8664a",
  terracottaInk: "#b5533a",
  tint: "#fbe6d6",
  mustard: "#d9a441",
};
const SERIF = `'Young Serif', Georgia, 'Times New Roman', serif`;
const SANS = `'Work Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif`;

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const MONTHS = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

/** "19.–21. Dezember 2026", "30. Dezember 2026 – 2. Januar 2027" from ISO dates. */
export function mailDateRange(start: string, end: string): string {
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  if (!sy || !ey) return "";
  if (start === end) return `${sd}. ${MONTHS[sm - 1]} ${sy}`;
  if (sy === ey && sm === em) return `${sd}.–${ed}. ${MONTHS[em - 1]} ${ey}`;
  if (sy === ey) return `${sd}. ${MONTHS[sm - 1]} – ${ed}. ${MONTHS[em - 1]} ${ey}`;
  return `${sd}. ${MONTHS[sm - 1]} ${sy} – ${ed}. ${MONTHS[em - 1]} ${ey}`;
}

export type MailContent = {
  /** Hidden preview text shown next to the subject in the inbox. */
  preheader: string;
  greeting: string;
  /** Small caps label above the card title, e.g. "Erinnerung". */
  eyebrow: string;
  /** Trip name, shown big in the card. */
  title: string;
  /** Line under the title, e.g. the dates. */
  meta?: string;
  /** Paragraphs above the button. */
  intro: string[];
  cta: { label: string; url: string };
  /** Code to type in instead of opening the link, shown big under the button. */
  code?: { label: string; value: string; hint: string };
  /** Short paragraphs below the button (how it works etc.). */
  details?: string[];
  /** Why the recipient gets this email. */
  footer: string;
};

/** Render a branded email as HTML plus a plain-text alternative. */
export function renderMail(m: MailContent): { html: string; text: string } {
  const e = escapeHtml;
  const logo = `${SITE_URL}/pwa-192x192.png`;
  const p = (t: string, extra = "") =>
    `<p style="margin:0 0 14px;font:400 16px/1.55 ${SANS};color:${C.ink2};${extra}">${e(t)}</p>`;

  const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${e(m.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Young+Serif&family=Work+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>
  @media (max-width: 520px) {
    .hd-pad { padding-left: 20px !important; padding-right: 20px !important; }
    .hd-title { font-size: 26px !important; }
  }
  a { color: ${C.terracottaInk}; }
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${e(m.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};">
<tr><td align="center" style="padding:32px 12px 40px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">

    <!-- Logo + wordmark -->
    <tr><td class="hd-pad" style="padding:0 28px 22px;">
      <a href="${e(SITE_URL)}" style="text-decoration:none;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="vertical-align:middle;"><img src="${e(logo)}" width="40" height="40" alt="" style="display:block;border:1.5px solid ${C.ink};border-radius:10px;"></td>
          <td style="vertical-align:middle;padding-left:12px;font:400 30px/1 ${SERIF};color:${C.terracottaInk};">herda</td>
        </tr></table>
      </a>
    </td></tr>

    <!-- Card -->
    <tr><td style="padding:0 4px 0 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.card};border:1.5px solid ${C.ink};border-radius:18px;box-shadow:4px 4px 0 ${C.ink};">
        <tr><td align="center" style="padding:0;line-height:0;font-size:0;">
          <div style="display:inline-block;width:84px;height:14px;background:${C.mustard};opacity:.85;border-radius:0 0 3px 3px;"></div>
        </td></tr>
        <tr><td class="hd-pad" style="padding:22px 32px 30px;">
          ${p(m.greeting, `color:${C.ink};`)}
          <div style="margin:18px 0 20px;padding:18px 20px;background:${C.tint};border-radius:14px;">
            <div style="font:600 11px/1 ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${C.terracottaInk};">${e(m.eyebrow)}</div>
            <div class="hd-title" style="margin-top:10px;font:400 30px/1.15 ${SERIF};color:${C.ink};">${e(m.title)}</div>
            ${m.meta ? `<div style="margin-top:6px;font:400 14px/1.4 ${SANS};color:${C.ink3};">${e(m.meta)}</div>` : ""}
          </div>
          ${m.intro.map((t) => p(t)).join("")}
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 24px;"><tr>
            <td style="background:${C.terracotta};border:1.5px solid ${C.ink};border-radius:999px;box-shadow:2px 2px 0 ${C.ink};">
              <a href="${e(m.cta.url)}" style="display:inline-block;padding:13px 28px;font:600 16px/1 ${SANS};color:${C.card};text-decoration:none;border-radius:999px;">${e(m.cta.label)} &rarr;</a>
            </td>
          </tr></table>
          ${
            m.code
              ? `<div style="margin:0 0 24px;padding:16px 20px;border:1.5px solid ${C.ink};border-radius:14px;background:${C.paper};">
            <div style="font:600 11px/1 ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${C.ink3};">${e(m.code.label)}</div>
            <div style="margin-top:10px;font:600 34px/1 ${SANS};letter-spacing:.3em;color:${C.ink};">${e(m.code.value)}</div>
            <div style="margin-top:10px;font:400 14px/1.5 ${SANS};color:${C.ink2};">${e(m.code.hint)}</div>
          </div>`
              : ""
          }
          ${(m.details ?? []).map((t) => p(t, "font-size:14px;")).join("")}
          <div style="margin-top:22px;padding-top:16px;border-top:1.5px dashed ${C.sunk};font:400 13px/1.5 ${SANS};color:${C.ink3};">
            Der Button funktioniert nicht? Kopiere diesen Link in deinen Browser:<br>
            <a href="${e(m.cta.url)}" style="color:${C.terracottaInk};word-break:break-all;">${e(m.cta.url)}</a>
          </div>
        </td></tr>
      </table>
    </td></tr>

    <!-- Footer -->
    <tr><td class="hd-pad" style="padding:26px 28px 0;font:400 12px/1.6 ${SANS};color:${C.ink3};text-align:center;">
      ${e(m.footer)}<br>
      <span style="font-family:${SERIF};color:${C.terracottaInk};">herda</span> · Gruppenreisen ohne Chaos oder so
    </td></tr>

  </table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    m.greeting,
    "",
    `${m.eyebrow}: ${m.title}${m.meta ? ` (${m.meta})` : ""}`,
    "",
    ...m.intro.flatMap((t) => [t, ""]),
    `${m.cta.label}: ${m.cta.url}`,
    "",
    ...(m.code ? [`${m.code.label}: ${m.code.value}`, m.code.hint, ""] : []),
    ...(m.details ?? []).flatMap((t) => [t, ""]),
    "--",
    m.footer,
    "herda – Gruppenreisen ohne Chaos oder so",
  ].join("\n");

  return { html, text };
}
