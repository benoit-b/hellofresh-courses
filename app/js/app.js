// Routeur : #/  #/recette/12  #/recette/12/modifier  #/nouvelle  #/ingredients  #/reglages
import { getCle, ApiError } from './api.js';
import { toast } from './ui.js';
import { vueListe } from './vues/liste.js';
import { vueFiche } from './vues/fiche.js';
import { vueFormulaire } from './vues/formulaire.js';
import { vueIngredients } from './vues/ingredients.js';
import { vueReglages } from './vues/reglages.js';

const routes = [
  { motif: /^#?\/?$/,                    vue: vueListe,       onglet: 'recettes' },
  { motif: /^#\/recette\/(\d+)$/,          vue: vueFiche,       onglet: 'recettes' },
  { motif: /^#\/recette\/(\d+)\/modifier$/, vue: vueFormulaire,  onglet: 'recettes' },
  { motif: /^#\/nouvelle$/,                vue: vueFormulaire,  onglet: 'nouvelle' },
  { motif: /^#\/ingredients$/,             vue: vueIngredients, onglet: 'ingredients' },
  { motif: /^#\/reglages$/,                vue: vueReglages,    onglet: 'reglages' },
];

const conteneur = document.getElementById('vue');
let navigation = 0; // évite qu'une vue lente écrase une vue plus récente

async function afficher() {
  const hash = location.hash || '#/';

  // Première utilisation : on demande la clé API
  if (!getCle() && hash !== '#/reglages') {
    location.replace('#/reglages');
    return;
  }

  const route = routes.find((r) => r.motif.test(hash));
  if (!route) { location.replace('#/'); return; }

  document.querySelectorAll('.onglets a').forEach((a) => {
    if (a.dataset.onglet === route.onglet) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  const id = hash.match(route.motif)[1] ? Number(hash.match(route.motif)[1]) : null;
  const numero = ++navigation;
  const actif = () => numero === navigation;
  window.scrollTo(0, 0);

  try {
    await route.vue(conteneur, { id, actif });
  } catch (e) {
    if (numero !== navigation) return;
    if (e instanceof ApiError && e.status === 401) {
      toast('Clé API refusée : vérifie-la dans les réglages.', 'erreur');
      location.hash = '#/reglages';
      return;
    }
    console.error(e);
    conteneur.innerHTML = `<div class="vide"><p>${e instanceof ApiError ? e.message : 'Une erreur est survenue.'}</p>
      <button class="bouton bouton--secondaire" id="reessayer">Réessayer</button></div>`;
    document.getElementById('reessayer').onclick = afficher;
  }
}

window.addEventListener('hashchange', afficher);
afficher();
