# PHP API backend

This is the PHP target backend. It is separate from the runnable Node.js
reference app in `../demo/`. PHP 8.1+ is required; `pdo_mysql` and MySQL 8+ or
MariaDB with InnoDB are needed only for database-backed mode.

## Try it without MySQL

The PHP API has a local file-backed demo mode with virtual data. It requires PHP
only; it does not connect to MySQL or run migrations. From `php/`, open a
PowerShell terminal and start the API:

```powershell
$env:LIVETUBE_DEMO_MODE = "1"
$env:MODERATOR_ID = "demo-moderator"
$env:MODERATOR_API_TOKEN = "livetube-local-demo-token"
php -S 127.0.0.1:8000 -t public public/index.php
```

On its first request, it creates `php/storage/demo-state.json` with one sample
livestream and five virtual comments: two published, two awaiting review and
one hidden with a sample history entry. New comments use a deterministic
mock classifier by default: phrases such as `mua ngay`, `lừa đảo`, `cá độ`, or
`kiếm tiền nhanh` are held as spam; other text is treated as clean. They are
saved to the JSON file, not a database.
The file is ignored by Git and persists between runs. Restore the original
virtual data with the protected reset endpoint:

```powershell
$headers = @{ Authorization = "Bearer $env:MODERATOR_API_TOKEN" }
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/demo/reset" -Headers $headers
```

The file-backed mode also supports the moderator statistics and evaluation
routes documented below. Its JSON file is a local prototype store, not a
replacement for MySQL durability, access controls, or backups.

Keep the API bound to localhost. Demo mode is for local testing only; its
single-token moderator gate and JSON file are not suitable for deployment.
The deterministic mock classifier is used until Qwen is enabled in Studio.
When the Vite frontend is running, saving the enabled setting automatically
creates `ai-service/.venv`, installs the Qwen dependencies, downloads the model
on first use, and starts the local service. No MySQL or separate companion
checkout is required.

To connect the React frontend, open a second PowerShell terminal:

```powershell
cd ..\frontend
$env:VITE_LIVETUBE_BACKEND = "php"
$env:VITE_LIVETUBE_PHP_API_TARGET = "http://127.0.0.1:8000"
$env:MODERATOR_API_TOKEN = "livetube-local-demo-token"
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). Use **Truy cập giao diện
kiểm duyệt mẫu** on the login page, then **Mở chế độ kiểm duyệt mô phỏng**.
The Studio queue and AI settings will use the PHP file-backed API. Register a
local viewer account to submit test comments; the prototype OTP is `123456`.
Stop each server with `Ctrl+C`.

## Configure and run (PowerShell)

Create the database and separate migration/runtime users using your MySQL
administration tool (replace every password placeholder; do not use them as-is):

```sql
CREATE DATABASE livetube CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'livetube_migrator'@'127.0.0.1' IDENTIFIED BY '<migration-password>';
CREATE USER 'livetube_app'@'127.0.0.1' IDENTIFIED BY '<runtime-password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
    ON livetube.* TO 'livetube_migrator'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE
    ON livetube.* TO 'livetube_app'@'127.0.0.1';
```

Configure the connection values in the PowerShell window that will run PHP:

```powershell
$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "3306"
$env:DB_NAME = "livetube"
$env:DB_USER = "livetube_app"
$env:DB_PASSWORD = "<runtime-password>"
$env:MODERATOR_ID = "moderator"
$env:MODERATOR_API_TOKEN = "<a long random token>"
$env:CLASSIFIER_URL = "http://127.0.0.1:8001/classify"
$env:CLASSIFIER_TIMEOUT_SECONDS = "3"
$env:QWEN_CLASSIFIER_URL = "http://127.0.0.1:3001/api/classify"
$env:QWEN_CLASSIFIER_TIMEOUT_SECONDS = "90"

$env:DB_USER = "livetube_migrator"
$env:DB_PASSWORD = "<migration-password>"
php database/migrate.php
$env:DB_USER = "livetube_app"
$env:DB_PASSWORD = "<runtime-password>"
php -S 127.0.0.1:8000 -t public public/index.php
```

Run these commands from `php/`. Configure secrets in the process environment;
do not commit them. To allow browser requests from a separate frontend origin,
set `CORS_ALLOWED_ORIGINS` to a comma-separated list of exact origins, such as
`http://localhost:5173`. Requests without an allowed `Origin` can still use the
API directly. CORS is not authentication.

