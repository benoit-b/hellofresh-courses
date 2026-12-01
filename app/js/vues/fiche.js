import { get, patch, del } from '../api.js';
import {
  esc, entete, chargement, toast, texteQuantite, formatTemps, formatNombre, NUTRITION,
  personnesPreferees, setPersonnesPreferees,
} from '../ui.js';

// Étapes cochées pendant la cuisine, mémorisées le temps de la session
const cleEtapes = (id) => `hf_etapes_faites_${id}`;
function etapesFaites(id) {
  try { return new Set(JSON.parse(sessionStorage.getItem(cleEtapes(id)) || '[]')); } catch { return new Set(); }
}
function memoriserEtapes(id, faites) {
  try { sessionStorage.setItem(cleEtapes(id), JSON.stringify([...faites])); } catch { /* ignore */ }
}

export async function vueFiche(conteneur, { id, actif }) {
  entete('Recette', '#/');
  chargement(conteneur);

  const r = await get(`/recettes/${id}`);
  if (!actif()) return;
  entete(r.titre, '#/');

  let personnes = personnesPreferees();
  const faites = etapesFaites(r.id);
  const aAcheter = r.ingredients.filter((i) => !i.placard);
  const aAjouter = r.ingredients.filter((i) => i.placard);

  const listeIngredients = (liste) => `<ul class="ingredients">${liste.map((i) => `
      <li><span>${esc(i.nom)}</span><span class="qte">${texteQuantite(i, personnes)}</span></li>`).join('')}</ul>`;

  const tableauNutrition = () => {
    const n = r.nutrition;
    if (!n) return '';
    const lignes = NUTRITION.filter((l) => n.portion?.[l.cle] !== undefined || n.cent_g?.[l.cle] !== undefined);
    return `<details class="carte nutrition">
      <summary>Valeurs nutritionnelles</summary>
      <table>
        <thead><tr><th></th><th>Par portion</th><th>Pour 100 g</th></tr></thead>
        <tbody>${lignes.map((l) => `<tr${l.retrait ? ' class="retrait"' : ''}>
          <th scope="row">${l.libelle}</th>
          <td>${formatNombre(n.portion?.[l.cle] ?? '')}</td>
          <td>${formatNombre(n.cent_g?.[l.cle] ?? '')}</td></tr>`).join('')}</tbody>
      </table>
    </details>`;
  };

  function rendre() {
    const tempsCuisine = formatTemps(r.temps_cuisine_min, r.temps_cuisine_max);
    const tempsTotal = formatTemps(r.temps_total_min, r.temps_total_max);

    conteneur.innerHTML = `
      <div class="carte">
        <h2 class="fiche__titre">${esc(r.titre)}</h2>
        ${r.sous_titre ? `<p class="fiche__sous">${esc(r.sous_titre)}</p>` : ''}
        ${r.etiquettes.length ? `<div class="etiquettes">${r.etiquettes.map((e) => `<span class="etiquette">${esc(e)}</span>`).join('')}</div>` : ''}
        ${tempsCuisine || tempsTotal ? `<div class="temps">
          ${tempsCuisine ? `<div><span>En cuisine</span><strong>${tempsCuisine}</strong></div>` : ''}
          ${tempsTotal ? `<div><span>À table dans</span><strong>${tempsTotal}</strong></div>` : ''}
        </div>` : ''}
        ${r.description ? `<p class="fiche__description">${esc(r.description)}</p>` : ''}
      </div>

      <div class="carte portions">
        <strong>Personnes</strong>
        <div class="segment" role="group" aria-label="Nombre de personnes">
          ${[2, 3, 4].map((n) => `<button data-p="${n}" aria-pressed="${n === personnes}">${n}</button>`).join('')}
        </div>
      </div>
      ${personnes !== r.personnes_fiche ? `<p class="note-estimation">La fiche indique les quantités pour ${r.personnes_fiche} personnes : les valeurs précédées de ≈ sont recalculées.</p>` : ''}

      ${r.ustensiles ? `<h3 class="section-titre">Mes ustensiles</h3><div class="carte">${esc(r.ustensiles)}</div>` : ''}

      <h3 class="section-titre">Ingrédients pour ${personnes} personnes</h3>
      <div class="carte">${aAcheter.length ? listeIngredients(aAcheter) : '<p class="doux">Aucun ingrédient saisi.</p>'}</div>

      ${aAjouter.length ? `<h3 class="section-titre">À ajouter vous-même</h3>
      <div class="carte">${listeIngredients(aAjouter)}</div>` : ''}

      ${r.etapes.length ? `<h3 class="section-titre">Préparation <span class="doux">· touche une étape pour la cocher</span></h3>
      <ol class="etapes">${r.etapes.map((e) => `
        <li class="carte etape${faites.has(e.numero) ? ' etape--faite' : ''}" data-numero="${e.numero}"
            role="button" tabindex="0" aria-pressed="${faites.has(e.numero)}">
          <div class="etape__entete">
            <span class="etape__numero" aria-hidden="true">${faites.has(e.numero) ? '✓' : e.numero}</span>
            <h4 class="etape__titre">${e.titre ? esc(e.titre) : `Étape ${e.numero}`}</h4>
          </div>
          <ul class="etape__consignes">${e.instructions.split('\n').map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        </li>`).join('')}
      </ol>
      ${faites.size ? '<button class="bouton bouton--secondaire bouton--plein" id="reinitialiser">Décocher toutes les étapes</button>' : ''}` : ''}

      ${tableauNutrition()}

      ${r.notes ? `<h3 class="section-titre">Mes notes</h3><div class="carte"><p class="texte-long">${esc(r.notes)}</p></div>` : ''}
      ${r.semaine ? `<p class="reference">Fiche ${esc(r.semaine)}</p>` : ''}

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

    // Cocher / décocher une étape pendant la cuisine
    conteneur.querySelectorAll('.etape').forEach((li) => {
      const basculer = () => {
        const n = Number(li.dataset.numero);
        if (faites.has(n)) faites.delete(n); else faites.add(n);
        memoriserEtapes(r.id, faites);
        const y = window.scrollY;
        rendre();
        window.scrollTo(0, y);
      };
      li.addEventListener('click', basculer);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); basculer(); } });
    });
    conteneur.querySelector('#reinitialiser')?.addEventListener('click', () => {
      faites.clear();
      memoriserEtapes(r.id, faites);
      rendre();
    });

    conteneur.querySelector('#favori').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try {
        const maj = await patch(`/recettes/${r.id}`, { favori: !r.favori });
        r.favori = maj.favori;
        toast(r.favori ? 'Ajoutée aux favoris' : 'Retirée des favoris');
      } catch (err) {
        toast(err.message, 'erreur');
      }
      if (actif()) rendre();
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
