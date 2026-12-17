// Máy chủ Node demo: HTTP/SSE, trạng thái livestream/bình luận và lưu trữ JSON.
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = __dirname;
const STATE_FILE = process.env.LIVETUBE_STATE_PATH || path.join(ROOT, '.livetube-state.json');
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3000);
const STREAM_STARTED_AT = Date.now();
const MAX_BODY_BYTES = 1024 * 1024;
const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 'cutt.ly', 't.co', 'goo.gl', 'is.gd', 'rebrand.ly']);
const BOT_USERS = ['Thanh Tùng', 'Bảo Ngọc', 'Đức Anh', 'Phương Thảo', 'Hải Đăng', 'Khánh Vy', 'Trung Kiên', 'Lan Chi'];
const BOT_LINES = [
  'Cảnh đẹp quá anh ơi!', 'Lần đầu mình xem live ở Sa Pa, mê quá 😍', 'Âm thanh rõ lắm ạ', 'Chào từ Hà Nội 👋',
  'Ở trên đó gió lớn không anh?', 'Chúc anh chuyến đi vui vẻ ❤️', 'Camera nét ghê, anh dùng máy gì vậy?',
  'Đã đăng ký kênh rồi nha!', 'Mây trôi đẹp như tranh luôn 🌄', 'Mai anh đi Y Tý hả?'
];
const BOT_COLORS = ['#e48b68', '#547dc2', '#8b66b2', '#4d9b81', '#cb718e', '#be9851', '#6974d8', '#d1665f'];
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

