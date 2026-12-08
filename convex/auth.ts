import { components, internal } from "./_generated/api";
import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupEmailMagicLink } from "@convex-dev/auth/methods/email-magic-link/server";
import { setupEmailPassword } from "@convex-dev/auth/methods/email-password/server";
import { MAIL_FROM, RESEND_API_KEY, SITE_URL } from "./lib/env";

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

export const { sendEmailMagicLink, signInWithEmailMagicLink } =
  setupEmailMagicLink(auth, {
    component: components.authEmail,
    emailSender: {
      kind: "resend",
      sendEmail: components.resend.lib.sendEmail,
      apiKey: RESEND_API_KEY,
      from: MAIL_FROM,
    },
    url: `${SITE_URL}/anmelden/link`,
  }).attachUserCallbacks({
    createUser: internal.users.createUser,
    onSignIn: internal.users.onSignIn,
  });

// Second sign-in method: email + password. Accounts resolve through the same
// verified emails as the magic link, so both methods reach the same user.
// New accounts are created via magic link; a signed-in user sets a first
// password with users.setPassword. Sign-up with password is not exported.
export const {
  signInWithEmailPassword,
  changePassword,
  startPasswordRecovery,
  checkPasswordRecovery,
  completePasswordRecovery,
} = setupEmailPassword(auth, {
  component: components.authEmail,
  passwordComponent: components.authPassword,
  emailSender: {
    kind: "resend",
    sendEmail: components.resend.lib.sendEmail,
    apiKey: RESEND_API_KEY,
    from: MAIL_FROM,
  },
  urls: {
    signUp: `${SITE_URL}/anmelden/link`,
    changeEmail: `${SITE_URL}/profil`,
    recovery: `${SITE_URL}/anmelden/passwort`,
  },
}).attachUserCallbacks({
  createUser: internal.users.createUser,
  onSignIn: internal.users.onSignIn,
});
