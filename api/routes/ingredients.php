<?php
declare(strict_types=1);

/** GET /ingredients?q=oig — autocomplétion + liste complète */
function ingredients_list(PDO $pdo): never
{
    $sql = 'SELECT i.id, i.nom, i.unite_defaut, i.rayon_id, r.nom AS rayon
            FROM ingredients i LEFT JOIN rayons r ON r.id = i.rayon_id';
    $params = [];
    if (($q = to_text($_GET['q'] ?? null, 100)) !== null) {
        $sql .= ' WHERE i.nom LIKE ?';
        $params[] = '%' . $q . '%';
    }
    if (!empty($_GET['sans_rayon'])) {
        $sql .= ($params ? ' AND' : ' WHERE') . ' i.rayon_id IS NULL';
    }
    $sql .= ' ORDER BY i.nom LIMIT 2000';
    $st = $pdo->prepare($sql);
    $st->execute($params);
    json_response($st->fetchAll());
}

/** PATCH /ingredients/{id} — {"rayon_id": 3, "nom": "...", "unite_defaut": "g"} */
function ingredients_update(PDO $pdo, int $id): never
{
    $in     = request_body();
    $fields = [];

    if (array_key_exists('rayon_id', $in)) {
        $fields['rayon_id'] = $in['rayon_id'] === null ? null : (int) $in['rayon_id'];
        if ($fields['rayon_id'] !== null) {
            $st = $pdo->prepare('SELECT 1 FROM rayons WHERE id = ?');
            $st->execute([$fields['rayon_id']]);
            if (!$st->fetchColumn()) {
                json_error('Rayon inconnu', 422);
            }
        }
    }
    if (array_key_exists('nom', $in)) {
        $nom = to_text($in['nom'], 120) ?? json_error('Nom vide', 422);
        $fields['nom'] = normalize_ingredient_name($nom);
    }
    if (array_key_exists('unite_defaut', $in)) {
        $fields['unite_defaut'] = to_text($in['unite_defaut'], 20);
    }
    if (!$fields) {
        json_error('Rien à modifier', 422);
    }

    $set = implode(', ', array_map(fn($c) => "$c = :$c", array_keys($fields)));
    try {
        $st = $pdo->prepare("UPDATE ingredients SET $set WHERE id = :id");
        $st->execute($fields + ['id' => $id]);
    } catch (PDOException $e) {
        if ($e->errorInfo[1] === 1062) {
            json_error('Un ingrédient porte déjà ce nom', 409);
        }
        throw $e;
    }

    $st = $pdo->prepare('SELECT i.id, i.nom, i.unite_defaut, i.rayon_id, r.nom AS rayon
                         FROM ingredients i LEFT JOIN rayons r ON r.id = i.rayon_id WHERE i.id = ?');
    $st->execute([$id]);
    json_response($st->fetch() ?: json_error('Ingrédient introuvable', 404));
}

/** GET /rayons */
function rayons_list(PDO $pdo): never
{
    json_response($pdo->query('SELECT id, nom, ordre FROM rayons ORDER BY ordre, nom')->fetchAll());
}
