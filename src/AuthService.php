<?php
declare(strict_types=1);

final class AuthService
{
    public function __construct(private PDO $database)
    {
    }

    public static function startSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        $isSecure = isset($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off';
        session_name('lab5_session');
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'secure' => $isSecure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);

        if (!session_start()) {
            throw new RuntimeException('Nu s-a putut porni sesiunea.');
        }

        if (!isset($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
    }

    public function handle(string $path, string $method): bool
    {
        $routes = [
            '/api/auth/session' => 'GET',
            '/api/auth/login' => 'POST',
            '/api/auth/register' => 'POST',
            '/api/auth/logout' => 'POST',
        ];

        if (!array_key_exists($path, $routes)) {
            return false;
        }

        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');

        if ($method !== $routes[$path]) {
            header('Allow: ' . $routes[$path]);
            $this->respond(405, ['error' => 'Metoda HTTP nu este acceptata.']);
            return true;
        }

        if ($path === '/api/auth/session') {
            $this->respond(200, [
                'data' => [
                    'user' => $this->currentUser(),
                    'csrfToken' => $_SESSION['csrf_token'],
                ],
            ]);
            return true;
        }

        if (!$this->hasValidCsrfToken()) {
            $this->respond(403, ['error' => 'Token CSRF invalid sau lipsa. Reincarcati pagina si incercati din nou.']);
            return true;
        }

        if ($path === '/api/auth/login') {
            $this->login();
        } elseif ($path === '/api/auth/register') {
            $this->register();
        } else {
            $this->logout();
        }

        return true;
    }

    public function currentUser(): ?array
    {
        $userId = $_SESSION['user_id'] ?? null;
        if (!is_int($userId) || $userId < 1) {
            return null;
        }

        $statement = $this->database->prepare(
            'SELECT id, name, email, role FROM users WHERE id = :id'
        );
        $statement->execute(['id' => $userId]);
        $user = $statement->fetch();
        if ($user === false) {
            unset($_SESSION['user_id']);
            return null;
        }

        $user['id'] = (int) $user['id'];
        return $user;
    }

    public function hasValidCsrfToken(): bool
    {
        $expected = $_SESSION['csrf_token'] ?? null;
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

        return is_string($expected)
            && is_string($provided)
            && $provided !== ''
            && hash_equals($expected, $provided);
    }

    private function login(): void
    {
        $data = $this->readJsonBody();
        if ($data === null) {
            return;
        }

        $email = $this->normalizeEmail($data['email'] ?? null);
        $password = $data['password'] ?? null;
        if ($email === null || !is_string($password) || $password === '') {
            $this->respond(400, ['error' => 'Introduceti o adresa de email si o parola.']);
            return;
        }

        $statement = $this->database->prepare(
            'SELECT id, password_hash FROM users WHERE email = :email'
        );
        $statement->execute(['email' => $email]);
        $user = $statement->fetch();

        if ($user === false || !password_verify($password, $user['password_hash'])) {
            $this->respond(401, ['error' => 'Email sau parola incorecta.']);
            return;
        }

        $this->beginAuthenticatedSession((int) $user['id']);
        $this->respond(200, [
            'data' => [
                'user' => $this->currentUser(),
                'csrfToken' => $_SESSION['csrf_token'],
            ],
        ]);
    }

    private function register(): void
    {
        $data = $this->readJsonBody();
        if ($data === null) {
            return;
        }

        $name = $data['name'] ?? null;
        $email = $this->normalizeEmail($data['email'] ?? null);
        $password = $data['password'] ?? null;

        if (!is_string($name) || trim($name) === '' || mb_strlen(trim($name)) > 80) {
            $this->respond(400, ['error' => 'Numele este obligatoriu si nu poate depasi 80 de caractere.']);
            return;
        }
        if ($email === null) {
            $this->respond(400, ['error' => 'Introduceti o adresa de email valida.']);
            return;
        }
        if (!is_string($password) || mb_strlen($password) < 8 || mb_strlen($password) > 128) {
            $this->respond(400, ['error' => 'Parola trebuie sa aiba intre 8 si 128 de caractere.']);
            return;
        }

        $statement = $this->database->prepare(
            'INSERT INTO users (name, email, password_hash) VALUES (:name, :email, :password_hash)'
        );

        try {
            $statement->execute([
                'name' => trim($name),
                'email' => $email,
                'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            ]);
        } catch (PDOException $exception) {
            if ($exception->getCode() === '23000') {
                $this->respond(409, ['error' => 'Exista deja un cont cu aceasta adresa de email.']);
                return;
            }

            throw $exception;
        }

        $this->beginAuthenticatedSession((int) $this->database->lastInsertId());
        $this->respond(201, [
            'data' => [
                'user' => $this->currentUser(),
                'csrfToken' => $_SESSION['csrf_token'],
            ],
        ]);
    }

    private function logout(): void
    {
        $_SESSION = [];
        if (!session_regenerate_id(true)) {
            throw new RuntimeException('Nu s-a putut reinnoi sesiunea la deconectare.');
        }
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        $this->respond(200, [
            'data' => [
                'user' => null,
                'csrfToken' => $_SESSION['csrf_token'],
            ],
        ]);
    }

    private function beginAuthenticatedSession(int $userId): void
    {
        if (!session_regenerate_id(true)) {
            throw new RuntimeException('Nu s-a putut reinnoi sesiunea dupa autentificare.');
        }

        $_SESSION['user_id'] = $userId;
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    private function readJsonBody(): ?array
    {
        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
        if (stripos($contentType, 'application/json') === false) {
            $this->respond(400, ['error' => 'Corpul cererii trebuie trimis in format JSON.']);
            return null;
        }

        $body = file_get_contents('php://input');
        $data = json_decode($body === false ? '' : $body, true);
        if (!is_array($data) || json_last_error() !== JSON_ERROR_NONE) {
            $this->respond(400, ['error' => 'Corpul cererii lipseste sau nu contine JSON valid.']);
            return null;
        }

        return $data;
    }

    private function normalizeEmail(mixed $email): ?string
    {
        if (!is_string($email)) {
            return null;
        }

        $email = mb_strtolower(trim($email));
        if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            return null;
        }

        return $email;
    }

    private function respond(int $status, array $body): void
    {
        http_response_code($status);
        echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
