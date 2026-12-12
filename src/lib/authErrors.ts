// German texts for the user errors of @convex-dev/auth's password and sign-in link flows.
import type { SendResult } from '@convex-dev/auth/methods/email-magic-link/react'

type AuthUserError = { error: string; retryAfterMs?: number; minimumLength?: number; maximumLength?: number }

export function passwordErrorText(userError: AuthUserError): string {
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
      return 'E-Mail oder Passwort stimmt nicht.'
    case 'USER_NOT_FOUND':
    case 'EMAIL_NOT_FOUND':
      return 'Zu dieser E-Mail gibt es kein Konto. Melde dich per E-Mail-Link an.'
    case 'INVALID_EMAIL':
      return 'Das ist keine gültige E-Mail-Adresse.'
    case 'RATE_LIMITED':
      return `Zu viele Versuche. Versuch es in ${Math.max(1, Math.ceil((userError.retryAfterMs ?? 60_000) / 60_000))} Min nochmal.`
    case 'PASSWORD_TOO_SHORT':
      return `Das Passwort braucht mindestens ${userError.minimumLength ?? 10} Zeichen.`
    case 'PASSWORD_TOO_LONG':
      return `Das Passwort darf höchstens ${userError.maximumLength} Zeichen haben.`
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return 'Das Passwort darf nicht mit einem Leerzeichen beginnen oder enden.'
    case 'PASSWORD_TOO_COMMON':
      return 'Dieses Passwort ist zu verbreitet. Nimm ein anderes.'
    case 'NOT_LOGGED_IN':
      return 'Du bist nicht mehr angemeldet.'
    case 'ALREADY_SET':
      return 'Du hast schon ein Passwort.'
    case 'NO_EMAIL':
      return 'Für ein Passwort braucht dein Konto eine bestätigte E-Mail-Adresse.'
    case 'MISSING_SECRET':
      return 'Öffne den Link im selben Browser, in dem du ihn angefordert hast.'
    case 'INVALID_CHALLENGE':
    case 'INCORRECT_CODE':
      return 'Der Link ist abgelaufen oder wurde schon benutzt. Fordere einen neuen an.'
    case 'WRONG_USER':
      return 'Dieser Link gehört zu einem anderen Konto.'
    default:
      return 'Das hat nicht geklappt. Versuch es nochmal.'
  }
}

/** Sending a sign-in link failed. */
export function sendErrorText(userError: Extract<SendResult, { success: false }>['userError']): string {
  switch (userError.error) {
    case 'INVALID_EMAIL':
      return 'Das ist keine gültige E-Mail-Adresse.'
    case 'RATE_LIMITED':
      return `Zu viele Versuche. Versuch es in ${Math.max(1, Math.ceil(userError.retryAfterMs / 60_000))} Min nochmal.`
    case 'OTHER_ERROR':
      return 'Der Link konnte nicht gesendet werden. Versuch es nochmal.'
    default:
      return userError satisfies never
  }
}
