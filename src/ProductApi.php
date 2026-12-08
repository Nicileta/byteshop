<?php
declare(strict_types=1);

final class ProductApi
{
    public function __construct(private PDO $database, private AuthService $auth)
    {
    }

    public function handle(): void
    {
        header('Content-Type: application/json; charset=utf-8');

        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        if ($method === 'GET') {
            $this->getProducts();
            return;
        }

        if ($method === 'POST') {
            $this->createProduct();
            return;
        }

        header('Allow: GET, POST');
        $this->respond(405, ['error' => 'Metoda HTTP nu este acceptata.']);
    }

    private function getProducts(): void
    {
        if (!array_key_exists('id', $_GET)) {
            $statement = $this->database->query(
                'SELECT id, name, price, stock FROM products ORDER BY id'
            );
            $this->respond(200, ['data' => $statement->fetchAll()]);
            return;
        }

        $id = filter_var($_GET['id'], FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        if ($id === false) {
            $this->respond(400, ['error' => 'Parametrul id trebuie sa fie un numar intreg pozitiv.']);
            return;
        }

        $statement = $this->database->prepare(
            'SELECT id, name, price, stock FROM products WHERE id = :id'
        );
        $statement->execute(['id' => $id]);
        $product = $statement->fetch();

        if ($product === false) {
            $this->respond(404, ['error' => 'Produsul solicitat nu a fost gasit.']);
            return;
        }

        $this->respond(200, ['data' => $product]);
    }

    private function createProduct(): void
    {
        $user = $this->auth->currentUser();
        if ($user === null) {
            $this->respond(401, ['error' => 'Autentificati-va pentru a adauga produse.']);
            return;
        }
        if ($user['role'] !== 'admin') {
            $this->respond(403, ['error' => 'Doar administratorii pot adauga produse.']);
            return;
        }
        if (!$this->auth->hasValidCsrfToken()) {
            $this->respond(403, ['error' => 'Token CSRF invalid sau lipsa. Reincarcati pagina si incercati din nou.']);
            return;
        }

        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
        if (stripos($contentType, 'application/json') === false) {
            $this->respond(400, ['error' => 'Corpul cererii trebuie trimis in format JSON.']);
            return;
        }

        $body = file_get_contents('php://input');
        $data = json_decode($body === false ? '' : $body, true);
        if (!is_array($data) || json_last_error() !== JSON_ERROR_NONE) {
            $this->respond(400, ['error' => 'Corpul cererii lipseste sau nu contine JSON valid.']);
            return;
        }

        $name = $data['name'] ?? null;
        $price = $data['price'] ?? null;
        $stock = $data['stock'] ?? null;

        if (!is_string($name) || trim($name) === '') {
            $this->respond(400, ['error' => 'Campul name este obligatoriu si trebuie sa fie text.']);
            return;
        }
        $name = trim($name);
        if (mb_strlen($name) > 120) {
            $this->respond(400, ['error' => 'Campul name nu poate depasi 120 de caractere.']);
            return;
        }

        if (!is_int($price) && !is_float($price) && !is_string($price)) {
            $this->respond(400, ['error' => 'Campul price este obligatoriu si trebuie sa fie numeric.']);
            return;
        }
        if (
            !is_numeric($price)
            || !is_finite((float) $price)
            || (float) $price < 0
            || (float) $price > 99999999.99
        ) {
            $this->respond(400, ['error' => 'Campul price trebuie sa fie intre 0 si 99999999.99.']);
            return;
        }

        if (!is_int($stock) || $stock < 0 || $stock > 4294967295) {
            $this->respond(400, ['error' => 'Campul stock trebuie sa fie un intreg intre 0 si 4294967295.']);
            return;
        }

        try {
            $statement = $this->database->prepare(
                'INSERT INTO products (name, price, stock) VALUES (:name, :price, :stock)'
            );
            $statement->execute([
                'name' => $name,
                'price' => number_format((float) $price, 2, '.', ''),
                'stock' => $stock,
            ]);
        } catch (PDOException $exception) {
            if ($exception->getCode() === '23000') {
                $this->respond(409, ['error' => 'Exista deja un produs cu acest nume.']);
                return;
            }

            throw $exception;
        }

        $id = (int) $this->database->lastInsertId();
        $this->respond(201, [
            'message' => 'Produsul a fost creat.',
            'data' => [
                'id' => $id,
                'name' => $name,
                'price' => number_format((float) $price, 2, '.', ''),
                'stock' => $stock,
            ],
        ], ['Location' => '/api/products?id=' . $id]);
    }

    private function respond(int $status, array $body, array $headers = []): void
    {
        http_response_code($status);
        foreach ($headers as $name => $value) {
            header($name . ': ' . $value);
        }

        echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