### Run the React frontend with MySQL-backed PHP (local development)

SSMS manages Microsoft SQL Server; it does not connect to MySQL. Use MySQL
Workbench, MySQL Shell, or another MySQL client to administer MySQL. The PHP
process connects to MySQL; the browser and React frontend never connect to the
database directly.

1. Make sure the MySQL Server service is running and PHP has `pdo_mysql`
   enabled. On Windows, check from PowerShell:

   ```powershell
   Get-Service *mysql*
   Test-NetConnection 127.0.0.1 -Port 3306
   php -m | Select-String pdo_mysql
   ```

   The service should be `Running` and `TcpTestSucceeded` should be `True`.
   A failed ping is not a problem if the TCP test succeeds.
2. Create the `livetube` database and the separate `livetube_migrator` and
   `livetube_app` users using the SQL in **Configure and run** above. Replace
   all password placeholders with private values.
3. Open PowerShell terminal 1 at the repository root. Unset file-backed mode,
   configure the database and moderator credentials, apply the schema as the
   migrator, then start the API as the restricted runtime user:

   ```powershell
   cd .\php
   Remove-Item Env:LIVETUBE_DEMO_MODE -ErrorAction SilentlyContinue
   $env:DB_HOST = "127.0.0.1"
   $env:DB_PORT = "3306"
   $env:DB_NAME = "livetube"
   $env:DB_USER = "livetube_migrator"
   $env:DB_PASSWORD = "<migration-password>"
   php database/migrate.php

   $env:DB_USER = "livetube_app"
   $env:DB_PASSWORD = "<runtime-password>"
   $env:MODERATOR_ID = "moderator"
   $env:MODERATOR_API_TOKEN = "<long-random-token>"
   php -S 127.0.0.1:8000 -t public public/index.php
   ```

   Keep this terminal open. The moderator token is a secret; use the same
   value in terminal 2, and do not commit or share it.
4. Open PowerShell terminal 2 at the repository root and configure the
   frontend to use the PHP API. If `GET /api/v1/posts` is empty, run the
   sample-post commands below; the frontend selects the most recently created
   post as its primary livestream:

   ```powershell
   cd .\frontend
   $env:VITE_LIVETUBE_BACKEND = "php"
   $env:VITE_LIVETUBE_PHP_API_TARGET = "http://127.0.0.1:8000"
   $env:MODERATOR_API_TOKEN = "<same-long-random-token-as-terminal-1>"
   ```

   Check whether a post already exists:

   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/posts"
   ```

   To create the initial post if needed, run the following in terminal 2
   after setting the token:

   ```powershell
   $headers = @{ Authorization = "Bearer $env:MODERATOR_API_TOKEN" }
   $body = @{ title = "Bài mẫu livestream"; body = "Mô tả buổi phát trực tiếp" } | ConvertTo-Json
   Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/posts" `
     -Headers $headers -ContentType "application/json" -Body $body
   ```

   Then start Vite:

   ```powershell
   npm run dev
   ```

   Open the Vite URL printed in the terminal (normally
   `http://localhost:5173`). Install frontend dependencies once with
   `npm install` if they are not already installed.
5. To verify persistence, open MySQL Workbench, select the `livetube`
   database, and run:

   ```sql
   SELECT id, title, created_at FROM posts ORDER BY id DESC LIMIT 5;
   SELECT id, post_id, status, created_at FROM comments ORDER BY id DESC LIMIT 10;
   ```

   Create a comment or make a moderation decision in the UI, then rerun the
   queries to confirm the rows remain in MySQL. To audit all stored data, run
   `php database/check-integrity.php` from `php/` in a PowerShell window with
   the runtime `DB_*` connection variables set.

In this mode, PHP-backed posts, comments, moderation decisions/history,
moderation settings, blocked authors, evaluations, and statistics use MySQL.
The frontend's reactions, follows, pinned comments, account data, and link,
spam, and keyword filter controls remain local prototypes; they are not stored
in MySQL. See [the frontend guide](../frontend/README.md) for the full list of
PHP-mode limitations. The file-backed mode earlier in this README is a
separate local testing option; do not set `LIVETUBE_DEMO_MODE=1` when you want
the API to use MySQL.

### External MySQL/MariaDB server requirements

