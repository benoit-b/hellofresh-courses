-- =========================================================
-- Migration 001 — structure calquée sur les fiches HelloFresh
-- À importer UNE SEULE FOIS via phpMyAdmin sur une base créée avec le schema.sql de l'étape 1.
-- (Une installation neuve utilise directement sql/schema.sql, déjà à jour.)
-- =========================================================

SET NAMES utf8mb4;

-- 1. Nouveaux champs de la fiche
ALTER TABLE recettes
  ADD COLUMN description       TEXT              NULL AFTER sous_titre,
  ADD COLUMN etiquettes        VARCHAR(255)      NULL AFTER description,
  ADD COLUMN temps_cuisine_min SMALLINT UNSIGNED NULL AFTER etiquettes,
  ADD COLUMN temps_cuisine_max SMALLINT UNSIGNED NULL AFTER temps_cuisine_min,
  ADD COLUMN temps_total_min   SMALLINT UNSIGNED NULL AFTER temps_cuisine_max,
  ADD COLUMN temps_total_max   SMALLINT UNSIGNED NULL AFTER temps_total_min,
  ADD COLUMN personnes_fiche   TINYINT UNSIGNED  NOT NULL DEFAULT 2 AFTER temps_total_max,
  ADD COLUMN ustensiles        VARCHAR(255)      NULL AFTER personnes_fiche,
  ADD COLUMN nutrition         JSON              NULL AFTER ustensiles,
  ADD COLUMN semaine           VARCHAR(30)       NULL AFTER nutrition;

-- 2. Reprise de l'ancien temps unique
UPDATE recettes SET temps_cuisine_min = temps_minutes WHERE temps_minutes IS NOT NULL;

-- 3. Étapes de préparation structurées
CREATE TABLE IF NOT EXISTS recette_etapes (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  recette_id    INT UNSIGNED NOT NULL,
  numero        TINYINT UNSIGNED NOT NULL,
  titre         VARCHAR(120) NULL,
  instructions  TEXT NOT NULL,
  CONSTRAINT fk_re_recette FOREIGN KEY (recette_id)
    REFERENCES recettes(id) ON DELETE CASCADE,
  UNIQUE KEY uq_etape (recette_id, numero)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reprise de l'ancien texte libre en une étape unique
INSERT INTO recette_etapes (recette_id, numero, titre, instructions)
SELECT id, 1, 'Préparation', etapes FROM recettes WHERE etapes IS NOT NULL AND etapes <> '';

-- 4. Anciennes colonnes remplacées
ALTER TABLE recettes
  DROP COLUMN temps_minutes,
  DROP COLUMN difficulte,
  DROP COLUMN etapes;

-- 5. Unités plus longues (« selon votre goût », « barquette »)
ALTER TABLE recette_ingredients MODIFY unite VARCHAR(30) NULL;
ALTER TABLE ingredients         MODIFY unite_defaut VARCHAR(30) NULL;
ALTER TABLE liste_items         MODIFY unite VARCHAR(30) NULL;
