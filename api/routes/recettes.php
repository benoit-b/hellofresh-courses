<?php
declare(strict_types=1);

/** Lignes du tableau « Valeurs nutritionnelles » de la fiche. */
const NUTRITION_CLES = ['energie_kj', 'energie_kcal', 'lipides', 'satures', 'glucides', 'sucres', 'fibres', 'proteines', 'sel'];
const NUTRITION_COLONNES = ['portion', 'cent_g'];
const MAX_ETAPES = 20;

/** Convertit une ligne SQL de recette en objet JSON propre. */
function recette_hydrater(array $r): array
{
    if (array_key_exists('etiquettes', $r)) {
        $r['etiquettes'] = $r['etiquettes'] ? explode(',', $r['etiquettes']) : [];
    }
    if (array_key_exists('nutrition', $r)) {
        $r['nutrition'] = $r['nutrition'] ? json_decode($r['nutrition'], true) : null;
    }
    return $r;
}

/** GET /recettes?q=poulet&favori=1&etiquette=Veggie */
function recettes_list(PDO $pdo): never
{
    $where  = [];
    $params = [];

    if (($q = to_text($_GET['q'] ?? null, 100)) !== null) {
        // Recherche dans le titre, le sous-titre et les ingrédients
        // (un paramètre nommé ne peut pas être réutilisé avec les requêtes préparées natives)
        $where[]  = '(r.titre LIKE :q1 OR r.sous_titre LIKE :q2 OR EXISTS (
                        SELECT 1 FROM recette_ingredients ri
                        JOIN ingredients i ON i.id = ri.ingredient_id
                        WHERE ri.recette_id = r.id AND i.nom LIKE :q3))';
        $params['q1'] = $params['q2'] = $params['q3'] = '%' . $q . '%';
    }
    if (!empty($_GET['favori'])) {
        $where[] = 'r.favori = 1';
    }
    if (($etiquette = to_text($_GET['etiquette'] ?? null, 30)) !== null) {
        $where[] = 'FIND_IN_SET(:etiquette, r.etiquettes) > 0';
        $params['etiquette'] = $etiquette;
    }

    $sql = 'SELECT r.id, r.titre, r.sous_titre, r.etiquettes,
                   r.temps_cuisine_min, r.temps_cuisine_max, r.temps_total_min, r.temps_total_max,
                   r.photo, r.favori,
                   (SELECT COUNT(*) FROM recette_ingredients ri WHERE ri.recette_id = r.id) AS nb_ingredients,
                   (SELECT COUNT(*) FROM recette_etapes re WHERE re.recette_id = r.id) AS nb_etapes
            FROM recettes r'
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . ' ORDER BY r.favori DESC, r.titre ASC';

    $st = $pdo->prepare($sql);
    $st->execute($params);
    json_response(array_map('recette_hydrater', $st->fetchAll()));
}

/** Recette complète avec ses ingrédients et ses étapes. */
function recette_fetch(PDO $pdo, int $id): ?array
{
    $st = $pdo->prepare('SELECT * FROM recettes WHERE id = ?');
    $st->execute([$id]);
    $recette = $st->fetch();
    if (!$recette) {
        return null;
    }
    $recette = recette_hydrater($recette);

    $st = $pdo->prepare(
        'SELECT ri.id, i.id AS ingredient_id, i.nom, ri.quantite_2, ri.quantite_3, ri.quantite_4,
                ri.unite, ri.placard, i.rayon_id, ra.nom AS rayon
         FROM recette_ingredients ri
         JOIN ingredients i ON i.id = ri.ingredient_id
         LEFT JOIN rayons ra ON ra.id = i.rayon_id
         WHERE ri.recette_id = ?
         ORDER BY ri.placard ASC, ri.ordre ASC'
    );
    $st->execute([$id]);
    // MySQL renvoie les DECIMAL en texte ("240.00") : on les convertit en nombres
    $recette['ingredients'] = array_map(function (array $ing): array {
        foreach (['quantite_2', 'quantite_3', 'quantite_4'] as $k) {
            $ing[$k] = $ing[$k] === null ? null : (float) $ing[$k];
        }
        return $ing;
    }, $st->fetchAll());

    $st = $pdo->prepare('SELECT numero, titre, instructions FROM recette_etapes WHERE recette_id = ? ORDER BY numero');
    $st->execute([$id]);
    $recette['etapes'] = $st->fetchAll();

    return $recette;
}

/** GET /recettes/{id} */
function recettes_show(PDO $pdo, int $id): never
{
    $recette = recette_fetch($pdo, $id) ?? json_error('Recette introuvable', 404);
    json_response($recette);
}

/** Entier de minutes (0–1440) ou null ; false si invalide. */
function to_minutes(mixed $v): int|null|false
{
    if ($v === null || $v === '') {
        return null;
    }
    if (!is_numeric($v) || (int) $v < 0 || (int) $v > 1440) {
        return false;
    }
    return (int) $v;
}

