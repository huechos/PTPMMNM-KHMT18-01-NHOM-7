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

Create a database and a dedicated database user using your MySQL administration
tool (replace the password placeholder; do not use it as-is):

```sql
CREATE DATABASE livetube CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'livetube_app'@'127.0.0.1' IDENTIFIED BY '<choose-a-password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
    ON livetube.* TO 'livetube_app'@'127.0.0.1';
```

Then configure the environment in the same PowerShell window:

```powershell
$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "3306"
$env:DB_NAME = "livetube"
$env:DB_USER = "livetube_app"
$env:DB_PASSWORD = "<your database password>"
$env:MODERATOR_ID = "moderator"
$env:MODERATOR_API_TOKEN = "<a long random token>"
$env:CLASSIFIER_URL = "http://127.0.0.1:8001/classify"
$env:CLASSIFIER_TIMEOUT_SECONDS = "3"
$env:QWEN_CLASSIFIER_URL = "http://127.0.0.1:3001/api/classify"
$env:QWEN_CLASSIFIER_TIMEOUT_SECONDS = "90"

php database/migrate.php
php -S 127.0.0.1:8000 -t public public/index.php
```

Run these commands from `php/`. Configure secrets in the process environment;
do not commit them. To allow browser requests from a separate frontend origin,
set `CORS_ALLOWED_ORIGINS` to a comma-separated list of exact origins, such as
`http://localhost:5173`. Requests without an allowed `Origin` can still use the
API directly. CORS is not authentication.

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
| `GET /api/v1/moderation/comments` | Moderator | Queue/search; filters: `post_id`, `status`, `from`, `to`, `limit`, `offset` |
| `GET /api/v1/moderation/settings` | Moderator | Read the classifier choice and Qwen sensitivity |
| `PUT /api/v1/moderation/settings` | Moderator | Set `classifier` to `default` or `qwen`, and sensitivity to `strict`, `balanced`, or `lenient` |
| `PATCH /api/v1/moderation/comments/{comment_id}` | Moderator | Set `status` to `published` or `hidden`; requires a `reason` |
| `GET /api/v1/moderation/comments/{comment_id}/history` | Moderator | Read decision history |
| `POST /api/v1/moderation/comments/{comment_id}/retry-classification` | Moderator | Retry classification for an existing pending comment |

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

## Integration checks

Run database-independent contract and authorization checks:

```powershell
php tests/unit.php
php tests/demo_mode.php
```

For persistence checks, use a separate MySQL test database whose name ends
with `_test`; the script refuses other names. Never point it at production:

```powershell
$env:TEST_DB_NAME = "livetube_test"
$env:TEST_DB_USER = "livetube_app"
$env:TEST_DB_PASSWORD = "<test database password>"
php tests/integration.php
```

The no-database file-backed demo checks seed data, UTF-8/empty comments, spam
classification fallback, idempotent replay, Qwen option forwarding, moderation
history, and reset behavior. The MySQL checks cover UTF-8 text handling, empty comments, post association,
classifier success/failure, idempotent replay, retry without duplication,
moderation history, and moderator token authorization. The test script applies
the schema and removes only the post and related records it creates.
