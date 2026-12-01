<?php
/**
 * Copie ce fichier en config.php (jamais versionné) et remplis tes accès O2switch.
 */
return [
    'db' => [
        'host'    => 'localhost',
        'name'    => 'cpaneluser_hellofresh',
        'user'    => 'cpaneluser_hfapp',
        'pass'    => 'CHANGE_MOI',
        'charset' => 'utf8mb4',
    ],

    // Clé partagée entre la PWA et l'API (génère-la avec : php -r "echo bin2hex(random_bytes(32));")
    'api_key' => 'CHANGE_MOI',

    // Origine autorisée pour le CORS (l'URL de la PWA)
    'allowed_origin' => 'https://courses.ton-domaine.fr',

    // Étape 4 : clé API pour l'extraction des fiches par photo (laisser vide pour l'instant)
    'anthropic_api_key' => '',
];