- The PHP runtime needs PHP 8.1+ with `pdo_mysql`; the server must be reachable
  from the PHP machine using `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and
  `DB_PASSWORD`. The browser never connects directly to the database.
- Provision a database using `utf8mb4` and InnoDB tables. MySQL 8+ or a
  compatible MariaDB server is supported. The database administrator must
  create the database/users and permit connections only from the PHP app host
  or its private network; do not expose port 3306 to the public Internet.
- Use a migration account only for `php database/migrate.php`; it needs
  `CREATE`, `ALTER`, `INDEX`, `REFERENCES`, and the DML permissions used by the
  settings seed. The running API account needs only `SELECT`, `INSERT`,
  `UPDATE`, and `DELETE`. Do not give the app account schema-admin privileges.
- For a TLS-required server, set `DB_SSL_CA` to the server/provider CA file.
  Certificate verification is enabled by default and can be controlled with
  `DB_SSL_VERIFY_SERVER_CERT` (`1` or `0`). The installed PDO MySQL driver must
  support CA and certificate verification options. Keep CA files readable by
  the PHP process and never disable verification outside isolated testing.
- Configure and verify the external firewall, DNS, credentials, TLS policy,
  database grants, and backup/restore procedure with the database operator.
  Run `php database/migrate.php` with the migration account before starting the
  API, then run `php database/check-integrity.php` with the runtime account.
  Take a backup before applying schema changes to any database with real data.
- For persistence tests, provision a disposable database ending in `_test` and
  grant the test account the migration privileges too; the integration test
  creates schema and removes its own test rows. Never point it at production.

For a remote host that requires a client certificate or a provider-specific
proxy, confirm those connection requirements with its operator; this adapter
currently supports a CA bundle and server-certificate verification, not
client-certificate authentication or arbitrary connection options.

On the PHP host, check the driver and network path before migrating:

```powershell
php -m | Select-String pdo_mysql
Test-NetConnection -ComputerName $env:DB_HOST -Port ([int]$env:DB_PORT)
```

These only verify the local extension and TCP reachability; the migration
command is still required to verify credentials and schema permissions.

The Qwen service is bundled in `../ai-service/` and listens only on
`127.0.0.1:3001`. In local development, the Vite server starts it when a
moderator saves Qwen as enabled; saving Qwen as disabled stops the service but
keeps the downloaded model cache. Python 3.10–3.13, Internet on first setup,
and several GB of disk/RAM are required. Setup and model download progress are
shown in Studio. See [the AI service guide](../ai-service/README.md).

Automatic setup is provided by the local Vite development server; it is not a
production process manager. For production, install and run `ai-service/`
separately, then configure `QWEN_CLASSIFIER_URL` and
`QWEN_CLASSIFIER_TIMEOUT_SECONDS` in the PHP process environment.

## MySQL schema and data integrity

`database/schema.sql` is the canonical, repeatable schema applied by
`database/migrate.php`:

```text
posts 1 ── * comments 1 ── 0..1 comment_evaluations
                       └── * moderation_history
