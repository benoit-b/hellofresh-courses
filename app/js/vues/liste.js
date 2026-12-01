import { get } from '../api.js';
import { esc, entete, chargement, DIFFICULTES } from '../ui.js';

let derniereRecherche = '';
let filtreFavoris = false;

export async function vueListe(conteneur, { actif }) {
  entete('Mes recettes');

  conteneur.innerHTML = `
    <label class="recherche">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <input type="search" id="q" placeholder="Recette ou ingrédient…" value="${esc(derniereRecherche)}"
             autocomplete="off" enterkeyhint="search" aria-label="Rechercher une recette">
    </label>
    <div class="filtres">
      <button class="puce" id="favoris" aria-pressed="${filtreFavoris}">★ Favoris</button>
      <span class="compteur" id="compteur"></span>
    </div>
    <div id="resultats"></div>`;

  const champ = conteneur.querySelector('#q');
  const resultats = conteneur.querySelector('#resultats');
  const compteur = conteneur.querySelector('#compteur');
  const boutonFavoris = conteneur.querySelector('#favoris');

  async function charger() {
    chargement(resultats);
    const params = new URLSearchParams();
    if (derniereRecherche) params.set('q', derniereRecherche);
    if (filtreFavoris) params.set('favori', '1');
    const qs = params.toString();
    const recettes = await get('/recettes' + (qs ? '?' + qs : ''));
    if (!actif()) return;

    compteur.textContent = `${recettes.length} recette${recettes.length > 1 ? 's' : ''}`;

    if (!recettes.length) {
      const filtre = derniereRecherche || filtreFavoris;
      resultats.innerHTML = `<div class="vide">
        <p>${filtre ? 'Aucune recette ne correspond.' : 'Aucune recette pour l’instant.<br>Ajoute ta première fiche HelloFresh !'}</p>
        ${filtre ? '' : '<a class="bouton" href="#/nouvelle">Ajouter une recette</a>'}
      </div>`;
      return;
    }

    resultats.innerHTML = recettes.map((r) => `
      <a class="carte recette" href="#/recette/${r.id}">
        <div class="recette__corps">
          <h2 class="recette__titre">${esc(r.titre)}</h2>
          ${r.sous_titre ? `<p class="recette__sous">${esc(r.sous_titre)}</p>` : ''}
          <div class="meta">
            ${r.temps_minutes ? `<span>⏱ ${r.temps_minutes} min</span>` : ''}
            ${r.difficulte ? `<span>${DIFFICULTES[r.difficulte]}</span>` : ''}
            <span>${r.nb_ingredients} ingrédient${r.nb_ingredients > 1 ? 's' : ''}</span>
          </div>
        </div>
        ${r.favori ? '<span class="etoile" aria-label="Favori">★</span>' : ''}
      </a>`).join('');
  }

  let minuteur;
  champ.addEventListener('input', () => {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => {
      derniereRecherche = champ.value.trim();
      charger().catch(() => {});
    }, 300);
  });

  boutonFavoris.addEventListener('click', () => {
    filtreFavoris = !filtreFavoris;
    boutonFavoris.setAttribute('aria-pressed', String(filtreFavoris));
    charger().catch(() => {});
  });

  await charger();
}
