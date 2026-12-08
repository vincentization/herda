import { env } from "../_generated/server";

export const SITE_URL = env.SITE_URL ?? "http://localhost:5173";
export const MAIL_FROM = env.MAIL_FROM ?? "herda <onboarding@resend.dev>";
export const RESEND_API_KEY = env.RESEND_API_KEY ?? "";
