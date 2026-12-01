import { get, patch, del } from '../api.js';
import {
  esc, entete, chargement, toast, texteQuantite, DIFFICULTES,
  personnesPreferees, setPersonnesPreferees,
} from '../ui.js';

export async function vueFiche(conteneur, { id, actif }) {
  entete('Recette', '#/');
  chargement(conteneur);

  const r = await get(`/recettes/${id}`);
  if (!actif()) return;
  entete(r.titre, '#/');

  let personnes = personnesPreferees();
  const aAcheter = r.ingredients.filter((i) => !i.placard);
  const placard  = r.ingredients.filter((i) => i.placard);

  const listeIngredients = (liste) => `<ul class="ingredients">${liste.map((i) => `
      <li><span>${esc(i.nom)}</span><span class="qte">${texteQuantite(i, personnes)}</span></li>`).join('')}</ul>`;

  function rendre() {
    conteneur.innerHTML = `
      <div class="carte">
        <h2 class="fiche__titre">${esc(r.titre)}</h2>
        ${r.sous_titre ? `<p class="fiche__sous">${esc(r.sous_titre)}</p>` : ''}
        <div class="meta">
          ${r.temps_minutes ? `<span>⏱ ${r.temps_minutes} min</span>` : ''}
          ${r.difficulte ? `<span>${DIFFICULTES[r.difficulte]}</span>` : ''}
        </div>
      </div>

      <div class="carte portions">
        <strong>Personnes</strong>
        <div class="segment" role="group" aria-label="Nombre de personnes">
          ${[2, 3, 4].map((n) => `<button data-p="${n}" aria-pressed="${n === personnes}">${n}</button>`).join('')}
        </div>
      </div>

      <h3 class="section-titre">Ingrédients</h3>
      <div class="carte">${aAcheter.length ? listeIngredients(aAcheter) : '<p class="doux">Aucun ingrédient saisi.</p>'}</div>

      ${placard.length ? `<h3 class="section-titre">À avoir chez vous</h3>
      <div class="carte">${listeIngredients(placard)}</div>` : ''}

      ${r.etapes ? `<h3 class="section-titre">Préparation</h3><div class="carte"><p class="texte-long">${esc(r.etapes)}</p></div>` : ''}
      ${r.notes ? `<h3 class="section-titre">Mes notes</h3><div class="carte"><p class="texte-long">${esc(r.notes)}</p></div>` : ''}

      <div class="actions">
        <button class="bouton bouton--secondaire" id="favori">${r.favori ? '★ Retirer des favoris' : '☆ Ajouter aux favoris'}</button>
        <a class="bouton" href="#/recette/${r.id}/modifier">Modifier</a>
      </div>
      <div class="actions">
        <button class="bouton bouton--danger" id="supprimer">Supprimer la recette</button>
      </div>`;

    conteneur.querySelectorAll('.segment button').forEach((b) => b.addEventListener('click', () => {
      personnes = Number(b.dataset.p);
      setPersonnesPreferees(personnes);
      rendre();
    }));

    conteneur.querySelector('#favori').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try {
        const maj = await patch(`/recettes/${r.id}`, { favori: !r.favori });
        r.favori = maj.favori;
        toast(r.favori ? 'Ajoutée aux favoris' : 'Retirée des favoris');
      } catch (err) {
        toast(err.message, 'erreur');
      }
      rendre();
    });

    conteneur.querySelector('#supprimer').addEventListener('click', async () => {
      if (!confirm(`Supprimer « ${r.titre} » ? Cette action est définitive.`)) return;
      try {
        await del(`/recettes/${r.id}`);
        toast('Recette supprimée');
        location.hash = '#/';
      } catch (err) {
        toast(err.message, 'erreur');
      }
    });
  }

  rendre();
}
