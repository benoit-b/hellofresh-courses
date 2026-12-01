import { api, getCle, setCle } from '../api.js';
import { entete, toast } from '../ui.js';

export async function vueReglages(conteneur) {
  const premiereFois = !getCle();
  entete('Réglages');

  conteneur.innerHTML = `
    ${premiereFois ? `<div class="carte" style="background:var(--vert-clair)">
      <strong>Bienvenue !</strong>
      <p style="margin:6px 0 0">Colle la clé API de ton fichier <code>config.php</code> pour relier l’application à ta base de recettes.</p>
    </div>` : ''}
    <form class="carte" id="form-cle">
      <label class="champ"><span>Clé API</span>
        <input type="password" name="cle" value="" autocomplete="off" spellcheck="false"
               placeholder="${premiereFois ? '64 caractères' : '•••••••• (enregistrée)'}">
      </label>
      <p class="doux" style="margin:0 0 4px;font-size:.85rem">Elle est stockée uniquement sur ce téléphone.</p>
      <div class="actions">
        <button type="submit" class="bouton">Tester et enregistrer</button>
      </div>
      ${premiereFois ? '' : `<div class="actions">
        <button type="button" class="bouton bouton--danger" id="oublier">Oublier la clé sur cet appareil</button>
      </div>`}
    </form>`;

  const form = conteneur.querySelector('#form-cle');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cle = form.cle.value.trim();
    if (!cle) { toast('Colle d’abord ta clé', 'erreur'); return; }
    const bouton = form.querySelector('button[type="submit"]');
    bouton.disabled = true;
    try {
      await api('GET', '/rayons', undefined, cle); // test avant enregistrement
      setCle(cle);
      toast('Connexion réussie ✔');
      location.hash = '#/';
    } catch (err) {
      toast(err.status === 401 ? 'Clé refusée par le serveur' : err.message, 'erreur');
      bouton.disabled = false;
    }
  });

  conteneur.querySelector('#oublier')?.addEventListener('click', () => {
    if (!confirm('Supprimer la clé de cet appareil ?')) return;
    setCle('');
    location.hash = '#/reglages';
    vueReglages(conteneur);
  });
}