let state = null;
const clients = new Set();

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[0]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[4@]/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/hxxps?:\/\//g, 'http://')
    .replace(/[\[\](){}<>._,+*~\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractDomains(text) {
  const domains = new Set();
  const candidates = String(text).toLowerCase()
    .match(/(?:https?:\/\/|www\.|hxxp:\/\/)?(?:[a-z0-9\u00a1-\uffff](?:[a-z0-9-\u00a1-\uffff]*[a-z0-9\u00a1-\uffff])?\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?/gi) || [];
  candidates.forEach((candidate) => {
    const cleaned = candidate
      .replace(/^hxxp:/i, 'http:')
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split(/[/:?#]/)[0]
      .toLowerCase();
    if (cleaned) domains.add(cleaned);
  });
  return [...domains];
}

function hasObfuscatedLink(text) {
  const lower = String(text).toLowerCase();
  return /hxxps?:\/\//i.test(lower)
    || /(?:\b[a-z0-9-]+\s*(?:\[dot\]|\(dot\)|dot|cham|chấm)\s*[a-z]{2,}\b)/iu.test(lower)
    || /(?:[a-z0-9-]+\s*[._]\s*[a-z]{2,})/i.test(lower);
}

function classifyComment(comment) {
  if (!state || comment.role === 'owner') return { status: 'visible', flag: null, reason: '' };
  const settings = state.settings || {};
  const text = String(comment.text || '');
  const name = String(comment.name || '');
  if ((settings.banned || []).some((user) => user.name === name)) {
    return { status: 'removed', flag: null, reason: 'Người dùng đã bị chủ kênh chặn' };
  }

  const link = settings.link || { enabled: false, mode: 'whitelist', whitelist: [], rules: {} };
  if (link.enabled) {
    const domains = extractDomains(text);
    const shortened = domains.some((domain) => SHORTENERS.has(domain));
    const offDomain = domains.some((domain) =>
      !(link.whitelist || []).some((trusted) => domain === trusted || domain.endsWith(`.${trusted}`)));
    if ((link.mode === 'whitelist' && domains.length && offDomain)
      || (link.mode === 'all' && domains.length)
      || (link.rules && link.rules.shortened && shortened)
      || (link.rules && link.rules.obfuscated && hasObfuscatedLink(text))) {
      return {
        status: 'held',
        flag: 'link',
        reason: `Chứa đường liên kết không phù hợp${domains.length ? `: ${domains.join(', ')}` : ''}`
      };
    }
  }

  const spam = settings.spam || { enabled: false, level: 'medium', rules: {} };
  if (spam.enabled) {
    const normalized = normalizeText(text);
    const core = normalized.replace(/[^a-z0-9\u00c0-\u024f]/g, '');
    const threshold = spam.level === 'low' ? 5 : spam.level === 'high' ? 2 : 3;
    const repeated = (spam.rules && spam.rules.repeated)
      && state.comments.filter((item) => item.name === comment.name && normalizeText(item.text).replace(/[^a-z0-9]/g, '') === core).length >= threshold;
    const stretched = (spam.rules && spam.rules.stretched)
      && /(?:([a-z\u00c0-\u024f])\1{5,}|(.)\2{7,})/iu.test(normalized);
    const letters = text.replace(/[^a-zA-ZÀ-ỹ]/g, '');
    const caps = (spam.rules && spam.rules.caps)
      && letters.length >= 12 && (letters.match(/[A-ZÀ-Ỵ]/g) || []).length / letters.length >= 0.85;
    const recent = (spam.rules && spam.rules.flood)
      ? state.comments.filter((item) => item.name === comment.name && comment.ts - item.ts >= 0 && comment.ts - item.ts <= 10000).length
      : 0;
    const floodLimit = spam.level === 'high' ? 3 : spam.level === 'medium' ? 5 : 7;
    if (repeated || stretched || caps || recent >= floodLimit) {
      return { status: 'held', flag: 'spam', reason: repeated ? 'Tin nhắn lặp lại' : stretched ? 'Phát hiện ký tự kéo dài' : caps ? 'Tin nhắn viết toàn bộ bằng chữ hoa' : 'Người dùng gửi bình luận quá nhanh' };
    }
  }

  const words = settings.words || { enabled: false, action: 'hold', variants: true, list: [] };
  if (words.enabled && Array.isArray(words.list)) {
    const normalizedText = normalizeText(text);
    const compactText = normalizedText.replace(/[^a-z0-9]/g, '');
    const matched = words.list.find((word) => {
      const normalizedWord = normalizeText(word);
      if (!normalizedWord) return false;
      if (words.variants) {
        return normalizedText.includes(normalizedWord)
          || compactText.includes(normalizedWord.replace(/[^a-z0-9]/g, ''));
      }
      return text.toLowerCase().includes(word.toLowerCase());
    });
    if (matched) {
      if (words.action === 'hide') {
        const escaped = matched.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return {
          status: 'removed',
          flag: 'word',
          text: String(text).replace(new RegExp(escaped, 'gi'), '*'.repeat(matched.length)),
          reason: `Đã che từ bị chặn: "${matched}"`
        };
      }
      if (words.action === 'delete-ban') {
        return {
          status: 'removed',
          flag: 'word',
          reason: `Chứa từ bị chặn: "${matched}". Người gửi đã bị tạm chặn`,
          banName: name
        };
      }
      return {
        status: words.action === 'delete' ? 'removed' : 'held',
        flag: 'word',
        reason: `Chứa từ bị chặn: "${matched}"`
      };
    }
  }
  return { status: 'visible', flag: null, reason: '' };
}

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
  const message = `data: ${JSON.stringify({ ...state, serverNow: Date.now() })}\n\n`;
  for (const client of clients) client.write(message);
}

function saveState() {
  const directory = path.dirname(STATE_FILE);
  fs.mkdirSync(directory, { recursive: true });
  const temporary = `${STATE_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(state), 'utf8');
  fs.renameSync(temporary, STATE_FILE);
}

if (state) {
  state.stream.startedAt = STREAM_STARTED_AT;
  saveState();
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
      const pending = {
        ...comment,
        color: /^#[0-9a-f]{6}$/i.test(comment.color) ? comment.color : '#6974d8',
        role: 'viewer',
        ts: Number.isFinite(comment.ts) ? comment.ts : Date.now()
      };
      const result = classifyComment(pending);
      if (result.banName) {
        if (!state.settings.banned.some((user) => user.name === result.banName)) {
          state.settings.banned.push({ name: result.banName, at: Date.now() });
        }
      }
      state.comments.push({ ...pending, ...result, banName: undefined });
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
      state.stream = { ...state.stream, ...action.patch, startedAt: STREAM_STARTED_AT };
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
      state = {
        ...action.state,
        stream: { ...action.state.stream, startedAt: STREAM_STARTED_AT },
        version: version + 1
      };
      break;
    default:
      throw new Error('Thao tác không được hỗ trợ.');
  }
  if (action.type !== 'reset') state.version = version + 1;
}

function addBotComment() {
  if (!state) return;
  const pick = (items) => items[Math.floor(Math.random() * items.length)];
  const comment = {
    id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: pick(BOT_USERS),
    text: pick(BOT_LINES),
    color: pick(BOT_COLORS),
    role: 'viewer',
    ts: Date.now()
  };
  try {
    applyAction({ type: 'addComment', comment });
    saveState();
    broadcast();
  } catch (error) {
    console.error('Không thể tạo bình luận bot:', error);
  }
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
    sendJson(response, 200, state ? { ...state, serverNow: Date.now() } : null);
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
    if (state) response.write(`data: ${JSON.stringify({ ...state, serverNow: Date.now() })}\n\n`);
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
          state = {
            ...body.state,
            stream: { ...body.state.stream, startedAt: STREAM_STARTED_AT },
            version: 0
          };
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
      sendJson(response, 200, state ? { ...state, serverNow: Date.now() } : null);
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
const botComments = setInterval(addBotComment, 7000);

server.on('close', () => {
  clearInterval(heartbeat);
  clearInterval(botComments);
});
