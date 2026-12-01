<?php
declare(strict_types=1);

const DIFFICULTES = ['facile', 'moyen', 'difficile'];

/** GET /recettes?q=poulet&favori=1 */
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

    $sql = 'SELECT r.id, r.titre, r.sous_titre, r.temps_minutes, r.difficulte, r.photo, r.favori,
                   (SELECT COUNT(*) FROM recette_ingredients ri WHERE ri.recette_id = r.id) AS nb_ingredients
            FROM recettes r'
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . ' ORDER BY r.favori DESC, r.titre ASC';

    $st = $pdo->prepare($sql);
    $st->execute($params);
    json_response($st->fetchAll());
}

/** Recette complète avec ses ingrédients. */
function recette_fetch(PDO $pdo, int $id): ?array
{
    $st = $pdo->prepare('SELECT * FROM recettes WHERE id = ?');
    $st->execute([$id]);
    $recette = $st->fetch();
    if (!$recette) {
        return null;
    }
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
    return $recette;
}

/** GET /recettes/{id} */
function recettes_show(PDO $pdo, int $id): never
{
    $recette = recette_fetch($pdo, $id) ?? json_error('Recette introuvable', 404);
    json_response($recette);
}

/** Valide le corps de la requête et renvoie [champs recette, ingrédients]. */
function recette_validate(array $in, bool $partial = false): array
{
    $errors = [];
    $fields = [];

    if (!$partial || array_key_exists('titre', $in)) {
        $fields['titre'] = to_text($in['titre'] ?? null, 200);
        if ($fields['titre'] === null) {
            $errors['titre'] = 'Le titre est obligatoire';
        }
    }
    foreach (['sous_titre' => 255, 'photo' => 255] as $k => $max) {
        if (array_key_exists($k, $in)) {
            $fields[$k] = to_text($in[$k], $max);
        }
    }
    foreach (['etapes', 'notes'] as $k) {
        if (array_key_exists($k, $in)) {
            $fields[$k] = ($in[$k] === null || trim((string) $in[$k]) === '') ? null : trim((string) $in[$k]);
        }
    }
    if (array_key_exists('temps_minutes', $in)) {
        $t = $in['temps_minutes'];
        $fields['temps_minutes'] = ($t === null || $t === '') ? null : (int) $t;
        if ($fields['temps_minutes'] !== null && ($fields['temps_minutes'] < 0 || $fields['temps_minutes'] > 1440)) {
            $errors['temps_minutes'] = 'Temps invalide';
        }
    }
    if (array_key_exists('difficulte', $in)) {
        $d = $in['difficulte'];
        $fields['difficulte'] = ($d === null || $d === '') ? null : (string) $d;
        if ($fields['difficulte'] !== null && !in_array($fields['difficulte'], DIFFICULTES, true)) {
            $errors['difficulte'] = 'Valeurs possibles : ' . implode(', ', DIFFICULTES);
        }
    }
    if (array_key_exists('favori', $in)) {
        $fields['favori'] = !empty($in['favori']) ? 1 : 0;
    }

    $ingredients = null;
    if (array_key_exists('ingredients', $in)) {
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
                    'unite'      => to_text($ing['unite'] ?? null, 20),
                    'placard'    => !empty($ing['placard']) ? 1 : 0,
                ];
            }
        }
    }

    if ($errors) {
        json_error('Données invalides', 422, $errors);
    }
    return [$fields, $ingredients];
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

/** POST /recettes */
function recettes_create(PDO $pdo): never
{
    [$fields, $ingredients] = recette_validate(request_body());

    $pdo->beginTransaction();
    try {
        $cols = array_keys($fields);
        $sql  = 'INSERT INTO recettes (' . implode(', ', $cols) . ') VALUES (:' . implode(', :', $cols) . ')';
        $pdo->prepare($sql)->execute($fields);
        $id = (int) $pdo->lastInsertId();
        recette_save_ingredients($pdo, $id, $ingredients ?? []);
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
    [$fields, $ingredients] = recette_validate(request_body(), $partial);

    $pdo->beginTransaction();
    try {
        if ($fields) {
            $set = implode(', ', array_map(fn($c) => "$c = :$c", array_keys($fields)));
            $pdo->prepare("UPDATE recettes SET $set WHERE id = :id")->execute($fields + ['id' => $id]);
        }
        if ($ingredients !== null) {
            recette_save_ingredients($pdo, $id, $ingredients);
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
