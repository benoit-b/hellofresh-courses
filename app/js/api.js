// Accès à l'API PHP (même domaine : /api)
const BASE = './api';
const CLE_STOCKAGE = 'hf_cle_api';

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function getCle() {
  try { return localStorage.getItem(CLE_STOCKAGE) || ''; } catch { return ''; }
}

export function setCle(cle) {
  try {
    if (cle) localStorage.setItem(CLE_STOCKAGE, cle);
    else localStorage.removeItem(CLE_STOCKAGE);
  } catch { /* stockage indisponible (navigation privée) */ }
}

export async function api(methode, route, corps, cle = getCle()) {
  const options = { method: methode, headers: { 'X-API-Key': cle } };
  if (corps !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(corps);
  }

  let reponse;
  try {
    reponse = await fetch(BASE + route, options);
  } catch {
    throw new ApiError('Connexion au serveur impossible. Vérifie ta connexion internet.', 0);
  }

  const donnees = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    throw new ApiError(donnees?.error || `Erreur ${reponse.status}`, reponse.status, donnees?.details);
  }
  return donnees;
}

// Raccourcis
export const get   = (route)        => api('GET', route);
export const post  = (route, corps) => api('POST', route, corps);
export const put   = (route, corps) => api('PUT', route, corps);
export const patch = (route, corps) => api('PATCH', route, corps);
export const del   = (route)        => api('DELETE', route);
