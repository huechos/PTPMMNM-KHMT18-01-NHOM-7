/*
 * LiveTube – lớp dữ liệu của bản DEMO (PHẦN 1 – frontend).
 *
 * Hiện dữ liệu lưu trong localStorage và đồng bộ giữa các tab cùng trình duyệt
 * (viewer <-> studio). Mọi thao tác đều đi qua đối tượng LiveTube.store nên
 * Ở PHẦN 2 chỉ cần thay phần ruột của các hàm này bằng fetch() / WebSocket
 * gọi backend, còn viewer.js và studio.js giữ nguyên.
 *
 * Mô hình bình luận:
 *   { id, name, text, ts, color, role: 'viewer'|'owner',
 *     status: 'visible' | 'held' | 'removed',
 *     flag:   null | 'link' | 'spam' | 'word',   // lý do bị giữ lại (do bộ lọc – phần 2)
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

  const VIEWER = { name: 'Minh Anh', color: '#6974d8' };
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

  /* ---------- API ---------- */
  const store = {
    VIEWER, OWNER, COLORS,

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /* bình luận */
    getComments() { return read(KEYS.comments, seedComments); },
    addComment({ name, text, color, role = 'viewer', status = 'visible', flag = null, reason = '' }) {
      const comment = {
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name, text, role, status, flag, reason,
        ts: Date.now(),
        color: color || COLORS[Math.floor(Math.random() * COLORS.length)]
      };
      write(KEYS.comments, this.getComments().concat(comment).slice(-MAX_COMMENTS));
      return comment;
    },
    setStatus(id, status) {
      const list = this.getComments().map((c) => (c.id === id ? { ...c, status } : c));
      write(KEYS.comments, list);
      if (status !== 'visible' && this.getStream().pinnedId === id) this.updateStream({ pinnedId: null });
    },

    /* thông tin livestream, like, đăng ký, ghim */
    getStream() { return read(KEYS.stream, seedStream); },
    updateStream(patch) { write(KEYS.stream, { ...this.getStream(), ...patch }); },
    toggleLike() {
      const s = this.getStream();
      this.updateStream({ viewerLiked: !s.viewerLiked, likes: s.likes + (s.viewerLiked ? -1 : 1) });
    },
    togglePin(id) {
      const s = this.getStream();
      this.updateStream({ pinnedId: s.pinnedId === id ? null : id });
    },

    /* cấu hình bộ lọc (chỉ lưu – chưa áp dụng, xem docs/FILTER-DESIGN.md) */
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
    saveSettings(settings) { write(KEYS.settings, settings); },

    /* người dùng bị chặn */
    isBanned(name) { return this.getSettings().banned.some((b) => b.name === name); },
    ban(name) {
      const settings = this.getSettings();
      if (!settings.banned.some((b) => b.name === name)) settings.banned.push({ name, at: Date.now() });
      write(KEYS.settings, settings, false);
      write(KEYS.comments, this.getComments().map((c) => (c.name === name ? { ...c, status: 'removed' } : c)));
    },
    unban(name) {
      const settings = this.getSettings();
      settings.banned = settings.banned.filter((b) => b.name !== name);
      this.saveSettings(settings);
    },

    reset() {
      Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
      emit();
    }
  };

  LiveTube.store = store;
})(window);
