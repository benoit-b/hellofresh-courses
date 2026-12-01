<?php
declare(strict_types=1);

function db(array $config): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $c   = $config['db'];
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', $c['host'], $c['name'], $c['charset'] ?? 'utf8mb4');
    $pdo = new PDO($dsn, $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_STRINGIFY_FETCHES  => false,
    ]);
    return $pdo;
}

/**
 * Normalise un nom d'ingrédient : espaces nettoyés, première lettre en majuscule.
 * « oignon jaune » et « Oignon  jaune » deviennent le même ingrédient.
 */
function normalize_ingredient_name(string $nom): string
{
    $nom = trim(preg_replace('/\s+/u', ' ', $nom));
    return mb_strtoupper(mb_substr($nom, 0, 1)) . mb_substr($nom, 1);
}

/** Retourne l'id de l'ingrédient, en le créant s'il n'existe pas. */
function ingredient_id(PDO $pdo, string $nom, ?string $unite): int
{
    $nom = normalize_ingredient_name($nom);
    $sel = $pdo->prepare('SELECT id FROM ingredients WHERE nom = ?');
    $sel->execute([$nom]);
    $id = $sel->fetchColumn();
    if ($id !== false) {
        return (int) $id;
    }
    $ins = $pdo->prepare('INSERT INTO ingredients (nom, unite_defaut) VALUES (?, ?)');
    $ins->execute([$nom, $unite]);
    return (int) $pdo->lastInsertId();
}
