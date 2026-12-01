import { get, post, put, ApiError } from '../api.js';
import {
  esc, entete, chargement, toast, formatTemps, lireTemps, lireNombre, ETIQUETTES_SUGGEREES, NUTRITION,
} from '../ui.js';

// Unités telles qu'écrites sur les fiches HelloFresh
const UNITES = ['g', 'ml', 'pièce', 'barquette', 'sachet', 'gousse', 'botte', 'cs', 'cc', 'pincée', 'selon votre goût'];

/** Nombre stocké → valeur affichée dans un champ (virgule décimale). */
const versChamp = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

export async function vueFormulaire(conteneur, { id, actif }) {
  const edition = id !== null;
  entete(edition ? 'Modifier la recette' : 'Nouvelle recette', edition ? `#/recette/${id}` : '#/');
  chargement(conteneur);

  const [recette, ingredientsConnus, etiquettesConnues] = await Promise.all([
    edition ? get(`/recettes/${id}`) : Promise.resolve(null),
    get('/ingredients').catch(() => []),
    get('/etiquettes').catch(() => []),
  ]);
  if (!actif()) return;

  const r = recette ?? {
    titre: '', sous_titre: '', description: '', etiquettes: [], personnes_fiche: 2,
    temps_cuisine_min: null, temps_cuisine_max: null, temps_total_min: null, temps_total_max: null,
    ustensiles: '', nutrition: null, semaine: '', notes: '', ingredients: [], etapes: [],
  };

  // Étiquettes proposées : suggestions + déjà utilisées + celles de la recette
  const etiquettesChoisies = new Set(r.etiquettes);
  const toutesEtiquettes = [...new Set([...ETIQUETTES_SUGGEREES, ...etiquettesConnues.map((e) => e.nom), ...r.etiquettes])];

  conteneur.innerHTML = `
    <form id="formulaire" novalidate>
      <datalist id="liste-ingredients">${ingredientsConnus.map((i) => `<option value="${esc(i.nom)}">`).join('')}</datalist>
      <datalist id="liste-unites">${UNITES.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>

      <h3 class="section-titre" style="margin-top:0">Recto de la fiche</h3>
      <div class="carte">
        <label class="champ" data-champ="titre"><span>Titre *</span>
          <input name="titre" value="${esc(r.titre)}" required maxlength="200" autocomplete="off"
                 placeholder="Rigatoni au pesto vert & burrata crémeuse">
        </label>
        <label class="champ"><span>Sous-titre</span>
          <input name="sous_titre" value="${esc(r.sous_titre)}" maxlength="255" autocomplete="off"
                 placeholder="avec des tomates cerises confites">
        </label>
        <div class="champ"><span>Étiquettes</span>
          <div class="etiquettes-choix" id="etiquettes"></div>
          <div class="ajout-etiquette">
            <input id="nouvelle-etiquette" placeholder="Autre étiquette" maxlength="30" autocomplete="off" enterkeyhint="done">
            <button type="button" class="bouton bouton--secondaire" id="ajouter-etiquette">Ajouter</button>
          </div>
        </div>
        <div class="ligne-2">
          <label class="champ" data-champ="temps_cuisine"><span>En cuisine (min)</span>
            <input name="temps_cuisine" value="${esc(formatTemps(r.temps_cuisine_min, r.temps_cuisine_max).replace(' min', ''))}"
                   inputmode="numeric" placeholder="15-20" autocomplete="off">
          </label>
          <label class="champ" data-champ="temps_total"><span>À table dans (min)</span>
            <input name="temps_total" value="${esc(formatTemps(r.temps_total_min, r.temps_total_max).replace(' min', ''))}"
                   inputmode="numeric" placeholder="25-35" autocomplete="off">
          </label>
        </div>
        <label class="champ" style="margin-bottom:0"><span>Texte d’accroche</span>
          <textarea name="description" rows="3" placeholder="Si l’on vous dit burrata, pesto et pâtes…">${esc(r.description ?? '')}</textarea>
        </label>
      </div>

      <h3 class="section-titre">Mes ustensiles</h3>
      <div class="carte">
        <input class="champ-seul" name="ustensiles" value="${esc(r.ustensiles ?? '')}" maxlength="255"
               placeholder="Passoire, poêle avec couvercle, casserole" aria-label="Ustensiles">
      </div>

      <h3 class="section-titre ingredients-pour">
        Ingrédients pour
        <select name="personnes_fiche" aria-label="Nombre de personnes indiqué sur la fiche">
          ${[2, 3, 4].map((n) => `<option value="${n}" ${n === r.personnes_fiche ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
        personnes
      </h3>
      <p class="aide">Recopie la colonne de ta fiche. Coche « À ajouter vous-même » pour l’huile, le sel, le sucre…</p>
      <div id="ingredients"></div>
      <button type="button" class="bouton bouton--secondaire bouton--plein" id="ajouter-ing">+ Ajouter un ingrédient</button>

      <h3 class="section-titre">Étapes de préparation</h3>
      <p class="aide">Un bloc par étape numérotée de la fiche. Dans les consignes, une ligne = une puce.</p>
      <ol class="etapes-form" id="etapes"></ol>
      <button type="button" class="bouton bouton--secondaire bouton--plein" id="ajouter-etape">+ Ajouter une étape</button>

      <details class="carte nutrition-form" ${r.nutrition ? 'open' : ''}>
        <summary>Valeurs nutritionnelles <span class="doux">(facultatif)</span></summary>
        <table>
          <thead><tr><th></th><th>Par portion</th><th>Pour 100 g</th></tr></thead>
          <tbody>${NUTRITION.map((l) => `<tr${l.retrait ? ' class="retrait"' : ''}>
            <th scope="row">${l.libelle}</th>
            ${['portion', 'cent_g'].map((col) => `<td><input data-nut="${col}.${l.cle}" inputmode="decimal"
               value="${versChamp(r.nutrition?.[col]?.[l.cle])}" aria-label="${l.libelle} ${col === 'portion' ? 'par portion' : 'pour 100 g'}"></td>`).join('')}
          </tr>`).join('')}</tbody>
        </table>
      </details>

      <h3 class="section-titre">Référence &amp; notes</h3>
      <div class="carte">
        <label class="champ"><span>Semaine de la fiche</span>
          <input name="semaine" value="${esc(r.semaine ?? '')}" maxlength="30" placeholder="Semaine 24 | 2024" autocomplete="off">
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
  const zoneEtapes = conteneur.querySelector('#etapes');
  const zoneEtiquettes = conteneur.querySelector('#etiquettes');
  const personnesFiche = () => Number(form.personnes_fiche.value);

  // ---------- Étiquettes ----------
  function rendreEtiquettes() {
    zoneEtiquettes.innerHTML = toutesEtiquettes.map((e) => `<button type="button" class="puce"
      data-etiquette="${esc(e)}" aria-pressed="${etiquettesChoisies.has(e)}">${esc(e)}</button>`).join('');
    zoneEtiquettes.querySelectorAll('[data-etiquette]').forEach((b) => b.addEventListener('click', () => {
      const e = b.dataset.etiquette;
      if (etiquettesChoisies.has(e)) etiquettesChoisies.delete(e); else etiquettesChoisies.add(e);
      b.setAttribute('aria-pressed', String(etiquettesChoisies.has(e)));
    }));
  }
  function ajouterEtiquette() {
    const champ = conteneur.querySelector('#nouvelle-etiquette');
    const e = champ.value.trim().replace(/,/g, ' ');
    if (!e) return;
    const existante = toutesEtiquettes.find((x) => x.toLowerCase() === e.toLowerCase());
    if (!existante) toutesEtiquettes.push(e);
    etiquettesChoisies.add(existante ?? e);
    champ.value = '';
    rendreEtiquettes();
  }
  conteneur.querySelector('#ajouter-etiquette').addEventListener('click', ajouterEtiquette);
  conteneur.querySelector('#nouvelle-etiquette').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); ajouterEtiquette(); }
  });
  rendreEtiquettes();

  // ---------- Ingrédients ----------
  function ajouterLigne(ing = {}) {
    const ligne = document.createElement('div');
    ligne.className = 'ing-ligne';
    ligne.innerHTML = `
      <div class="ing-ligne__haut">
        <input data-k="nom" list="liste-ingredients" placeholder="Ingrédient" value="${esc(ing.nom ?? '')}"
               autocomplete="off" aria-label="Nom de l’ingrédient">
        <button type="button" class="ing-ligne__suppr" aria-label="Retirer cet ingrédient">×</button>
      </div>
      <div class="ing-ligne__qte">
        <input data-k="quantite" inputmode="decimal" placeholder="Qté" aria-label="Quantité"
               value="${versChamp(ing['quantite_' + r.personnes_fiche])}">
        <input data-k="unite" list="liste-unites" placeholder="Unité" value="${esc(ing.unite ?? '')}"
               autocomplete="off" aria-label="Unité">
      </div>
      <label class="case"><input type="checkbox" data-k="placard" ${ing.placard ? 'checked' : ''}> À ajouter vous-même</label>`;

    // Proposition automatique de l'unité habituelle de l'ingrédient
    const nom = ligne.querySelector('[data-k="nom"]');
    const unite = ligne.querySelector('[data-k="unite"]');
    nom.addEventListener('change', () => {
      const connu = ingredientsConnus.find((i) => i.nom.toLowerCase() === nom.value.trim().toLowerCase());
      if (connu?.unite_defaut && !unite.value) unite.value = connu.unite_defaut;
    });

    ligne.querySelector('.ing-ligne__suppr').addEventListener('click', () => ligne.remove());
    zoneIng.append(ligne);
    return ligne;
  }

  r.ingredients.forEach((ing) => ajouterLigne(ing));
  if (!r.ingredients.length) for (let i = 0; i < 5; i++) ajouterLigne();
  conteneur.querySelector('#ajouter-ing').addEventListener('click', () => {
    ajouterLigne().querySelector('[data-k="nom"]').focus();
  });

  // ---------- Étapes ----------
  function renumeroter() {
    zoneEtapes.querySelectorAll('.etape-bloc').forEach((bloc, i) => {
      bloc.querySelector('.etape__numero').textContent = i + 1;
      bloc.querySelector('[data-k="titre"]').placeholder = `Titre de l’étape ${i + 1}`;
    });
  }
  function ajouterEtape(etape = {}) {
    const bloc = document.createElement('li');
    bloc.className = 'carte etape-bloc';
    bloc.innerHTML = `
      <div class="etape__entete">
        <span class="etape__numero" aria-hidden="true"></span>
        <input data-k="titre" value="${esc(etape.titre ?? '')}" maxlength="120" autocomplete="off" aria-label="Titre de l’étape">
        <button type="button" class="ing-ligne__suppr" aria-label="Supprimer cette étape">×</button>
      </div>
      <textarea data-k="instructions" rows="4" aria-label="Consignes"
        placeholder="Portez une casserole d’eau salée à ébullition.&#10;Ciselez l’ail.">${esc(etape.instructions ?? '')}</textarea>`;
    bloc.querySelector('.ing-ligne__suppr').addEventListener('click', () => {
      const vide = !bloc.querySelector('[data-k="titre"]').value.trim() && !bloc.querySelector('[data-k="instructions"]').value.trim();
      if (vide || confirm('Supprimer cette étape ?')) { bloc.remove(); renumeroter(); }
    });
    zoneEtapes.append(bloc);
    renumeroter();
    return bloc;
  }

  r.etapes.forEach((e) => ajouterEtape(e));
  if (!r.etapes.length) for (let i = 0; i < 4; i++) ajouterEtape();
  conteneur.querySelector('#ajouter-etape').addEventListener('click', () => {
    ajouterEtape().querySelector('[data-k="titre"]').focus();
  });

  // ---------- Erreurs ----------
  function afficherErreurs(details = {}) {
    conteneur.querySelectorAll('.erreur').forEach((e) => e.remove());
    conteneur.querySelectorAll('.champ--erreur').forEach((e) => e.classList.remove('champ--erreur'));
    for (const [champ, message] of Object.entries(details)) {
      const bloc = conteneur.querySelector(`[data-champ="${champ}"]`);
      if (bloc) {
        bloc.classList.add('champ--erreur');
        bloc.insertAdjacentHTML('beforeend', `<div class="erreur">${esc(message)}</div>`);
      } else {
        toast(message, 'erreur');
      }
    }
    const premier = conteneur.querySelector('.champ--erreur');
    premier?.scrollIntoView({ block: 'center' });
    premier?.querySelector('input, textarea')?.focus({ preventScroll: true });
  }

  // ---------- Enregistrement ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(form);
    const erreurs = {};
    const pf = personnesFiche();

    const ingredients = [];
    zoneIng.querySelectorAll('.ing-ligne').forEach((ligne) => {
      const val = (k) => ligne.querySelector(`[data-k="${k}"]`);
      const nom = val('nom').value.trim();
      if (!nom) return; // ligne vide ignorée
      const q = lireNombre(val('quantite').value);
      if (Number.isNaN(q)) erreurs[`ing-${nom}`] = `Quantité invalide pour « ${nom} »`;
      ingredients.push({
        nom,
        quantite_2: null, quantite_3: null, quantite_4: null,
        ['quantite_' + pf]: Number.isNaN(q) ? null : q,
        unite: val('unite').value.trim() || null,
        placard: val('placard').checked,
      });
    });

    // Étapes non vides, en gardant le lien avec leur bloc pour afficher les erreurs
    zoneEtapes.querySelectorAll('.etape-bloc').forEach((b) => b.removeAttribute('data-champ'));
    const etapes = [];
    zoneEtapes.querySelectorAll('.etape-bloc').forEach((bloc) => {
      const titre = bloc.querySelector('[data-k="titre"]').value.trim();
      const instructions = bloc.querySelector('[data-k="instructions"]').value.trim();
      if (!titre && !instructions) return;
      bloc.dataset.champ = `etapes.${etapes.length}.instructions`;
      if (!instructions) erreurs[bloc.dataset.champ] = 'Ajoute les consignes de cette étape';
      etapes.push({ titre: titre || null, instructions });
    });

    const tempsCuisine = lireTemps(d.get('temps_cuisine'));
    const tempsTotal = lireTemps(d.get('temps_total'));
    if (!tempsCuisine) erreurs.temps_cuisine = 'Exemple : 15-20';
    if (!tempsTotal) erreurs.temps_total = 'Exemple : 25-35';

    const nutrition = { portion: {}, cent_g: {} };
    conteneur.querySelectorAll('[data-nut]').forEach((input) => {
      const [col, cle] = input.dataset.nut.split('.');
      const n = lireNombre(input.value);
      if (Number.isNaN(n)) erreurs.nutrition = 'Valeur nutritionnelle invalide';
      else if (n !== null) nutrition[col][cle] = n;
    });

    const corps = {
      titre: d.get('titre').trim(),
      sous_titre: d.get('sous_titre').trim() || null,
      description: d.get('description').trim() || null,
      etiquettes: [...etiquettesChoisies],
      temps_cuisine_min: tempsCuisine?.[0] ?? null,
      temps_cuisine_max: tempsCuisine?.[1] ?? null,
      temps_total_min: tempsTotal?.[0] ?? null,
      temps_total_max: tempsTotal?.[1] ?? null,
      personnes_fiche: pf,
      ustensiles: d.get('ustensiles').trim() || null,
      nutrition,
      semaine: d.get('semaine').trim() || null,
      notes: d.get('notes').trim() || null,
      ingredients,
      etapes,
    };
    if (!corps.titre) erreurs.titre = 'Le titre est obligatoire';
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
      else toast(err.message, 'erreur');
    }
  });
}
