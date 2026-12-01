import { get, patch } from '../api.js';
import { esc, entete, chargement, toast } from '../ui.js';

let seulementAClasser = true;

export async function vueIngredients(conteneur, { actif }) {
  entete('Rayons des ingrédients');
  chargement(conteneur);

  const [ingredients, rayons] = await Promise.all([get('/ingredients'), get('/rayons')]);
  if (!actif()) return;

  function rendre() {
    const aClasser = ingredients.filter((i) => !i.rayon_id).length;
    const visibles = seulementAClasser ? ingredients.filter((i) => !i.rayon_id) : ingredients;

    conteneur.innerHTML = `
      <p class="doux" style="margin-top:0">Range chaque ingrédient dans son rayon : la liste de courses suivra l’ordre de ton parcours en magasin.</p>
      <div class="filtres">
        <button class="puce" id="filtre" aria-pressed="${seulementAClasser}">À classer (${aClasser})</button>
        <span class="compteur">${ingredients.length} ingrédient${ingredients.length > 1 ? 's' : ''}</span>
      </div>
      ${visibles.length ? `<div class="carte">${visibles.map((i) => `
        <div class="ing-rayon">
          <span>${esc(i.nom)}</span>
          <select data-id="${i.id}" class="${i.rayon_id ? '' : 'a-classer'}" aria-label="Rayon de ${esc(i.nom)}">
            <option value="">— À classer —</option>
            ${rayons.map((r) => `<option value="${r.id}" ${r.id === i.rayon_id ? 'selected' : ''}>${esc(r.nom)}</option>`).join('')}
          </select>
        </div>`).join('')}</div>`
      : `<div class="vide"><p>${ingredients.length ? 'Tous les ingrédients sont classés 👍' : 'Aucun ingrédient pour l’instant.'}</p></div>`}`;

    conteneur.querySelector('#filtre').addEventListener('click', () => {
      seulementAClasser = !seulementAClasser;
      rendre();
    });

    conteneur.querySelectorAll('select[data-id]').forEach((select) => select.addEventListener('change', async () => {
      const ing = ingredients.find((i) => i.id === Number(select.dataset.id));
      const rayonId = select.value ? Number(select.value) : null;
      select.disabled = true;
      try {
        const maj = await patch(`/ingredients/${ing.id}`, { rayon_id: rayonId });
        Object.assign(ing, maj);
        toast(`${ing.nom} → ${maj.rayon ?? 'à classer'}`);
        // En mode « à classer », la ligne disparaît une fois classée
        if (seulementAClasser) rendre();
        else { select.disabled = false; select.classList.toggle('a-classer', !rayonId); }
      } catch (err) {
        toast(err.message, 'erreur');
        select.disabled = false;
      }
    }));
  }

  rendre();
}
