// Sign-in, sign-up and password emails in the herda look, in German.
// The auth library only sends a plain English text mail and has no templates yet. It does let
// us choose the `sendEmail` mutation, so convex/auth.ts points it here: we recognise which mail
// it is (by its subject), take the link out of the text, render our branded layout and hand that
// to the Resend component. A mail we don't recognise goes out unchanged.
import { v } from "convex/values";
import { components } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { renderMail, type MailContent } from "./lib/mail";
import { issueLoginCode } from "./loginCodes";

type Kind = "signIn" | "validate" | "recovery";

/** Subjects the auth library uses (@convex-dev/auth, email-magic-link / email-password). */
const KINDS: Record<string, Kind> = {
  "Your sign-in link": "signIn",
  "Validate your email address": "validate",
  "Reset your password": "recovery",
};

/** "10 minutes" / "1 hour" from the library's text → "10 Minuten" / "1 Stunde". */
function germanDuration(text: string): string | null {
  const m = /stops working after (\d+) (minute|minutes|hour|hours)\b/.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2].startsWith("hour") ? (n === 1 ? "Stunde" : "Stunden") : n === 1 ? "Minute" : "Minuten";
  return `${n} ${unit}`;
}

export function content(kind: Kind, link: string, validFor: string | null, code?: string): { subject: string; mail: MailContent } {
  const sameBrowser = `Der Link gilt ${validFor ?? "nur kurz"} und funktioniert nur in dem Browser, in dem du ihn angefordert hast.`;
  const notYou = "Du hast das nicht angefordert? Dann kannst du diese Mail einfach ignorieren.";
  switch (kind) {
    case "signIn":
      return {
        subject: "Dein Anmeldelink für herda",
        mail: {
          preheader: "Ein Tipp auf den Button und du bist angemeldet.",
          greeting: "Hallo!",
          eyebrow: "Anmelden",
          title: "Dein Anmeldelink",
          intro: ["Tipp auf den Button, um dich bei herda anzumelden. Ein Passwort brauchst du dafür nicht."],
          cta: { label: "Jetzt anmelden", url: link },
          code: code
            ? {
                label: "Oder gib diesen Code ein",
                value: code,
                hint: "Öffnet sich der Link in einem anderen Browser als herda? Dann tipp den Code in herda ein, dort, wo du den Link angefordert hast.",
              }
            : undefined,
          details: [code ? `Link und Code gelten ${validFor ?? "nur kurz"}. Der Link funktioniert nur in dem Browser, in dem du ihn angefordert hast.` : sameBrowser, notYou],
          footer: "Du bekommst diese Mail, weil mit deiner Adresse ein Anmeldelink für herda angefordert wurde.",
        },
      };
    case "validate":
      return {
        subject: "Bestätige deine E-Mail-Adresse für herda",
        mail: {
          preheader: "Noch ein Klick, dann ist dein herda-Konto bereit.",
          greeting: "Hallo und willkommen!",
          eyebrow: "Willkommen bei herda",
          title: "Fast geschafft",
          intro: ["Bestätige kurz deine E-Mail-Adresse. Danach ist dein Konto bereit und du kannst mit deiner Herde losplanen."],
          cta: { label: "E-Mail bestätigen", url: link },
          details: [sameBrowser, notYou],
          footer: "Du bekommst diese Mail, weil mit deiner Adresse ein Konto bei herda angelegt wurde.",
        },
      };
    case "recovery":
      return {
        subject: "Neues Passwort für herda",
        mail: {
          preheader: "Hier kannst du ein neues Passwort setzen.",
          greeting: "Hallo!",
          eyebrow: "Passwort vergessen",
          title: "Neues Passwort setzen",
          intro: ["Tipp auf den Button und wähl ein neues Passwort. Dein altes Passwort funktioniert dann nicht mehr."],
          cta: { label: "Neues Passwort setzen", url: link },
          details: [sameBrowser, "Du hast das nicht angefordert? Dann ignorier diese Mail. Dein Passwort bleibt, wie es ist."],
          footer: "Du bekommst diese Mail, weil für dein herda-Konto ein neues Passwort angefordert wurde.",
        },
      };
  }
}

/** Same arguments as the Resend component's `lib.sendEmail`, which the auth library calls. */
export const send = internalMutation({
  args: {
    options: v.object({
      apiKey: v.string(),
      initialBackoffMs: v.number(),
      retryAttempts: v.number(),
      testMode: v.boolean(),
      onEmailEvent: v.optional(v.object({ fnHandle: v.string() })),
    }),
    from: v.string(),
    to: v.array(v.string()),
    subject: v.optional(v.string()),
    text: v.optional(v.string()),
    html: v.optional(v.string()),
    cc: v.optional(v.array(v.string())),
    bcc: v.optional(v.array(v.string())),
    replyTo: v.optional(v.array(v.string())),
    headers: v.optional(v.array(v.object({ name: v.string(), value: v.string() }))),
    idempotencyKey: v.optional(v.string()),
  },
  returns: v.string(),
  handler: async (ctx, args): Promise<string> => {
    const kind = args.subject ? KINDS[args.subject] : undefined;
    const link = args.text ? /https?:\/\/\S+/.exec(args.text)?.[0] : undefined;
    if (!kind || !link || args.html) return await ctx.runMutation(components.resend.lib.sendEmail, args);
    // Sign-in mails also get a short code that the app trades for the link (convex/loginCodes.ts).
    const code = kind === "signIn" && args.to.length === 1 ? await issueLoginCode(ctx, args.to[0], link) : undefined;
    const { subject, mail } = content(kind, link, germanDuration(args.text ?? ""), code ?? undefined);
    const { html, text } = renderMail(mail);
    return await ctx.runMutation(components.resend.lib.sendEmail, { ...args, subject, html, text });
  },
});
