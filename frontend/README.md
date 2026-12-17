# LiveTube frontend prototype

This is the React/Vite frontend for the LiveTube viewer and moderation workflows.
By default it reuses the Node.js demo API through a Vite proxy. An optional
`php` backend mode connects the primary stream's post/comments/moderation queue
to the PHP REST API; moderator statistics and labeled-evaluation records are
also read/written through PHP. Unsupported engagement features remain local
prototypes.

Vite 8 requires Node.js `^20.19.0` or `>=22.12.0`; use a supported Node.js LTS
release and npm.

## Run locally

From this directory:

```powershell
npm install
npm run dev
```

In another terminal, from `demo/`, start the existing API (default frontend mode):

```powershell
npm start
```

Open the frontend URL printed by Vite (normally `http://localhost:5173`). The
proxy target defaults to `http://localhost:3000`; set
`VITE_LIVETUBE_API_TARGET` if the API runs on a different host or port.

### Use the PHP API instead

For a quick test without a database, start the PHP file-backed demo mode in
`../php/README.md`; it seeds one livestream and sample comments automatically.
For MySQL-backed mode, configure the PHP API and create at least one post through
`POST /api/v1/posts`. The frontend uses the most recently created post for its
primary livestream. In another terminal, from `frontend/`, set PHP mode and the
same moderator token configured for PHP:

```powershell
$env:VITE_LIVETUBE_BACKEND = "php"
$env:VITE_LIVETUBE_PHP_API_TARGET = "http://127.0.0.1:8000"
$env:MODERATOR_API_TOKEN = "<same token configured for PHP>"
npm run dev
```

The Vite development proxy exposes PHP under `/php-api` and adds the moderator
token server-side; the token is not included in the browser bundle. Keep this
development server on localhost and do not use this token-proxy setup in
production. Viewer comments, the moderation queue and decisions sync to PHP by
polling every three seconds. Reactions, follows, pinned comments, account data,
and link/spam/keyword settings remain local prototypes. In `php` mode a hidden
comment is restored directly to published status, matching the PHP API contract.
Moderator status counts and classifier evaluation metrics come from PHP. In
the moderation queue, a moderator can add or revise a binary ground-truth label
and its source/license; those labels are separate from moderation decisions.

In Studio's **Lọc bình luận bằng AI** section, a moderator can enable Qwen and
choose strict, balanced, or lenient sensitivity. Saving the enabled setting
automatically creates the local Python environment, installs dependencies and
downloads/loads Qwen on first use; Studio shows setup progress. The Qwen choice
is saved in PHP and applies to new comments and retries; offensive/hate results
stay pending for moderator review. Python 3.10–3.13, Internet for first setup,
and several GB of free disk/RAM are required. The model cache is kept outside
Git. Saving Qwen as disabled stops the local service but keeps its cache. See
`../ai-service/README.md` for details. The link, spam, and keyword controls are
still local prototypes and do not configure PHP filtering.

To create a production bundle, run:

```powershell
npm run build
```

## Prototype behavior

- Livestream discovery, search, category filters, sorting and grid/list views
  combine the API-backed demo stream with local mock streams. Viewer pages show
  API connection errors and allow retrying.
- The live detail page uses a stylized player placeholder; it does not connect
  to a real video stream.
- In the default mode, the first livestream uses the Node.js demo API and SSE.
  In `php` mode, its post and comments/moderation queue use the PHP REST API;
  unsupported engagement actions and other mock streams remain local.
- Pending and hidden comments are shown to their author in the viewer UI;
  moderators can inspect and change their status. The selected backend remains
  the source of truth for comments on the primary stream.
- In the default Node.js mode, livestream reactions, follows, pinned comments
  and filter settings for the API-backed stream use the demo API. In PHP mode,
  these features remain local prototypes; interactions on other mock streams
  are also local. Sharing and emoji insertion are viewer-side features. Chat
  scrolls to the latest message unless the viewer has scrolled up, in which
  case a jump-to-latest button is available.
- Viewer accounts are local prototypes. Passwords are hashed in the browser,
  but this is not production authentication.
- Registration/recovery OTP uses the visible test code `123456`; no email or
  SMS is sent. Google sign-in is a non-functional UI placeholder. The
  moderation demo shortcut is not authorization.

The demo API supports a single livestream and local-network management actions;
it is not production authentication or authorization. Real sessions, email/SMS
verification, Google OAuth, video delivery and moderator permissions must be
implemented and enforced by a backend or approved identity/video provider.
