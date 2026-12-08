<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/AuthService.php';
require_once __DIR__ . '/../src/ProductApi.php';

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$path = is_string($path) ? $path : '/';

if ($path === '/') {
    header('Content-Type: text/html; charset=utf-8');
    readfile(__DIR__ . '/index.html');
    exit;
}

$publicDirectory = realpath(__DIR__);
$requestedFile = realpath(
    __DIR__ . DIRECTORY_SEPARATOR
    . str_replace('/', DIRECTORY_SEPARATOR, ltrim(rawurldecode($path), '/'))
);
if (
    $publicDirectory !== false
    && $requestedFile !== false
    && str_starts_with($requestedFile, $publicDirectory . DIRECTORY_SEPARATOR)
) {
    return false;
}

if (
    $path === '/api/products'
    || in_array($path, [
        '/api/auth/session',
        '/api/auth/login',
        '/api/auth/register',
        '/api/auth/logout',
    ], true)
) {
    try {
        AuthService::startSession();
        $database = createDatabaseConnection();
        $auth = new AuthService($database);
        if ($auth->handle($path, $_SERVER['REQUEST_METHOD'] ?? 'GET')) {
            exit;
        }

        $api = new ProductApi($database, $auth);
        $api->handle();
    } catch (Throwable $exception) {
        error_log((string) $exception);
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(500);
        echo json_encode(['error' => 'Eroare interna a serverului.'], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

header('Content-Type: application/json; charset=utf-8');
http_response_code(404);
echo json_encode(['error' => 'Ruta solicitata nu a fost gasita.'], JSON_UNESCAPED_UNICODE);
