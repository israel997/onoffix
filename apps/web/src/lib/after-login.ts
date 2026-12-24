// Page à rouvrir une fois connecté (ex. l'autorisation du connecteur Claude), gardée
// en sessionStorage pour survivre au détour par la vérification OTP ou Google.
const KEY = 'ooffix.afterLogin';

export function rememberAfterLogin(path: string) {
  sessionStorage.setItem(KEY, path);
}

/** Destination après connexion : la page mémorisée si elle est sûre, sinon le dashboard. */
export function consumeAfterLogin(): string {
  const path = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  // Chemin interne uniquement : jamais d'URL absolue (redirection ouverte).
  return path && path.startsWith('/oauth/authorize') ? path : '/dashboard';
}

/** Vrai si l'utilisateur se connecte pour autoriser Claude (message dédié sur le login). */
export function isConnectingClaude(): boolean {
  return (sessionStorage.getItem(KEY) ?? '').startsWith('/oauth/authorize');
}
