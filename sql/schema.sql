-- =========================================================
-- HelloFresh Courses — schéma MySQL / MariaDB (O2switch)
-- Étape 1 : à importer via phpMyAdmin dans une base vide
-- =========================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------
-- Rayons du supermarché (l'ordre = ton parcours en magasin)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS rayons (
  id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nom     VARCHAR(80)  NOT NULL UNIQUE,
  ordre   SMALLINT UNSIGNED NOT NULL DEFAULT 100
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Ingrédients (dictionnaire unique, réutilisé entre recettes)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingredients (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nom           VARCHAR(120) NOT NULL UNIQUE,
  rayon_id      INT UNSIGNED NULL,
  unite_defaut  VARCHAR(30)  NULL,          -- g, ml, pièce, c. à s....
  CONSTRAINT fk_ingredient_rayon FOREIGN KEY (rayon_id)
    REFERENCES rayons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Recettes (une ligne = une fiche papier HelloFresh)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS recettes (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  -- Recto de la fiche
  titre              VARCHAR(200) NOT NULL,
  sous_titre         VARCHAR(255) NULL,          -- « avec des tomates cerises confites »
  description        TEXT NULL,                  -- texte d'accroche
  etiquettes         VARCHAR(255) NULL,          -- « Famille,Rapide,Veggie »
  temps_cuisine_min  SMALLINT UNSIGNED NULL,     -- « En cuisine : 15-20 min »
  temps_cuisine_max  SMALLINT UNSIGNED NULL,
  temps_total_min    SMALLINT UNSIGNED NULL,     -- « À table dans : 25-35 min »
  temps_total_max    SMALLINT UNSIGNED NULL,
  -- Verso de la fiche
  personnes_fiche    TINYINT UNSIGNED NOT NULL DEFAULT 2,  -- « Ingrédients pour 2 personnes »
  ustensiles         VARCHAR(255) NULL,          -- « Passoire, poêle avec couvercle, casserole »
  nutrition          JSON NULL,                  -- {"portion": {...}, "cent_g": {...}}
  semaine            VARCHAR(30) NULL,           -- « Semaine 24 | 2024 »
  -- Perso
  photo              VARCHAR(255) NULL,
  notes              TEXT NULL,
  favori             TINYINT(1) NOT NULL DEFAULT 0,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FULLTEXT KEY ft_recette (titre, sous_titre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Étapes de préparation (1 à N, chacune avec titre et consignes)
-- instructions : une ligne = une puce de la fiche
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS recette_etapes (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  recette_id    INT UNSIGNED NOT NULL,
  numero        TINYINT UNSIGNED NOT NULL,
  titre         VARCHAR(120) NULL,              -- « Cuire les pâtes »
  instructions  TEXT NOT NULL,
  CONSTRAINT fk_re_recette FOREIGN KEY (recette_id)
    REFERENCES recettes(id) ON DELETE CASCADE,
  UNIQUE KEY uq_etape (recette_id, numero)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Ingrédients d'une recette
-- Les fiches HelloFresh donnent les quantités pour 2, 3 et 4 pers.
-- "placard" = rubrique "À ajouter vous-même" (huile, sel, poivre...)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS recette_ingredients (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  recette_id     INT UNSIGNED NOT NULL,
  ingredient_id  INT UNSIGNED NOT NULL,
  quantite_2     DECIMAL(8,2) NULL,
  quantite_3     DECIMAL(8,2) NULL,
  quantite_4     DECIMAL(8,2) NULL,
  unite          VARCHAR(30)  NULL,
  placard        TINYINT(1)   NOT NULL DEFAULT 0,
  ordre          SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT fk_ri_recette FOREIGN KEY (recette_id)
    REFERENCES recettes(id) ON DELETE CASCADE,
  CONSTRAINT fk_ri_ingredient FOREIGN KEY (ingredient_id)
    REFERENCES ingredients(id) ON DELETE RESTRICT,
  KEY idx_ri_recette (recette_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Listes de courses
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS listes (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nom         VARCHAR(120) NOT NULL,
  statut      ENUM('en_cours','terminee') NOT NULL DEFAULT 'en_cours',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Recettes choisies pour une liste, avec le nombre de personnes
CREATE TABLE IF NOT EXISTS liste_recettes (
  liste_id    INT UNSIGNED NOT NULL,
  recette_id  INT UNSIGNED NOT NULL,
  portions    TINYINT UNSIGNED NOT NULL DEFAULT 2,   -- 2, 3 ou 4
  PRIMARY KEY (liste_id, recette_id),
  CONSTRAINT fk_lr_liste FOREIGN KEY (liste_id)
    REFERENCES listes(id) ON DELETE CASCADE,
  CONSTRAINT fk_lr_recette FOREIGN KEY (recette_id)
    REFERENCES recettes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lignes de la liste (générées par agrégation + ajouts manuels)
CREATE TABLE IF NOT EXISTS liste_items (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  liste_id       INT UNSIGNED NOT NULL,
  ingredient_id  INT UNSIGNED NULL,          -- NULL si ajout libre ("papier toilette")
  libelle        VARCHAR(150) NOT NULL,
  quantite       DECIMAL(8,2) NULL,
  unite          VARCHAR(30)  NULL,
  rayon_id       INT UNSIGNED NULL,
  coche          TINYINT(1)   NOT NULL DEFAULT 0,
  ajout_manuel   TINYINT(1)   NOT NULL DEFAULT 0,
  CONSTRAINT fk_li_liste FOREIGN KEY (liste_id)
    REFERENCES listes(id) ON DELETE CASCADE,
  CONSTRAINT fk_li_ingredient FOREIGN KEY (ingredient_id)
    REFERENCES ingredients(id) ON DELETE SET NULL,
  CONSTRAINT fk_li_rayon FOREIGN KEY (rayon_id)
    REFERENCES rayons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------
-- Données de départ : rayons (modifie l'ordre selon ton magasin)
-- ---------------------------------------------------------
INSERT IGNORE INTO rayons (nom, ordre) VALUES
  ('Fruits & légumes',       10),
  ('Boulangerie',            20),
  ('Boucherie & volaille',   30),
  ('Poissonnerie',           40),
  ('Crèmerie & fromages',    50),
  ('Traiteur & frais',       60),
  ('Épicerie salée',         70),
  ('Pâtes, riz & féculents', 80),
  ('Conserves',              90),
  ('Épices & condiments',   100),
  ('Épicerie sucrée',       110),
  ('Surgelés',              120),
  ('Autre',                 999);
