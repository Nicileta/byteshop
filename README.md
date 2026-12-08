# Lab 5 – Magazin de produse

Aplicatie PHP conectata la MySQL, cu interfata web pentru catalog si API pentru listarea, cautarea si adaugarea produselor.

## Cerinte

- PHP 8.0 sau mai nou, cu extensiile `pdo_mysql` si `mbstring`
- MySQL 8.0.16 sau compatibil (pentru constrangerea `CHECK` din schema)

## Baza de date WampServer

Baza `lab5` si tabela `products` sunt create direct in serviciul MySQL WampServer; phpMyAdmin nu este necesar. Asigurati-va ca WampServer ruleaza. Pentru a (re)crea schema din consola WampServer, din directorul proiectului rulati:

```powershell
cmd /c '"C:\wamp64\bin\mysql\mysql8.4.7\bin\mysql.exe" -u root < database\schema.sql'
```

Daca MySQL-ul WampServer are alta versiune, inlocuiti calea catre `mysql.exe` cu cea din directorul vostru WampServer.

Tabela `products` are campurile `id`, `name`, `price` si `stock`. Numele produsului este unic. Daca serverul MySQL foloseste alte date de conectare, setati variabilele de mediu in PowerShell inainte de pornirea serverului:

```powershell
$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "3306"
$env:DB_NAME = "lab5"
$env:DB_USER = "root"
$env:DB_PASSWORD = "parola_locala"
```

Parola se configureaza local si nu se salveaza in proiect.
Configuratia implicita a API-ului este `127.0.0.1:3306`, baza `lab5`, utilizatorul `root` si parola vida, valori uzuale pentru o instalare locala WampServer. Daca instalarea ta are alta parola sau alt port, seteaza variabilele de mediu de mai sus.

## Pornirea API-ului

Din directorul proiectului:

```powershell
php -S 127.0.0.1:8000 -t public public\index.php
```

In VS Code, apasati `Ctrl+F5` si selectati configuratia **Run PHP API (WAMP MySQL)** pentru a porni serverul fara debugging. Interfata catalogului se deschide la `http://127.0.0.1:8000/`, iar API-ul este disponibil la `http://127.0.0.1:8000/api/products`.

Interfata incarca produsele din baza de date, afiseaza imagini ilustrative locale, permite cautarea, filtrarea pe categorii si sortarea. Butonul **Adauga produs** salveaza un produs nou prin API si actualizeaza catalogul.

## Conturi si roluri

Din interfata, foloseste **Logare → Cont nou** pentru a crea un cont. Conturile noi primesc rolul `user`; numai un administrator WAMP poate acorda rolul `admin`.

Pentru a promova un cont, inregistreaza-l mai intai cu interfata, apoi deschide MySQL Console din WampServer si ruleaza comanda de mai jos, inlocuind emailul:

```sql
USE lab5;
UPDATE users SET role = 'admin' WHERE email = 'admin@exemplu.ro';
```

Deconecteaza-te si autentifica-te din nou cu acel cont. Butonul **Adauga produs** apare doar pentru admin, iar API-ul verifica rolul si tokenul CSRF si la fiecare cerere de creare. Parolele sunt stocate folosind hash-uri, nu in text simplu. Pentru a retrage accesul de admin, schimba rolul inapoi la `user`.

## Rute

| Cerere | Comportament |
| --- | --- |
| `GET /api/products` | Returneaza toate produsele ca JSON. |
| `GET /api/products?id=1` | Returneaza produsul identificat prin `id`. |
| `GET /api/auth/session` | Returneaza utilizatorul conectat si tokenul CSRF. |
| `POST /api/auth/register` | Creeaza un cont cu rolul `user` si il autentifica. |
| `POST /api/auth/login` | Autentifica un cont existent. |
| `POST /api/auth/logout` | Incheie sesiunea. |
| `POST /api/products` | Doar admin: creeaza un produs din JSON cu `name`, `price` si `stock`. |

Exemplu de corp pentru POST:

```json
{
  "name": "Caiet",
  "price": 12.5,
  "stock": 20
}
```

Cererea de creare a produsului necesita sesiunea admin si antetul `X-CSRF-Token`. Raspunsuri importante: `200` la GET/autentificare reusita, `201` la creare, `400` la date invalide, `401` fara autentificare, `403` pentru utilizator fara rol admin sau token CSRF invalid, `404` cand produsul nu exista, `409` cand numele este duplicat si `500` la o eroare interna.

## Testare in Postman

Importati `postman\Lab 5 - Produse.postman_collection.json`, apoi completati variabilele colectiei `adminEmail` si `adminPassword` cu datele unui cont promovat la rolul `admin`. Rulati cererile in ordinea colectiei: initializare sesiune, logare admin, apoi scenariile produselor. Tokenul CSRF si cookie-ul de sesiune se folosesc automat; cererea POST valida genereaza un nume unic si salveaza `productId` si `productName` pentru scenariile urmatoare.
