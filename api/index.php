<?php
/**
 * HelloFresh Courses — routeur de l'API REST
 *
 *   GET    /api/rayons
 *   GET    /api/recettes?q=&favori=1&etiquette=Veggie
 *   GET    /api/recettes/{id}
 *   POST   /api/recettes
 *   PUT    /api/recettes/{id}
 *   PATCH  /api/recettes/{id}
 *   DELETE /api/recettes/{id}
 *   GET    /api/etiquettes
 *   GET    /api/ingredients?q=&sans_rayon=1
 *   PATCH  /api/ingredients/{id}
 *
 * Toutes les routes exigent l'en-tête  X-API-Key: <clé de config.php>
 */
declare(strict_types=1);

require __DIR__ . '/lib/http.php';
require __DIR__ . '/lib/db.php';
require __DIR__ . '/routes/recettes.php';
require __DIR__ . '/routes/ingredients.php';

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    json_error('config.php manquant : copiez config.example.php', 500);
}
$config = require $configFile;

send_cors($config);
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}
require_api_key($config);

// Chemin relatif au dossier de l'API : "/api/recettes/12" → ["recettes", "12"]
$path   = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '/';
$base   = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
if ($base !== '' && str_starts_with($path, $base)) {
    $path = substr($path, strlen($base));
}
$parts    = array_values(array_filter(explode('/', $path), fn($p) => $p !== '' && $p !== 'index.php'));
$resource = $parts[0] ?? '';
$id       = isset($parts[1]) && ctype_digit($parts[1]) ? (int) $parts[1] : null;
if (isset($parts[1]) && $id === null || count($parts) > 2) {
    json_error('Route inconnue', 404);
}

try {
    $pdo = db($config);

    match (true) {
        $resource === 'rayons'      && $method === 'GET'    && $id === null => rayons_list($pdo),

        $resource === 'recettes'    && $method === 'GET'    && $id === null => recettes_list($pdo),
        $resource === 'recettes'    && $method === 'GET'                    => recettes_show($pdo, $id),
        $resource === 'recettes'    && $method === 'POST'   && $id === null => recettes_create($pdo),
        $resource === 'recettes'    && $method === 'PUT'    && $id !== null => recettes_update($pdo, $id, false),
        $resource === 'recettes'    && $method === 'PATCH'  && $id !== null => recettes_update($pdo, $id, true),
        $resource === 'recettes'    && $method === 'DELETE' && $id !== null => recettes_delete($pdo, $id),

        $resource === 'etiquettes'  && $method === 'GET'    && $id === null => etiquettes_list($pdo),

        $resource === 'ingredients' && $method === 'GET'    && $id === null => ingredients_list($pdo),
        $resource === 'ingredients' && $method === 'PATCH'  && $id !== null => ingredients_update($pdo, $id),

        default => json_error('Route inconnue', 404),
    };
} catch (Throwable $e) {
    error_log('[hellofresh-api] ' . $e->getMessage());
    json_error('Erreur serveur', 500);
}
