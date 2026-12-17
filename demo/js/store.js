/*
 * LiveTube – lớp dữ liệu của bản DEMO frontend + server.
 * Store này đồng bộ API/SSE và dùng localStorage làm cache khi chạy ngoại tuyến.
 *
 * Khi chạy qua server, localStorage là cache còn API/SSE đồng bộ giữa các máy.
 * Mở trực tiếp bằng file vẫn dùng localStorage để chạy bản demo ngoại tuyến.
 * Các trang dùng chung API LiveTube.store.
 *
 * Mô hình bình luận:
 *   { id, name, text, ts, color, role: 'viewer'|'owner',
 *     status: 'visible' | 'held' | 'removed',
 *     flag:   null | 'link' | 'spam' | 'word',   // lý do bình luận bị giữ lại
 *     reason: string }
 */
(function (global) {
  'use strict';
  const LiveTube = (global.LiveTube = global.LiveTube || {});

  const KEYS = {
    comments: 'livetube.comments.v2',
    stream: 'livetube.stream.v2',
    settings: 'livetube.settings.v2'
  };
  const MAX_COMMENTS = 200;
  const COLORS = ['#e48b68', '#547dc2', '#8b66b2', '#4d9b81', '#cb718e', '#be9851', '#6974d8', '#d1665f'];

  const VIEWER = { name: '', color: '#6974d8' };
  try {
    VIEWER.name = localStorage.getItem('livetube.viewerName') || '';
  } catch (error) {
    console.error('Không đọc được tên người xem đã lưu:', error);
  }
  const OWNER = { name: 'Đi Đây Đó', color: '#d93025' };

  const defaultSettings = () => ({
    link: {
      enabled: true,
      mode: 'whitelist', // 'all' = giữ mọi link | 'whitelist' = chỉ cho phép domain tin cậy
      whitelist: ['youtube.com', 'youtu.be'],
      rules: { shortened: true, obfuscated: true }
    },
    spam: {
      enabled: true,
      level: 'medium', // low | medium | high
      rules: { repeated: true, stretched: true, caps: true, flood: false }
    },
    words: {
      enabled: true,
      action: 'hold', // hold = giữ lại chờ duyệt | hide = ẩn luôn
      variants: true,
      list: ['lừa đảo', 'kiếm tiền nhanh', 'mua ngay', 'cá độ']
    },
    banned: []
  });

  function seedStream() {
    return {
      title: 'Chạm mây Fansipan ☁️ Cùng ngắm hoàng hôn trên nóc nhà Đông Dương!',
      description: 'Cùng tụi mình ngắm biển mây và hoàng hôn tại đỉnh Fansipan nhé! 💛 #Fansipan #DuLichVietNam',
      startedAt: Date.now() - 38 * 60000,
      viewers: 1284,
      likes: 2406,
      viewerLiked: false,
      subscribed: false,
      pinnedId: null
    };
  }

  function seedComments() {
    const now = Date.now();
    const rows = [
      ['Đi Đây Đó', 'Chào cả nhà! Mình đang ở đỉnh Fansipan, nhiệt độ khoảng 9 độ nha 🥶', 'owner', 'visible', null, '', 600],
      ['Thuỳ Linh', 'Biển mây đẹp quá trời ơi 😭', 'viewer', 'visible', null, '', 540],
      ['Hoàng Nam', 'Đang xem từ Đà Nẵng nè, chào mọi người 👋', 'viewer', 'visible', null, '', 480],
      ['Mèo Mun', 'Cho mình xin tên bài nhạc đang phát với ạ', 'viewer', 'visible', null, '', 420],
      ['Quốc Bảo', 'Hoàng hôn nhìn từ đây chắc đỉnh lắm!', 'viewer', 'visible', null, '', 360],
      ['Sale24h', 'KIẾM TIỀN NHANH tại nhà, vào ngay http://kiem-tien-nhanh.example/ref=123', 'viewer', 'held', 'link', 'Chứa đường liên kết lạ: kiem-tien-nhanh.example', 330],
      ['An Nhiên', 'Cả nhà nhớ mặc ấm nha trên đó lạnh lắm á 🧣', 'viewer', 'visible', null, '', 300],
      ['user8812', 'hay quá hay quá hay quá hay quá hay quá hay quá hay quá', 'viewer', 'held', 'spam', 'Tin nhắn lặp lại 7 lần', 240],
      ['Minh Khoa', 'Việt Nam mình đẹp thật sự ❤️', 'viewer', 'visible', null, '', 180],
      ['BetVN88', 'Cá độ uy tín, nạp 100k tặng 200k, ib zalo 09xx xxx xxx', 'viewer', 'held', 'word', 'Chứa từ bị chặn: "cá độ"', 120],
      ['Gia Hân', 'Mai bạn có livestream nữa không ạ?', 'viewer', 'visible', null, '', 60]
    ];
    return rows.map(([name, text, role, status, flag, reason, ago], i) => ({
      id: `seed-${i + 1}`,
      name,
      text,
      role,
      status,
      flag,
      reason,
      ts: now - ago * 1000,
      color: role === 'owner' ? OWNER.color : COLORS[i % COLORS.length]
    }));
  }

  const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 'cutt.ly', 't.co', 'goo.gl', 'is.gd', 'rebrand.ly']);

  function normalizeText(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/0/g, 'o')
      .replace(/[1!|]/g, 'i')
      .replace(/3/g, 'e')
      .replace(/4/g, 'a')
      .replace(/5/g, 's')
      .replace(/7/g, 't')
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
      const domain = candidate
        .replace(/^hxxp:/i, 'http:')
        .replace(/^https?:\/\//i, '')
        .replace(/^www\./i, '')
        .split(/[/:?#]/)[0]
        .toLowerCase();
      if (domain) domains.add(domain);
    });
    return [...domains];
  }

  function hasObfuscatedLink(text) {
    const lower = String(text).toLowerCase();
    return /hxxps?:\/\//i.test(lower)
      || /(?:\b[a-z0-9-]+\s*(?:\[dot\]|\(dot\)|dot|cham|chấm)\s*[a-z]{2,}\b)/iu.test(lower)
      || /(?:[a-z0-9-]+\s*[._]\s*[a-z]{2,})/i.test(lower);
  }

  function classifyComment(name, text, role = 'viewer') {
    if (role === 'owner') return { status: 'visible', flag: null, reason: '' };
    const settings = store.getSettings();
    if (settings.banned.some((user) => user.name === name)) {
      return { status: 'removed', flag: null, reason: 'Người dùng đã bị chủ kênh chặn' };
    }

    const link = settings.link;
    if (link.enabled) {
      const domains = extractDomains(text);
      const shortened = domains.some((domain) => SHORTENERS.has(domain));
      const offDomain = domains.some((domain) =>
        !link.whitelist.some((trusted) => domain === trusted || domain.endsWith(`.${trusted}`)));
      if ((link.mode === 'whitelist' && domains.length && offDomain)
        || (link.mode === 'all' && domains.length)
        || (link.rules.shortened && shortened)
        || (link.rules.obfuscated && hasObfuscatedLink(text))) {
        return {
          status: 'held',
          flag: 'link',
          reason: `Chứa đường liên kết không phù hợp${domains.length ? `: ${domains.join(', ')}` : ''}`
        };
      }
    }

    const spam = settings.spam;
    if (spam.enabled) {
      const normalized = normalizeText(text);
      const core = normalized.replace(/[^a-z0-9]/g, '');
      const comments = store.getComments();
      const threshold = spam.level === 'low' ? 5 : spam.level === 'high' ? 2 : 3;
      const repeated = spam.rules.repeated
        && comments.filter((item) => item.name === name
          && normalizeText(item.text).replace(/[^a-z0-9]/g, '') === core).length >= threshold;
      const stretched = spam.rules.stretched
        && /([a-z])\1{5,}/i.test(normalized);
      const letters = text.replace(/[^a-zA-ZÀ-ỹ]/g, '');
      const caps = spam.rules.caps
        && letters.length >= 12
        && (letters.match(/[A-ZÀ-Ỵ]/g) || []).length / letters.length >= 0.85;
      const now = Date.now();
      const recent = spam.rules.flood
        ? comments.filter((item) => item.name === name && now - item.ts >= 0 && now - item.ts <= 10000).length
        : 0;
      const floodLimit = spam.level === 'high' ? 3 : spam.level === 'medium' ? 5 : 7;
      if (repeated || stretched || caps || recent >= floodLimit) {
        return {
          status: 'held',
          flag: 'spam',
          reason: repeated ? 'Tin nhắn lặp lại'
            : stretched ? 'Phát hiện ký tự kéo dài'
              : caps ? 'Tin nhắn viết toàn bộ bằng chữ hoa'
                : 'Người dùng gửi bình luận quá nhanh'
        };
      }
    }

    const words = settings.words;
    if (words.enabled) {
      const normalizedText = normalizeText(text);
      const compactText = normalizedText.replace(/[^a-z0-9]/g, '');
      const matched = words.list.find((word) => {
        const normalizedWord = normalizeText(word);
        if (!normalizedWord) return false;
        return words.variants
          ? normalizedText.includes(normalizedWord)
            || compactText.includes(normalizedWord.replace(/[^a-z0-9]/g, ''))
          : text.toLocaleLowerCase('vi').includes(word.toLocaleLowerCase('vi'));
      });
      if (matched) {
        if (words.action === 'hide') {
          const redacted = String(text).replace(new RegExp(matched.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '*'.repeat(matched.length));
          return {
            status: 'removed',
            flag: 'word',
            reason: `Đã che từ bị chặn: "${matched}"`,
            text: redacted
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

  /* ---------- đọc / ghi localStorage ---------- */
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (error) {
      console.error('Không đọc được dữ liệu demo:', error);
    }
    const value = fallback();
    write(key, value, false);
    return value;
  }
  function write(key, value, notify = true) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error('Không ghi được dữ liệu demo:', error);
    }
    if (notify) emit();
  }

  /* ---------- sự kiện thay đổi (cùng tab + tab khác) ---------- */
  const listeners = new Set();
  function emit() { listeners.forEach((fn) => fn()); }
  global.addEventListener('storage', (event) => {
    if (!event.key || event.key.startsWith('livetube.')) emit();
  });

  const remoteEnabled = location.protocol === 'http:' || location.protocol === 'https:';
  let remoteReady = Promise.resolve();
  let remoteVersion = -1;
  let serverTimeOffset = 0;

  function applyRemoteState(state) {
    if (!state) return;
    if (Number.isFinite(state.serverNow)) serverTimeOffset = state.serverNow - Date.now();
    if (Number.isInteger(state.version) && state.version < remoteVersion) return;
    if (Number.isInteger(state.version)) remoteVersion = state.version;
    localStorage.setItem(KEYS.comments, JSON.stringify(state.comments));
    localStorage.setItem(KEYS.stream, JSON.stringify(state.stream));
    localStorage.setItem(KEYS.settings, JSON.stringify(state.settings));
    emit();
  }

  async function postAction(action) {
    if (!remoteEnabled) return;
    try {
      await remoteReady;
      const response = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Máy chủ từ chối thao tác.');
      applyRemoteState(result);
    } catch (error) {
      console.error('Không đồng bộ được với máy chủ:', error);
      LiveTube.toast('Không thể đồng bộ với máy chủ livestream.');
    }
  }

  /* ---------- API ---------- */
  const store = {
    VIEWER, OWNER, COLORS, isRemote: remoteEnabled,
    now() { return Date.now() + serverTimeOffset; },

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    setViewerName(name) {
      const normalized = String(name).trim();
      if (!normalized || normalized.length > 40) return false;
      VIEWER.name = normalized;
      try {
        localStorage.setItem('livetube.viewerName', normalized);
      } catch (error) {
        console.error('Không lưu được tên người xem:', error);
      }
      emit();
      return true;
    },

    /* bình luận */
    getComments() { return read(KEYS.comments, seedComments); },
    addComment({ name, text, color, role = 'viewer', status = 'visible', flag = null, reason = '' }) {
      const result = classifyComment(name, text, role);
      const comment = {
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        text: result.text || text,
        role,
        status: role === 'owner' ? 'visible' : result.status,
        flag: role === 'owner' ? null : result.flag,
        reason: role === 'owner' ? '' : result.reason,
        ts: Date.now(),
        color: color || COLORS[Math.floor(Math.random() * COLORS.length)]
      };
      if (result.banName) this.ban(result.banName);
      write(KEYS.comments, this.getComments().concat(comment).slice(-MAX_COMMENTS));
      postAction({ type: 'addComment', comment, demo: remoteEnabled && status === 'held' });
      return comment;
    },
    setStatus(id, status) {
      const list = this.getComments().map((c) => (c.id === id ? { ...c, status } : c));
      write(KEYS.comments, list);
      postAction({ type: 'setStatus', id, status });
      if (status !== 'visible' && this.getStream().pinnedId === id) this.updateStream({ pinnedId: null });
    },

    /* thông tin livestream, like, đăng ký, ghim */
    getStream() { return read(KEYS.stream, seedStream); },
    updateStream(patch) {
      write(KEYS.stream, { ...this.getStream(), ...patch });
      postAction({ type: 'updateStream', patch });
    },
    toggleLike() {
      const s = this.getStream();
      write(KEYS.stream, { ...s, viewerLiked: !s.viewerLiked, likes: s.likes + (s.viewerLiked ? -1 : 1) });
      postAction({ type: 'toggleLike' });
    },
    toggleSubscribe() {
      const s = this.getStream();
      write(KEYS.stream, { ...s, subscribed: !s.subscribed });
      postAction({ type: 'toggleSubscribe' });
    },
    togglePin(id) {
      const s = this.getStream();
      write(KEYS.stream, { ...s, pinnedId: s.pinnedId === id ? null : id });
      postAction({ type: 'togglePin', id });
    },

    /* cấu hình bộ lọc link, spam và từ ngữ */
    getSettings() {
      const saved = read(KEYS.settings, defaultSettings);
      const base = defaultSettings();
      return {
        link: { ...base.link, ...saved.link, rules: { ...base.link.rules, ...(saved.link || {}).rules } },
        spam: { ...base.spam, ...saved.spam, rules: { ...base.spam.rules, ...(saved.spam || {}).rules } },
        words: { ...base.words, ...saved.words },
        banned: saved.banned || []
      };
    },
    saveSettings(settings) {
      write(KEYS.settings, settings);
      postAction({ type: 'saveSettings', settings });
    },

    /* người dùng bị chặn */
    isBanned(name) { return this.getSettings().banned.some((b) => b.name === name); },
    ban(name) {
      const settings = this.getSettings();
      if (!settings.banned.some((b) => b.name === name)) settings.banned.push({ name, at: Date.now() });
      write(KEYS.settings, settings, false);
      write(KEYS.comments, this.getComments().map((c) => (c.name === name ? { ...c, status: 'removed' } : c)));
      postAction({ type: 'ban', name });
    },
    unban(name) {
      const settings = this.getSettings();
      settings.banned = settings.banned.filter((b) => b.name !== name);
      write(KEYS.settings, settings);
      postAction({ type: 'unban', name });
    },

    reset() {
      Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
      emit();
      if (remoteEnabled) postAction({
        type: 'reset',
        state: { comments: seedComments(), stream: seedStream(), settings: defaultSettings() }
      });
    }
  };

  LiveTube.store = store;

  if (remoteEnabled) {
    const initialState = () => ({
      comments: read(KEYS.comments, seedComments),
      stream: read(KEYS.stream, seedStream),
      settings: store.getSettings()
    });
    remoteReady = fetch('/api/state')
      .then((response) => {
        if (!response.ok) throw new Error(`Máy chủ trả về ${response.status}.`);
        return response.json();
      })
      .then(async (state) => {
        if (state) {
          applyRemoteState(state);
          return;
        }
        const response = await fetch('/api/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: initialState() })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Không thể khởi tạo dữ liệu livestream.');
        applyRemoteState(result);
      })
      .catch((error) => {
        console.error('Không kết nối được máy chủ livestream:', error);
        LiveTube.toast('Không kết nối được máy chủ. Hãy kiểm tra server và tải lại trang.');
        throw error;
      });
    remoteReady.catch(() => {});

    const events = new EventSource('/api/events');
    events.addEventListener('message', (event) => {
      try {
        applyRemoteState(JSON.parse(event.data));
      } catch (error) {
        console.error('Không đọc được dữ liệu livestream nhận từ máy chủ:', error);
      }
    });
    events.addEventListener('error', () => {
      LiveTube.toast('Mất kết nối thời gian thực; đang thử kết nối lại…');
    });
  }
})(window);