moderation_settings (single configuration row)
blocked_comment_authors (blocked author names)
```

InnoDB foreign keys keep comments, evaluations, and decision history attached
to existing parent rows. Unique idempotency keys prevent duplicate submissions;
ENUM columns constrain moderation states and binary ground-truth labels. Every
evaluation also records its source, license, annotator, and timestamps.

Run the supplementary integrity audit after migration:

```powershell
php database/check-integrity.php
```

The audit checks for blank content, orphaned records, duplicate request keys,
out-of-range classifier scores, unknown classifier labels, missing evaluation
provenance, and incomplete moderation history. It exits with status 1 when data
issues are found and status 2 when the database/check itself cannot run.

`MODERATOR_API_TOKEN` and `MODERATOR_ID` are both required. Every post creation,
moderation queue/history, decision, and classifier retry endpoint requires
`Authorization: Bearer <MODERATOR_API_TOKEN>`. Classifier settings are also
restricted to that moderator token. This is a classroom single-token
authorization boundary, not a production identity system.

To create a sample post for the frontend, run in a PowerShell window where
`MODERATOR_API_TOKEN` is configured:

```powershell
$headers = @{ Authorization = "Bearer $env:MODERATOR_API_TOKEN" }
$body = @{ title = "Bài mẫu livestream"; body = "Mô tả buổi phát trực tiếp" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/posts" `
  -Headers $headers -ContentType "application/json" -Body $body
```

## API v1

All request and response bodies use UTF-8 JSON. Error responses use
`{"error":{"code":"...","message":"..."}}`. Unpublished comments and their
classifier diagnostics are never returned by public routes. API timestamps use
UTC.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/v1/posts` | Public | List posts |
| `POST /api/v1/posts` | Moderator | Create `{"title":"...", "body":"..."}` |
| `GET /api/v1/posts/{post_id}/comments` | Public | List published comments for that post |
| `POST /api/v1/posts/{post_id}/comments` | Public | Submit a comment; requires `Idempotency-Key` |
| `GET /api/v1/moderation/comments` | Moderator | Queue/search; filters: `post_id`, `status`, `from`, `to`, `limit`, `offset`; includes saved evaluation label/source/license |
| `GET /api/v1/moderation/statistics` | Moderator | Counts by moderation status and metrics from labeled evaluations |
| `GET /api/v1/moderation/settings` | Moderator | Read the classifier choice and Qwen sensitivity |
| `PUT /api/v1/moderation/settings` | Moderator | Set `classifier` to `default` or `qwen`, and sensitivity to `strict`, `balanced`, or `lenient` |
| `PATCH /api/v1/moderation/comments/{comment_id}` | Moderator | Set `status` to `published` or `hidden`; requires a `reason` |
| `PUT /api/v1/moderation/comments/{comment_id}/evaluation` | Moderator | Add or replace a ground-truth label and its source/license provenance |
| `GET /api/v1/moderation/comments/{comment_id}/history` | Moderator | Read decision history |
| `POST /api/v1/moderation/comments/{comment_id}/retry-classification` | Moderator | Retry classification for an existing pending comment |

Evaluation labels are separate from classifier results and moderation decisions.
Submit a moderator-reviewed ground truth with provenance:

```http
PUT /api/v1/moderation/comments/12/evaluation
Authorization: Bearer <token>
Content-Type: application/json

{"ground_truth_label":"spam","source_name":"Approved dataset or manual review","license":"CC BY 4.0"}
```

The evaluation record is upserted by `comment_id`; `source_name`, `license`,
and the authenticated annotator are retained. Only record data from a source
whose sharing terms permit this use. No third-party corpus is bundled or
represented as open data by this project.

The statistics route returns `comments_by_status` (`pending`, `published`,
`hidden`) and a binary spam confusion matrix with precision and recall. The
matrix includes only rows whose stored classifier label is `spam` or
`not_spam`; Qwen labels (`clean`, `offensive`, `hate`) are counted as excluded
because they are not equivalent to the binary spam ground truth. Precision or
recall is `null` when its denominator is zero. The query compares classifier
output to the separately supplied ground-truth label; it does not treat the
moderator's publish/hide decision as ground truth.

Example statistics response:

```json
{
  "data": {
    "comments_by_status": {"pending": 3, "published": 12, "hidden": 2},
    "classifier_evaluation": {
      "labeled_comments": 8,
      "evaluated_comments": 6,
      "excluded_comments": 2,
      "true_positive": 2,
      "false_negative": 1,
      "false_positive": 1,
      "true_negative": 2,
      "precision": 0.6667,
      "recall": 0.6667
    }
  }
}
```

Comment submission example:

```http
POST /api/v1/posts/1/comments
Content-Type: application/json
Idempotency-Key: viewer-request-20261217-0001

{"author_name":"Viewer","body":"Tài liệu buổi 2 ở link này"}
```

An empty/whitespace body is rejected. PHP verifies the post, inserts the
comment as `pending`, and only then calls Python. A `not_spam` classifier label
sets the initial PHP status to `published`; a `spam` label leaves it `pending`.
Classifier label and moderator status are stored separately. On classifier
timeout, non-2xx, malformed JSON, or invalid response, the saved comment stays
pending and the API response includes `classification: "pending_retry"` and a
`classifier_error`. Retry uses the original stored comment and request key;
it cannot create a duplicate. A moderator decision made while a classifier
request is in flight is not overwritten by that response.

Reusing an idempotency key with the same post and body returns the original
comment. Reusing it for different content or another post returns HTTP 409.
Keys are 8-128 ASCII letters, digits, `.`, `_`, `:`, or `-`.

Moderator decision example:

```http
PATCH /api/v1/moderation/comments/12
Authorization: Bearer <token>
Content-Type: application/json

{"status":"hidden","reason":"Repeated unsolicited advertising"}
```

Every actual state change is saved with before/after status, moderator ID,
server timestamp, and reason in the same database transaction. A hidden comment
can be restored by setting its status to `published`. The public comment route
only returns comments whose current status is `published`.

## Python classifier contract

PHP sends one request to `CLASSIFIER_URL` with a bounded timeout
(`CLASSIFIER_TIMEOUT_SECONDS`, 0.1-10 seconds):

```json
{"request_id":"viewer-request-20261217-0001","text":"comment text"}
```

The Python endpoint must return a 2xx JSON response:

```json
{"label":"spam","score":0.97,"reason":"Repeated promotion"}
```

`label` must be `spam` or `not_spam`; `score` is numeric from 0 to 1; optional
`reason` is text. Python only classifies; PHP owns persistence and the final
moderation state. Do not send secrets or unrelated personal data in the
classifier payload. This remains the default classifier option.

When Studio enables Qwen, PHP calls the bundled local service's
`POST /api/classify` with `{"model":"qwen","text":"...","sensitivity":"balanced"}`.
Qwen labels `safe`, `impolite`, and `insult` map to `clean`, `offensive`, and
`hate`; Qwen does not provide a confidence score, so PHP stores it as null.
`clean` comments are published, while `offensive` and `hate` comments remain
pending for human review. Comments sent to Qwen are limited to 2000 characters.
The request timeout is bounded to 0.1-120 seconds; if Qwen is unavailable,
the original comment remains pending with a visible classifier error.

The moderator's Qwen choice and sensitivity are persisted in MySQL and apply
to new comments and classification retries. Turning Qwen off returns to the
configured default classifier; it does not disable moderation.

## Connections to external services

Only the PHP process connects to MySQL and the classifier. Do not put database
credentials or moderator tokens in React, browser storage, or a committed
`.env` file. Frontend requests go through the local Vite `/php-api` proxy; the
proxy adds the moderator bearer token from its process environment.

For a separately hosted default Python classifier, the operator must provide a
reachable `CLASSIFIER_URL` implementing the JSON request/response contract
below, allow network access from the PHP server, and agree on the payload and
timeout. A timeout, network error, non-2xx response, or invalid JSON leaves the
stored comment pending for retry/manual review. The optional Qwen service is
packaged in `ai-service/`; it needs the documented Python runtime, model cache
space, and (on first setup) Internet access from the machine that downloads
the model. Neither classifier should receive database credentials or
unrelated personal information.

Before connecting any non-local service, get its owner to confirm hostname,
port, firewall/IP allowlisting, authentication, TLS/certificate requirements,
data retention, and permission to send comment text. The database and
classifier endpoints must be reachable from the PHP host, not necessarily
from the user's browser.

## Integration checks

Run database-independent contract and authorization checks:

```powershell
php tests/unit.php
php tests/demo_mode.php
```

For persistence checks, provision a disposable MySQL test database and a
test-only account with schema privileges on that database. The regular runtime
account intentionally lacks `CREATE`/`ALTER` and cannot run this test. The
script refuses database names that do not end with `_test`; never point it at
production:

Run this SQL once in the MySQL administration client, choosing a new password:

```sql
CREATE DATABASE livetube_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'livetube_test'@'127.0.0.1' IDENTIFIED BY '<test-password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
    ON livetube_test.* TO 'livetube_test'@'127.0.0.1';
```

Then run from `php/`:

```powershell
$env:TEST_DB_NAME = "livetube_test"
$env:TEST_DB_HOST = "127.0.0.1"
$env:TEST_DB_PORT = "3306"
$env:TEST_DB_USER = "livetube_test"
$env:TEST_DB_PASSWORD = "<test-password>"
php tests/integration.php
```

The no-database file-backed demo checks seed data, UTF-8/empty comments, spam
classification fallback, idempotent replay, Qwen option forwarding, moderation
history, evaluation labels and provenance, confusion-matrix statistics, and
reset behavior. The MySQL checks cover UTF-8 text handling, empty comments,
post association, classifier success/failure, idempotent replay, retry without
duplication, moderation history, evaluation provenance/statistics, and
moderator token authorization. The test script applies the schema and removes
only the post and related records it creates.
