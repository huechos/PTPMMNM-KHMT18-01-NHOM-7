'use strict';

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = __dirname;
const STATE_FILE = process.env.LIVETUBE_STATE_PATH || path.join(ROOT, '.livetube-state.json');
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 1024 * 1024;
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

let state = null;
const clients = new Set();

try {
  state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (state && !Number.isInteger(state.version)) state.version = 0;
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(value));
}

function broadcast() {
  if (!state) return;
  const message = `data: ${JSON.stringify(state)}\n\n`;
  for (const client of clients) client.write(message);
}

function saveState() {
  const directory = path.dirname(STATE_FILE);
  fs.mkdirSync(directory, { recursive: true });
  const temporary = `${STATE_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(state), 'utf8');
  fs.renameSync(temporary, STATE_FILE);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        reject(new Error('Yêu cầu vượt quá giới hạn kích thước.'));
        request.destroy();
      }
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        reject(new Error('Dữ liệu JSON không hợp lệ.'));
      }
    });
    request.on('error', reject);
  });
}

function applyAction(action) {
  if (!state) throw new Error('Dữ liệu livestream chưa được khởi tạo.');
  const version = state.version;

  switch (action.type) {
    case 'addComment': {
      const comment = action.comment;
      if (!comment || typeof comment.name !== 'string' || typeof comment.text !== 'string'
        || !comment.name.trim() || !comment.text.trim() || comment.name.length > 40 || comment.text.length > 200) {
        throw new Error('Tên hoặc nội dung bình luận không hợp lệ.');
      }
      const isDemo = action.demo === true;
      state.comments.push({
        ...comment,
        color: /^#[0-9a-f]{6}$/i.test(comment.color) ? comment.color : '#6974d8',
        role: 'viewer',
        status: isDemo && comment.status === 'held' ? 'held' : 'visible',
        flag: isDemo ? comment.flag : null,
        reason: isDemo ? comment.reason : ''
      });
      state.comments = state.comments.slice(-200);
      break;
    }
    case 'setStatus': {
      if (!['visible', 'held', 'removed'].includes(action.status)) throw new Error('Trạng thái bình luận không hợp lệ.');
      state.comments = state.comments.map((comment) => comment.id === action.id
        ? { ...comment, status: action.status }
        : comment);
      if (action.status !== 'visible' && state.stream.pinnedId === action.id) state.stream.pinnedId = null;
      break;
    }
    case 'updateStream':
      state.stream = { ...state.stream, ...action.patch };
      break;
    case 'toggleLike':
      state.stream.viewerLiked = !state.stream.viewerLiked;
      state.stream.likes = Math.max(0, state.stream.likes + (state.stream.viewerLiked ? 1 : -1));
      break;
    case 'toggleSubscribe':
      state.stream.subscribed = !state.stream.subscribed;
      break;
    case 'togglePin':
      state.stream.pinnedId = state.stream.pinnedId === action.id ? null : action.id;
      break;
    case 'saveSettings':
      state.settings = action.settings;
      break;
    case 'ban': {
      if (!state.settings.banned.some((user) => user.name === action.name)) {
        state.settings.banned.push({ name: action.name, at: Date.now() });
      }
      state.comments = state.comments.map((comment) => comment.name === action.name
        ? { ...comment, status: 'removed' }
        : comment);
      break;
    }
    case 'unban':
      state.settings.banned = state.settings.banned.filter((user) => user.name !== action.name);
      break;
    case 'reset':
      state = { ...action.state, version: version + 1 };
      break;
    default:
      throw new Error('Thao tác không được hỗ trợ.');
  }
  if (action.type !== 'reset') state.version = version + 1;
}

function isLocalRequest(request) {
  const address = request.socket.remoteAddress || '';
  return address === '::1' || address === '127.0.0.1' || address.startsWith('::ffff:127.');
}

function getAddressLines() {
  const addresses = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addresses.push({ name, address: entry.address });
      }
    }
  }
  addresses.sort((a, b) => Number(/radmin/i.test(b.name)) - Number(/radmin/i.test(a.name)));
  return addresses;
}

const server = http.createServer(async (request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end('Yêu cầu không hợp lệ.');
    return;
  }

  if (pathname === '/studio.html' && !isLocalRequest(request)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Trang quản lý chỉ dành cho máy chủ.');
    return;
  }

  if (request.method === 'GET' && pathname === '/api/state') {
    sendJson(response, 200, state);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/session') {
    sendJson(response, 200, { isOwner: isLocalRequest(request) });
    return;
  }

  if (request.method === 'GET' && pathname === '/api/events') {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    response.write(': connected\n\n');
    clients.add(response);
    if (state) response.write(`data: ${JSON.stringify(state)}\n\n`);
    response.on('close', () => clients.delete(response));
    return;
  }

  if (request.method === 'POST' && (pathname === '/api/bootstrap' || pathname === '/api/action')) {
    try {
      if (pathname === '/api/bootstrap' && !isLocalRequest(request)) {
        sendJson(response, 403, { error: 'Chỉ máy chủ livestream mới được khởi tạo dữ liệu.' });
        return;
      }
      const body = await readBody(request);
      if (pathname === '/api/bootstrap') {
        if (!state) {
          if (!body.state || !Array.isArray(body.state.comments) || !body.state.stream || !body.state.settings) {
            sendJson(response, 400, { error: 'Dữ liệu khởi tạo không hợp lệ.' });
            return;
          }
          state = { ...body.state, version: 0 };
          saveState();
          broadcast();
        }
      } else {
        const ownerActions = ['setStatus', 'updateStream', 'togglePin', 'saveSettings', 'ban', 'unban', 'reset'];
        if ((ownerActions.includes(body.type) || (body.type === 'addComment' && body.demo === true))
          && !isLocalRequest(request)) {
          sendJson(response, 403, { error: 'Chỉ máy chủ livestream mới được quản lý kênh.' });
          return;
        }
        applyAction(body);
        saveState();
        broadcast();
      }
      sendJson(response, 200, state);
    } catch (error) {
      sendJson(response, 400, { error: error.message });
    }
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Phương thức không được hỗ trợ.' });
    return;
  }

  let filePath;
  const relativePath = pathname === '/' ? '/index.html' : pathname;
  filePath = path.resolve(ROOT, `.${relativePath}`);
  if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
    response.writeHead(403).end('Không được phép truy cập.');
    return;
  }

  fs.readFile(filePath, (error, contents) => {
    if (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Không tìm thấy trang.');
      return;
    }
    response.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    response.end(request.method === 'HEAD' ? undefined : contents);
  });
});

server.listen(PORT, HOST, () => {
  const address = server.address();
  const port = address.port;
  console.log(`LiveTube đang chạy tại http://localhost:${port}`);
  console.log(`Trang quản lý (chỉ trên máy chủ): http://localhost:${port}/studio.html`);
  const interfaces = getAddressLines();
  for (const entry of interfaces) {
    console.log(`Mạng${/radmin/i.test(entry.name) ? ' Radmin VPN' : ''} (${entry.name}): http://${entry.address}:${port}`);
  }

  if (process.env.OPEN_BROWSER !== '0' && process.platform === 'win32') {
    const { execFile } = require('node:child_process');
    for (const url of [`http://localhost:${port}/`, `http://localhost:${port}/studio.html`]) {
      execFile('cmd.exe', ['/c', 'start', '', url], (error) => {
        if (error) console.error(`Không mở được trình duyệt cho ${url}:`, error.message);
      });
    }
  }
});

const heartbeat = setInterval(() => {
  for (const client of clients) client.write(': heartbeat\n\n');
}, 25000);

server.on('close', () => clearInterval(heartbeat));
