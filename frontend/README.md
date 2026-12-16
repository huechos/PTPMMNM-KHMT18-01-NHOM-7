# LiveTube frontend prototype

This is the React/Vite frontend for the LiveTube viewer and moderation workflows.
It reuses the existing demo API through a Vite proxy and does not modify the
Node.js reference app in `../demo/`.

## Run locally

From this directory:

```powershell
npm install
npm run dev
```

In another terminal, from `demo/`, start the existing API:

```powershell
npm start
```

Open the frontend URL printed by Vite (normally `http://localhost:5173`). The
proxy target defaults to `http://localhost:3000`; set
`VITE_LIVETUBE_API_TARGET` if the API runs on a different host or port.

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
- The first livestream uses the existing demo API and Server-Sent Events for
  comments, live details, moderation, reactions, follows, and filter settings.
  Other mock streams and viewer accounts remain local frontend prototypes.
- Pending and hidden comments are only shown to their author in the viewer UI;
  moderators can inspect and change their status. The demo server remains the
  source of truth for its one livestream and applies its own moderation rules.
- Livestream reactions, follows, pinned comments and filter settings for the
  API-backed stream use the demo API; interactions on other mock streams remain
  local. Sharing and emoji insertion are viewer-side features. Chat scrolls to
  the latest message unless the viewer has scrolled up, in which case a
  jump-to-latest button is available.
- Viewer accounts are local prototypes. Passwords are hashed in the browser,
  but this is not production authentication.
- Registration/recovery OTP uses the visible test code `123456`; no email or
  SMS is sent. Google sign-in is a non-functional UI placeholder. The
  moderation demo shortcut is not authorization.

The demo API supports a single livestream and local-network management actions;
it is not production authentication or authorization. Real sessions, email/SMS
verification, Google OAuth, video delivery and moderator permissions must be
implemented and enforced by a backend or approved identity/video provider.
