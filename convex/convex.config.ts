import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import authEmail from "@convex-dev/auth/components/email/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";
import resend from "@convex-dev/resend/convex.config.js";

const app = defineApp({
  env: {
    // Frontend origin used in emailed links, e.g. https://herda.example.com
    SITE_URL: v.optional(v.string()),
    // Resend API key and verified sender address for magic links + invitations.
    RESEND_API_KEY: v.optional(v.string()),
    MAIL_FROM: v.optional(v.string()),
  },
});
app.use(auth);
app.use(authEmail);
app.use(authPassword);
app.use(authUsername);
app.use(resend);
export default app;
