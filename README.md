# HelloFresh Courses

Application mobile (PWA) pour recenser mes fiches recettes HelloFresh papier
et générer automatiquement la liste de courses du supermarché.

## Architecture

```
hellofresh-courses/
├── app/        → PWA (HTML/CSS/JS vanilla), déployée à la RACINE du sous-domaine
│   ├── index.html
│   ├── css/style.css
│   └── js/  app.js (routeur), api.js, ui.js, vues/ (liste, fiche, formulaire, ingrédients, réglages)
├── api/        → API REST en PHP, hébergée sur O2switch
│   ├── index.php       routeur
│   ├── lib/            connexion PDO, helpers JSON / sécurité
│   ├── routes/         recettes, ingrédients, rayons
│   ├── tests.http      requêtes de test (extension REST Client)
│   └── config.php      (non versionné, copié depuis config.example.php)
└── sql/
    └── schema.sql  → structure de la base MySQL
```

```
Téléphone (PWA) ──HTTPS + clé API──▶ api/ (PHP 8) ──PDO──▶ MySQL (O2switch)
```

## Modèle de données

- **recettes** : une fiche papier, champ pour champ — recto (titre, sous-titre, étiquettes,
  « En cuisine » et « À table dans » en fourchettes, texte d'accroche) et verso (ustensiles,
  « Ingrédients pour N personnes », valeurs nutritionnelles, semaine), plus notes et favori
- **recette_etapes** : étapes numérotées (titre + consignes, une ligne = une puce)
- **ingredients** : dictionnaire unique (« Oignon » n'existe qu'une fois), rattaché à un rayon
- **recette_ingredients** : quantité dans la colonne de la fiche (`quantite_2/3/4`), les autres
  sont estimées ; drapeau `placard` pour la rubrique « À ajouter vous-même »
- **rayons** : ordonnés selon le parcours dans le magasin
- **listes / liste_recettes / liste_items** : la liste de courses générée,
  avec cases à cocher et ajouts libres

## Feuille de route

| Étape | Contenu | Statut |
|-------|---------|--------|
| 1 | Squelette du projet, schéma SQL, Git/GitHub | ✅ |
| 2 | API PHP : CRUD recettes & ingrédients, sécurité par clé | ✅ |
| 3 | PWA : liste des recettes, fiche détail, saisie manuelle | ✅ |
| 3 bis | Structure calquée sur les fiches HelloFresh + étapes cochables | ✅ |
| 4 | Saisie par photo de la fiche (extraction auto + correction) | ⏳ |
| 5 | Liste de courses : choix des recettes, agrégation, tri par rayon, cochage | ⏳ |
| 6 | PWA installable + mode hors-ligne au supermarché | ⏳ |
| 7 | Déploiement O2switch (sous-domaine, SSL, GitHub → serveur) | ⏳ |

## Installation locale

1. Créer une base MySQL vide et importer `sql/schema.sql` (toujours à jour)
   — une base existante se met à jour avec les fichiers de `sql/migrations/`, dans l'ordre
2. Copier `api/config.example.php` en `api/config.php` et le remplir

## API (étape 2)

Toutes les routes exigent l'en-tête `X-API-Key`.

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/rayons` | Rayons dans l'ordre du magasin |
| GET | `/api/recettes?q=&favori=1&etiquette=` | Liste / recherche (titre, sous-titre, ingrédient) |
| GET | `/api/recettes/{id}` | Fiche complète avec ingrédients |
| POST | `/api/recettes` | Création (avec tableaux `ingredients` et `etapes`) |
| GET | `/api/etiquettes` | Étiquettes utilisées et leur nombre de recettes |
| PUT | `/api/recettes/{id}` | Remplacement complet |
| PATCH | `/api/recettes/{id}` | Modification partielle (ex. `{"favori": true}`) |
| DELETE | `/api/recettes/{id}` | Suppression |
| GET | `/api/ingredients?q=&sans_rayon=1` | Autocomplétion, ingrédients à classer |
| PATCH | `/api/ingredients/{id}` | Renommer, changer de rayon ou d'unité |

## Déploiement (structure sur le serveur)

```
courses.ton-domaine.fr/          ← contenu de app/
├── index.html
├── css/
├── js/
└── api/                         ← dossier api/ (avec config.php propre au serveur)
```
