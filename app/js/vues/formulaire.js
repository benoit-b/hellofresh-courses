import { get, post, put, ApiError } from '../api.js';
import { esc, entete, chargement, toast, formatNombre, DIFFICULTES } from '../ui.js';

const UNITES = ['g', 'kg', 'ml', 'cl', 'l', 'pièce', 'sachet', 'c. à s.', 'c. à c.', 'gousse', 'botte', 'tranche', 'pincée'];

/** Nombre stocké → valeur affichée dans un champ (virgule décimale). */
const versChamp = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

/** Valeur d'un champ → nombre ou null. */
function versNombre(texte) {
  const t = texte.trim().replace(',', '.');
  if (t === '') return null;
  // Accepte aussi « 1/2 »
  const fraction = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

export async function vueFormulaire(conteneur, { id, actif }) {
  const edition = id !== null;
  entete(edition ? 'Modifier la recette' : 'Nouvelle recette', edition ? `#/recette/${id}` : '#/');
  chargement(conteneur);

  const [recette, ingredientsConnus] = await Promise.all([
    edition ? get(`/recettes/${id}`) : Promise.resolve(null),
    get('/ingredients').catch(() => []),
  ]);
  if (!actif()) return;

  const r = recette ?? { titre: '', sous_titre: '', temps_minutes: '', difficulte: '', etapes: '', notes: '', ingredients: [] };

  conteneur.innerHTML = `
    <form id="formulaire" novalidate>
      <datalist id="liste-ingredients">${ingredientsConnus.map((i) => `<option value="${esc(i.nom)}">`).join('')}</datalist>
      <datalist id="liste-unites">${UNITES.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>

      <div class="carte">
        <label class="champ" data-champ="titre"><span>Titre *</span>
          <input name="titre" value="${esc(r.titre)}" required maxlength="200" autocomplete="off"
                 placeholder="Poulet crémeux au paprika">
        </label>
        <label class="champ" data-champ="sous_titre"><span>Sous-titre</span>
          <input name="sous_titre" value="${esc(r.sous_titre)}" maxlength="255" autocomplete="off"
                 placeholder="avec riz basmati et haricots verts">
        </label>
        <div class="ligne-2">
          <label class="champ" data-champ="temps_minutes"><span>Temps (min)</span>
            <input name="temps_minutes" value="${esc(r.temps_minutes ?? '')}" inputmode="numeric" pattern="[0-9]*">
          </label>
          <label class="champ" data-champ="difficulte"><span>Difficulté</span>
            <select name="difficulte">
              <option value="">—</option>
              ${Object.entries(DIFFICULTES).map(([v, l]) => `<option value="${v}" ${r.difficulte === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>

      <h3 class="section-titre">Ingrédients</h3>
      <p class="doux" style="margin:-2px 0 12px;font-size:.88rem">
        Recopie les colonnes 2, 3 et 4 personnes de la fiche. Une colonne vide sera estimée à partir des autres.
      </p>
      <div id="ingredients"></div>
      <button type="button" class="bouton bouton--secondaire bouton--plein" id="ajouter-ing">+ Ajouter un ingrédient</button>

      <h3 class="section-titre">Préparation &amp; notes</h3>
      <div class="carte">
        <label class="champ"><span>Étapes (facultatif)</span>
          <textarea name="etapes" placeholder="1. Préchauffe le four…">${esc(r.etapes ?? '')}</textarea>
        </label>
        <label class="champ" style="margin-bottom:0"><span>Mes notes</span>
          <textarea name="notes" placeholder="Doubler l’ail, cuisson 5 min de plus…">${esc(r.notes ?? '')}</textarea>
        </label>
      </div>

      <div class="actions">
        <button type="submit" class="bouton" id="enregistrer">${edition ? 'Enregistrer' : 'Créer la recette'}</button>
      </div>
    </form>`;

  const form = conteneur.querySelector('#formulaire');
  const zoneIng = conteneur.querySelector('#ingredients');

  function ajouterLigne(ing = {}) {
    const ligne = document.createElement('div');
    ligne.className = 'ing-ligne';
    ligne.innerHTML = `
      <div class="ing-ligne__haut">
        <input data-k="nom" list="liste-ingredients" placeholder="Ingrédient" value="${esc(ing.nom ?? '')}"
               autocomplete="off" aria-label="Nom de l’ingrédient">
        <input data-k="unite" list="liste-unites" placeholder="Unité" value="${esc(ing.unite ?? '')}"
               autocomplete="off" aria-label="Unité">
        <button type="button" class="ing-ligne__suppr" aria-label="Retirer cet ingrédient">×</button>
      </div>
      <div class="ing-ligne__qtes">
        ${[2, 3, 4].map((p) => `<label class="mini"><span>${p} pers.</span>
          <input data-k="quantite_${p}" inputmode="decimal" value="${versChamp(ing['quantite_' + p])}"></label>`).join('')}
      </div>
      <label class="case"><input type="checkbox" data-k="placard" ${ing.placard ? 'checked' : ''}> À avoir chez vous (huile, sel…)</label>`;

    // Proposition automatique de l'unité habituelle de l'ingrédient
    const nom = ligne.querySelector('[data-k="nom"]');
    const unite = ligne.querySelector('[data-k="unite"]');
    nom.addEventListener('change', () => {
      const connu = ingredientsConnus.find((i) => i.nom.toLowerCase() === nom.value.trim().toLowerCase());
      if (connu?.unite_defaut && !unite.value) unite.value = connu.unite_defaut;
    });

    // Placeholders : estimation 3 et 4 pers. à partir de la colonne 2
    const q = (p) => ligne.querySelector(`[data-k="quantite_${p}"]`);
    const majEstimations = () => {
      const base = versNombre(q(2).value);
      q(3).placeholder = Number.isFinite(base) && base !== null ? '≈ ' + formatNombre(Math.round(base * 1.5 * 100) / 100) : '';
      q(4).placeholder = Number.isFinite(base) && base !== null ? '≈ ' + formatNombre(base * 2) : '';
    };
    q(2).addEventListener('input', majEstimations);
    majEstimations();

    ligne.querySelector('.ing-ligne__suppr').addEventListener('click', () => ligne.remove());
    zoneIng.append(ligne);
    return ligne;
  }

  r.ingredients.forEach((ing) => ajouterLigne(ing));
  if (!r.ingredients.length) { ajouterLigne(); ajouterLigne(); ajouterLigne(); }

  conteneur.querySelector('#ajouter-ing').addEventListener('click', () => {
    ajouterLigne().querySelector('[data-k="nom"]').focus();
  });

  function afficherErreurs(details = {}) {
    conteneur.querySelectorAll('.erreur').forEach((e) => e.remove());
    conteneur.querySelectorAll('.champ--erreur').forEach((e) => e.classList.remove('champ--erreur'));
    for (const [champ, message] of Object.entries(details)) {
      const bloc = conteneur.querySelector(`[data-champ="${champ}"]`);
      if (bloc) {
        bloc.classList.add('champ--erreur');
        bloc.insertAdjacentHTML('beforeend', `<div class="erreur">${esc(message)}</div>`);
      }
    }
    conteneur.querySelector('.champ--erreur input, .champ--erreur select')?.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(form);
    const erreurs = {};

    const ingredients = [];
    zoneIng.querySelectorAll('.ing-ligne').forEach((ligne) => {
      const val = (k) => ligne.querySelector(`[data-k="${k}"]`);
      const nom = val('nom').value.trim();
      if (!nom) return; // ligne vide ignorée
      const ing = { nom, unite: val('unite').value.trim() || null, placard: val('placard').checked };
      for (const p of [2, 3, 4]) {
        const n = versNombre(val('quantite_' + p).value);
        if (Number.isNaN(n)) erreurs.quantites = `Quantité invalide pour « ${nom} » (${p} pers.)`;
        ing['quantite_' + p] = Number.isNaN(n) ? null : n;
      }
      ingredients.push(ing);
    });

    const corps = {
      titre: d.get('titre').trim(),
      sous_titre: d.get('sous_titre').trim() || null,
      temps_minutes: d.get('temps_minutes').trim() || null,
      difficulte: d.get('difficulte') || null,
      etapes: d.get('etapes').trim() || null,
      notes: d.get('notes').trim() || null,
      ingredients,
    };
    if (!corps.titre) erreurs.titre = 'Le titre est obligatoire';
    if (erreurs.quantites) toast(erreurs.quantites, 'erreur');
    if (Object.keys(erreurs).length) { afficherErreurs(erreurs); return; }

    const bouton = conteneur.querySelector('#enregistrer');
    bouton.disabled = true;
    try {
      const enregistree = edition ? await put(`/recettes/${id}`, corps) : await post('/recettes', corps);
      toast(edition ? 'Recette enregistrée' : 'Recette créée');
      // Pas de redirection si l'utilisateur a déjà quitté le formulaire entre-temps
      if (actif()) location.hash = `#/recette/${enregistree.id}`;
    } catch (err) {
      bouton.disabled = false;
      if (err instanceof ApiError && err.status === 422) afficherErreurs(err.details ?? {});
      toast(err.message, 'erreur');
    }
  });
}