/** Valide le corps de la requête et renvoie [champs recette, ingrédients, étapes]. */
function recette_validate(array $in, bool $partial = false): array
{
    $errors = [];
    $fields = [];
    $has = fn(string $k) => array_key_exists($k, $in);

    if (!$partial || $has('titre')) {
        $fields['titre'] = to_text($in['titre'] ?? null, 200);
        if ($fields['titre'] === null) {
            $errors['titre'] = 'Le titre est obligatoire';
        }
    }
    foreach (['sous_titre' => 255, 'photo' => 255, 'ustensiles' => 255, 'semaine' => 30] as $k => $max) {
        if ($has($k)) {
            $fields[$k] = to_text($in[$k], $max);
        }
    }
    foreach (['description', 'notes'] as $k) {
        if ($has($k)) {
            $fields[$k] = ($in[$k] === null || trim((string) $in[$k]) === '') ? null : trim((string) $in[$k]);
        }
    }

    // Temps : « En cuisine » et « À table dans », chacun en fourchette min–max
    foreach (['temps_cuisine', 'temps_total'] as $t) {
        foreach (['min', 'max'] as $b) {
            $k = "{$t}_{$b}";
            if ($has($k)) {
                $fields[$k] = to_minutes($in[$k]);
                if ($fields[$k] === false) {
                    $errors[$t] = 'Durée invalide';
                }
            }
        }
        $min = $fields["{$t}_min"] ?? null;
        $max = $fields["{$t}_max"] ?? null;
        if (is_int($min) && is_int($max) && $max < $min) {
            $errors[$t] = 'Le maximum doit être supérieur au minimum';
        }
    }

    if ($has('personnes_fiche')) {
        $fields['personnes_fiche'] = (int) $in['personnes_fiche'];
        if (!in_array($fields['personnes_fiche'], [2, 3, 4], true)) {
            $errors['personnes_fiche'] = 'Valeurs possibles : 2, 3 ou 4';
        }
    }

    if ($has('favori')) {
        $fields['favori'] = !empty($in['favori']) ? 1 : 0;
    }

    // Étiquettes : tableau ["Famille", "Rapide"] ou texte "Famille, Rapide"
    if ($has('etiquettes')) {
        $brut = is_array($in['etiquettes']) ? $in['etiquettes'] : explode(',', (string) $in['etiquettes']);
        $etiquettes = [];
        foreach ($brut as $e) {
            $e = to_text(str_replace(',', ' ', (string) $e), 30);
            if ($e !== null && !in_array(mb_strtolower($e), array_map('mb_strtolower', $etiquettes), true)) {
                $etiquettes[] = $e;
            }
        }
        $fields['etiquettes'] = $etiquettes ? implode(',', array_slice($etiquettes, 0, 10)) : null;
    }

    // Valeurs nutritionnelles : {"portion": {"energie_kcal": 900, ...}, "cent_g": {...}}
    if ($has('nutrition')) {
        $nutrition = [];
        if (is_array($in['nutrition'])) {
            foreach (NUTRITION_COLONNES as $col) {
                foreach (NUTRITION_CLES as $cle) {
                    $v = to_decimal($in['nutrition'][$col][$cle] ?? null);
                    if ($v !== null) {
                        $nutrition[$col][$cle] = $v;
                    }
                }
            }
        }
        $fields['nutrition'] = $nutrition ? json_encode($nutrition, JSON_UNESCAPED_UNICODE) : null;
    }

    $ingredients = null;
    if ($has('ingredients')) {
        if (!is_array($in['ingredients'])) {
            $errors['ingredients'] = 'Doit être une liste';
        } else {
            $ingredients = [];
            foreach (array_values($in['ingredients']) as $i => $ing) {
                $nom = to_text($ing['nom'] ?? null, 120);
                if ($nom === null) {
                    $errors["ingredients.$i.nom"] = 'Nom manquant';
                    continue;
                }
                $ingredients[] = [
                    'nom'        => $nom,
                    'quantite_2' => to_decimal($ing['quantite_2'] ?? null),
                    'quantite_3' => to_decimal($ing['quantite_3'] ?? null),
                    'quantite_4' => to_decimal($ing['quantite_4'] ?? null),
                    'unite'      => to_text($ing['unite'] ?? null, 30),
                    'placard'    => !empty($ing['placard']) ? 1 : 0,
                ];
            }
        }
    }

    // Étapes : [{"titre": "Préparer", "instructions": "ligne 1\nligne 2"}, ...]
    $etapes = null;
    if ($has('etapes')) {
        if (!is_array($in['etapes'])) {
            $errors['etapes'] = 'Doit être une liste';
        } else {
            $etapes = [];
            foreach (array_values($in['etapes']) as $i => $et) {
                $titre = to_text($et['titre'] ?? null, 120);
                // Une ligne = une puce ; on retire les puces « • - * » recopiées
                $lignes = array_filter(array_map(
                    fn($l) => trim(preg_replace('/^\s*[•\-\*·]\s*/u', '', $l)),
                    preg_split('/\R/u', (string) ($et['instructions'] ?? ''))
                ), fn($l) => $l !== '');
                if (!$lignes && $titre === null) {
                    continue; // étape vide ignorée
                }
                if (!$lignes) {
                    $errors['etapes.' . $i . '.instructions'] = 'Consignes manquantes';
                    continue;
                }
                $etapes[] = ['titre' => $titre, 'instructions' => implode("\n", $lignes)];
            }
            if (count($etapes) > MAX_ETAPES) {
                $errors['etapes'] = 'Maximum ' . MAX_ETAPES . ' étapes';
            }
        }
    }

    if ($errors) {
        json_error('Données invalides', 422, $errors);
    }
    return [$fields, $ingredients, $etapes];
}

