# HelloFresh Courses — contexte pour Claude Code

Projet perso de Benoit : PWA pour recenser ses fiches recettes HelloFresh papier
et générer des listes de courses triées par rayon. Le projet avance par étapes
(voir la feuille de route dans README.md) ; ne pas anticiper les étapes suivantes
sans demande explicite.

## Stack
- `app/` : PWA en HTML/CSS/JS **vanilla** (pas de framework, pas de build, modules ES)
- `api/` : PHP 8.x sans framework ni Composer, PDO MySQL, hébergé sur **O2switch** (Apache + mod_rewrite)
- `sql/schema.sql` : MySQL/MariaDB utf8mb4 ; toute modification du schéma passe par
  un nouveau fichier `sql/migrations/NNN_description.sql`, jamais en éditant schema.sql seul

## Conventions
- Code, commentaires, noms de tables/colonnes et messages d'erreur **en français**
- API : JSON uniquement, en-tête `X-API-Key` obligatoire, erreurs `{"error": "...", "details": {...}}`
  avec codes 401 / 404 / 409 / 422 / 500
- Requêtes préparées PDO natives (`ATTR_EMULATE_PREPARES = false`) : **un paramètre nommé
  ne peut pas apparaître deux fois** dans une même requête
- Les DECIMAL sont convertis en float côté PHP avant envoi
- Les ingrédients sont dédoublonnés par nom normalisé (`normalize_ingredient_name`)
- `api/config.php` contient les secrets : jamais lu, affiché ni commité

## Modèle de données
- Les recettes reproduisent la structure des fiches HelloFresh (voir commentaires de sql/schema.sql)
- `recettes` 1─n `recette_ingredients` n─1 `ingredients` n─1 `rayons` ; `recettes` 1─n `recette_etapes`
- `personnes_fiche` = colonne imprimée sur la fiche ; seule `quantite_{personnes_fiche}` est saisie,
  les autres colonnes sont estimées par `quantitePour()`
- `placard = 1` : rubrique « À ajouter vous-même » (huile, sel, sucre…)
- `etiquettes` : texte séparé par virgules en base, tableau dans le JSON de l'API
- `nutrition` : JSON `{"portion": {...}, "cent_g": {...}}`, clés dans `NUTRITION_CLES`
- `recette_etapes.instructions` : une ligne = une puce de la fiche
- Migrations appliquées : 001
- `listes` / `liste_recettes` (avec nb de portions) / `liste_items` (cochables, ajouts libres)

## Front (app/)
- Routeur par hash dans `js/app.js` ; chaque vue est `async function vueX(conteneur, { id, actif })`
  et doit vérifier `actif()` après chaque `await` avant de toucher au DOM ou de rediriger
- Tout texte venant de l'API passe par `esc()` avant insertion en HTML
- `quantitePour()` (js/ui.js) estime une quantité manquante à partir des autres colonnes :
  la même règle devra être reprise côté PHP pour la liste de courses
- Clé API stockée dans localStorage (`hf_cle_api`) ; l'app est servie sur le même domaine que l'API

## Tester l'API
`api/tests.http` (extension VS Code « REST Client ») ou curl avec `-H "X-API-Key: ..."`.
