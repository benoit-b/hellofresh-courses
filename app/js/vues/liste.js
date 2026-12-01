import { get } from '../api.js';
import { esc, entete, chargement, formatTemps } from '../ui.js';

let derniereRecherche = '';
let filtreFavoris = false;
let filtreEtiquette = '';

export async function vueListe(conteneur, { actif }) {
  entete('Mes recettes');

  conteneur.innerHTML = `
    <label class="recherche">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <input type="search" id="q" placeholder="Recette ou ingrédient…" value="${esc(derniereRecherche)}"
             autocomplete="off" enterkeyhint="search" aria-label="Rechercher une recette">
    </label>
    <div class="filtres filtres--defilant" id="filtres"></div>
    <p class="compteur" id="compteur"></p>
    <div id="resultats"></div>`;

  const champ = conteneur.querySelector('#q');
  const resultats = conteneur.querySelector('#resultats');
  const compteur = conteneur.querySelector('#compteur');
  const zoneFiltres = conteneur.querySelector('#filtres');

  // Puces de filtre : Favoris + étiquettes présentes dans la base
  function rendreFiltres(etiquettes) {
    zoneFiltres.innerHTML = `
      <button class="puce" data-filtre="favoris" aria-pressed="${filtreFavoris}">★ Favoris</button>
      ${etiquettes.map((e) => `<button class="puce" data-etiquette="${esc(e.nom)}"
         aria-pressed="${e.nom === filtreEtiquette}">${esc(e.nom)}</button>`).join('')}`;

    zoneFiltres.querySelector('[data-filtre="favoris"]').addEventListener('click', (ev) => {
      filtreFavoris = !filtreFavoris;
      ev.currentTarget.setAttribute('aria-pressed', String(filtreFavoris));
      charger().catch(() => {});
    });
    zoneFiltres.querySelectorAll('[data-etiquette]').forEach((b) => b.addEventListener('click', () => {
      filtreEtiquette = filtreEtiquette === b.dataset.etiquette ? '' : b.dataset.etiquette;
      zoneFiltres.querySelectorAll('[data-etiquette]').forEach((x) =>
        x.setAttribute('aria-pressed', String(x.dataset.etiquette === filtreEtiquette)));
      charger().catch(() => {});
    }));
  }

  async function charger() {
    chargement(resultats);
    const params = new URLSearchParams();
    if (derniereRecherche) params.set('q', derniereRecherche);
    if (filtreFavoris) params.set('favori', '1');
    if (filtreEtiquette) params.set('etiquette', filtreEtiquette);
    const qs = params.toString();
    const recettes = await get('/recettes' + (qs ? '?' + qs : ''));
    if (!actif()) return;

    compteur.textContent = `${recettes.length} recette${recettes.length > 1 ? 's' : ''}`;

    if (!recettes.length) {
      const filtre = derniereRecherche || filtreFavoris || filtreEtiquette;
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
            ${r.temps_cuisine_min ? `<span>⏱ ${formatTemps(r.temps_cuisine_min, r.temps_cuisine_max)}</span>` : ''}
            <span>${r.nb_ingredients} ingrédient${r.nb_ingredients > 1 ? 's' : ''}</span>
            ${r.nb_etapes ? `<span>${r.nb_etapes} étape${r.nb_etapes > 1 ? 's' : ''}</span>` : ''}
          </div>
          ${r.etiquettes.length ? `<div class="etiquettes">${r.etiquettes.map((e) => `<span class="etiquette">${esc(e)}</span>`).join('')}</div>` : ''}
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

  const [etiquettes] = await Promise.all([get('/etiquettes').catch(() => []), charger()]);
  if (!actif()) return;
  // Si l'étiquette filtrée n'existe plus (recette supprimée), on retire le filtre
  if (filtreEtiquette && !etiquettes.some((e) => e.nom === filtreEtiquette)) {
    filtreEtiquette = '';
    await charger();
  }
  rendreFiltres(etiquettes);
}
