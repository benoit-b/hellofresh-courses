<?php
declare(strict_types=1);

/** Réponse JSON puis arrêt. */
function json_response(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    exit;
}

/** Erreur JSON standardisée. */
function json_error(string $message, int $status = 400, array $details = []): never
{
    json_response(['error' => $message] + ($details ? ['details' => $details] : []), $status);
}

/** Corps JSON de la requête, décodé en tableau. */
function request_body(): array
{
    $raw = file_get_contents('php://input') ?: '';
    if ($raw === '') {
        return [];
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        json_error('Corps JSON invalide', 400);
    }
    return $data;
}

/** En-têtes CORS (utile seulement si la PWA est sur un autre domaine que l'API). */
function send_cors(array $config): void
{
    $allowed = $config['allowed_origin'] ?? '';
    $origin  = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($allowed !== '' && $origin === $allowed) {
        header('Access-Control-Allow-Origin: ' . $allowed);
        header('Vary: Origin');
        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, X-API-Key');
        header('Access-Control-Max-Age: 86400');
    }
}

/** Vérifie la clé API envoyée dans l'en-tête X-API-Key. */
function require_api_key(array $config): void
{
    $expected = (string) ($config['api_key'] ?? '');
    $given    = (string) ($_SERVER['HTTP_X_API_KEY'] ?? '');
    if ($expected === '' || $expected === 'CHANGE_MOI' || !hash_equals($expected, $given)) {
        json_error('Non autorisé', 401);
    }
}

/** Nombre décimal positif ou null (accepte "1,5"). */
function to_decimal(mixed $v): ?float
{
    if ($v === null || $v === '') {
        return null;
    }
    $v = str_replace(',', '.', (string) $v);
    if (!is_numeric($v) || (float) $v < 0) {
        return null;
    }
    return round((float) $v, 2);
}

/** Texte nettoyé ou null. */
function to_text(mixed $v, int $max): ?string
{
    if ($v === null) {
        return null;
    }
    $v = trim(preg_replace('/\s+/u', ' ', (string) $v));
    return $v === '' ? null : mb_substr($v, 0, $max);
}
