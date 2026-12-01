// Petits utilitaires d'interface partagés par les vues

/** Échappe le texte avant de l'insérer dans du HTML. */
export function esc(valeur) {
  return String(valeur ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

/** Message éphémère en bas de l'écran. */
export function toast(message, type = 'info') {
  const zone = document.getElementById('toasts');
  zone.replaceChildren(); // un seul message à la fois
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'erreur' ? ' toast--erreur' : '');
  el.textContent = message;
  zone.append(el);
  setTimeout(() => el.remove(), type === 'erreur' ? 5000 : 2800);
}

/** Titre de l'en-tête + bouton retour éventuel. */
export function entete(titre, retour = null) {
  document.getElementById('titre').textContent = titre;
  document.title = titre === 'Mes recettes' ? titre : `${titre} · Mes recettes`;
  const bouton = document.getElementById('retour');
  bouton.hidden = !retour;
  bouton.onclick = retour ? () => (location.hash = retour) : null;
}

export function chargement(conteneur) {
  conteneur.innerHTML = '<div class="chargement" role="status" aria-label="Chargement"></div>';
}

/** Nombre → texte français : 1.5 → « 1,5 », 0.5 → « ½ ». */
export function formatNombre(n) {
  if (n === null || n === undefined || n === '') return '';
  const fractions = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
  const entier = Math.floor(n);
  const reste = Math.round((n - entier) * 100) / 100;
  if (fractions[reste]) return (entier > 0 ? entier + ' ' : '') + fractions[reste];
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n);
}

/**
 * Quantité d'un ingrédient pour N personnes.
 * Si la fiche ne donne pas la valeur, on l'estime à partir d'une autre colonne.
 * Renvoie { valeur, approx } ou null.
 */
export function quantitePour(ing, personnes) {
  const exacte = ing['quantite_' + personnes];
  if (exacte !== null && exacte !== undefined) return { valeur: exacte, approx: false };
  for (const p of [2, 4, 3]) {
    const v = ing['quantite_' + p];
    if (v !== null && v !== undefined) {
      return { valeur: Math.round((v * personnes / p) * 100) / 100, approx: true };
    }
  }
  return null;
}

export function texteQuantite(ing, personnes) {
  const q = quantitePour(ing, personnes);
  if (!q) return ing.unite ? esc(ing.unite) : '';
  const texte = `${formatNombre(q.valeur)}${ing.unite ? ' ' + esc(ing.unite) : ''}`;
  return q.approx ? `<span class="approx" title="Estimé à partir d'une autre colonne">≈ ${texte}</span>` : texte;
}

export const DIFFICULTES = { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' };

/** Nombre de personnes préféré (mémorisé). */
export function personnesPreferees() {
  try { return Number(localStorage.getItem('hf_personnes')) || 2; } catch { return 2; }
}
export function setPersonnesPreferees(n) {
  try { localStorage.setItem('hf_personnes', String(n)); } catch { /* ignore */ }
}