/** Remplace tous les ingrédients d'une recette. */
function recette_save_ingredients(PDO $pdo, int $recetteId, array $ingredients): void
{
    $pdo->prepare('DELETE FROM recette_ingredients WHERE recette_id = ?')->execute([$recetteId]);
    $ins = $pdo->prepare(
        'INSERT INTO recette_ingredients
           (recette_id, ingredient_id, quantite_2, quantite_3, quantite_4, unite, placard, ordre)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($ingredients as $ordre => $ing) {
        $ins->execute([
            $recetteId,
            ingredient_id($pdo, $ing['nom'], $ing['unite']),
            $ing['quantite_2'], $ing['quantite_3'], $ing['quantite_4'],
            $ing['unite'], $ing['placard'], $ordre,
        ]);
    }
}

/** Remplace toutes les étapes d'une recette (numérotées 1, 2, 3…). */
function recette_save_etapes(PDO $pdo, int $recetteId, array $etapes): void
{
    $pdo->prepare('DELETE FROM recette_etapes WHERE recette_id = ?')->execute([$recetteId]);
    $ins = $pdo->prepare('INSERT INTO recette_etapes (recette_id, numero, titre, instructions) VALUES (?, ?, ?, ?)');
    foreach ($etapes as $i => $et) {
        $ins->execute([$recetteId, $i + 1, $et['titre'], $et['instructions']]);
    }
}

/** POST /recettes */
function recettes_create(PDO $pdo): never
{
    [$fields, $ingredients, $etapes] = recette_validate(request_body());

    $pdo->beginTransaction();
    try {
        $cols = array_keys($fields);
        $sql  = 'INSERT INTO recettes (' . implode(', ', $cols) . ') VALUES (:' . implode(', :', $cols) . ')';
        $pdo->prepare($sql)->execute($fields);
        $id = (int) $pdo->lastInsertId();
        recette_save_ingredients($pdo, $id, $ingredients ?? []);
        recette_save_etapes($pdo, $id, $etapes ?? []);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    json_response(recette_fetch($pdo, $id), 201);
}

/** PUT /recettes/{id} (remplacement) ou PATCH (partiel, ex. {"favori": true}) */
function recettes_update(PDO $pdo, int $id, bool $partial): never
{
    recette_fetch($pdo, $id) ?? json_error('Recette introuvable', 404);
    [$fields, $ingredients, $etapes] = recette_validate(request_body(), $partial);

    $pdo->beginTransaction();
    try {
        if ($fields) {
            $set = implode(', ', array_map(fn($c) => "$c = :$c", array_keys($fields)));
            $pdo->prepare("UPDATE recettes SET $set WHERE id = :id")->execute($fields + ['id' => $id]);
        }
        if ($ingredients !== null) {
            recette_save_ingredients($pdo, $id, $ingredients);
        }
        if ($etapes !== null) {
            recette_save_etapes($pdo, $id, $etapes);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    json_response(recette_fetch($pdo, $id));
}

/** DELETE /recettes/{id} */
function recettes_delete(PDO $pdo, int $id): never
{
    $st = $pdo->prepare('DELETE FROM recettes WHERE id = ?');
    $st->execute([$id]);
    if ($st->rowCount() === 0) {
        json_error('Recette introuvable', 404);
    }
    json_response(['deleted' => $id]);
}

/** GET /etiquettes — étiquettes utilisées, avec leur nombre de recettes */
function etiquettes_list(PDO $pdo): never
{
    $compte = [];
    foreach ($pdo->query('SELECT etiquettes FROM recettes WHERE etiquettes IS NOT NULL')->fetchAll(PDO::FETCH_COLUMN) as $liste) {
        foreach (explode(',', $liste) as $e) {
            $compte[$e] = ($compte[$e] ?? 0) + 1;
        }
    }
    arsort($compte);
    json_response(array_map(fn($nom, $nb) => ['nom' => $nom, 'nb' => $nb], array_keys($compte), $compte));
}
