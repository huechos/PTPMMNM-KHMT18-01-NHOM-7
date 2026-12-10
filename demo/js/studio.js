/* Trang quản lý livestream (chủ kênh / Studio). */
(function () {
  'use strict';
  const { h, toast, full, compact, clock, elapsed, store } = LiveTube;
  const $ = (id) => document.getElementById(id);

  /* =============== Điều hướng giữa các mục =============== */
  const VIEWS = ['overview', 'chat', 'filters', 'banned'];
  function route() {
    const id = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${id}`));
    document.querySelectorAll('.studio-nav-item').forEach((a) => a.classList.toggle('active', a.dataset.view === id));
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* Menu tài khoản */
  const accountTrigger = document.querySelector('.account-trigger');
  const accountDropdown = document.querySelector('.account-dropdown');
  accountTrigger.addEventListener('click', () => {
    const open = accountDropdown.hidden;
    accountDropdown.hidden = !open;
    accountTrigger.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.account-menu')) {
      accountDropdown.hidden = true;
      accountTrigger.setAttribute('aria-expanded', 'false');
    }
  });
  $('account-profile').addEventListener('click', () => toast('Hồ sơ kênh Đi Đây Đó'));
  $('account-logout').addEventListener('click', () => toast('Tính năng đăng xuất đang ở chế độ demo'));

  /* =============== Tổng quan =============== */
  const countBy = (list, status) => list.filter((c) => c.status === status).length;

  function renderOverview(comments, stream) {
    const held = countBy(comments, 'held');
    $('stat-viewers').textContent = full(stream.viewers);
    $('stat-likes').textContent = full(stream.likes);
    $('stat-visible').textContent = full(countBy(comments, 'visible'));
    $('stat-held').textContent = full(held);
    $('stat-held-hint').textContent = held ? 'Cần bạn duyệt →' : 'Không có gì cần xử lý';
    $('stat-held-card').classList.toggle('has-held', held > 0);
    $('side-title').textContent = stream.title;
    $('elapsed').textContent = elapsed(store.now() - stream.startedAt);
  }

  const streamForm = $('stream-form');
  function fillStreamForm(stream) {
    // không ghi đè khi chủ kênh đang gõ dở
    if (streamForm.contains(document.activeElement)) return;
    $('field-title').value = stream.title;
    $('field-desc').value = stream.description;
  }
  streamForm.addEventListener('submit', (event) => {
    event.preventDefault();
    store.updateStream({ title: $('field-title').value.trim(), description: $('field-desc').value.trim() });
    toast('Đã cập nhật thông tin livestream');
  });

  /* =============== Trò chuyện / kiểm duyệt =============== */
  let activeTab = 'all';
  const search = $('message-search');
  const list = $('moderation-messages');

  const FLAGS = {
    link: { icon: '↗', label: 'Link lạ', cls: 'f-link' },
    spam: { icon: '⟳', label: 'Spam', cls: 'f-spam' },
    word: { icon: 'Aa', label: 'Từ ngữ', cls: 'f-word' }
  };

  function actionBtn(label, cls, onClick, title) {
    return h('button', { type: 'button', class: `row-btn ${cls || ''}`, title: title || label, onClick }, label);
  }

  function modRow(c, stream) {
    const isOwner = c.role === 'owner';
    const flag = c.flag && FLAGS[c.flag];
    const actions = [];
    if (c.status === 'held') {
      actions.push(actionBtn('✓ Duyệt', 'ok', () => { store.setStatus(c.id, 'visible'); toast('Đã duyệt – người xem sẽ thấy tin nhắn'); }));
      actions.push(actionBtn('Xoá', 'danger', () => store.setStatus(c.id, 'removed')));
    } else if (c.status === 'visible') {
      actions.push(actionBtn(stream.pinnedId === c.id ? 'Bỏ ghim' : '📌 Ghim', '', () => store.togglePin(c.id)));
      if (!isOwner) actions.push(actionBtn('Xoá', 'danger', () => store.setStatus(c.id, 'removed')));
    } else {
      actions.push(actionBtn('↺ Khôi phục', 'ok', () => store.setStatus(c.id, 'visible')));
    }
    if (!isOwner) {
      actions.push(store.isBanned(c.name)
        ? h('span', { class: 'row-tag' }, 'Đã chặn')
        : actionBtn('⊘ Chặn', 'danger-soft', () => { store.ban(c.name); toast(`Đã chặn ${c.name}`); }, `Chặn ${c.name} bình luận`));
    }

    return h('div', { class: `moderation-row st-${c.status}` },
      h('span', { class: 'moderation-avatar', style: `background:${c.color}`, text: c.name.charAt(0).toUpperCase() }),
      h('div', { class: 'moderation-copy' },
        h('div', { class: 'moderation-name-line' },
          h('span', { class: 'moderation-name', text: c.name }),
          isOwner && h('span', { class: 'badge-owner' }, 'Chủ kênh'),
          h('span', { class: 'moderation-time', text: clock(c.ts) }),
          flag && h('span', { class: `flag ${flag.cls}` }, `${flag.icon} ${flag.label}`),
          c.status === 'removed' && h('span', { class: 'row-tag' }, 'Đã xoá')
        ),
        h('div', { class: 'moderation-text', text: c.text }),
        c.reason && c.status !== 'visible' && h('div', { class: 'moderation-reason', text: `Lý do: ${c.reason}` })
      ),
      h('div', { class: 'moderation-actions' }, actions)
    );
  }

  function renderChat(comments, stream) {
    const counts = { all: comments.length - countBy(comments, 'removed'), held: countBy(comments, 'held'), removed: countBy(comments, 'removed') };
    $('tab-all').textContent = counts.all;
    $('tab-held').textContent = counts.held;
    $('tab-removed').textContent = counts.removed;
    const nav = $('nav-held');
    nav.hidden = !counts.held;
    nav.textContent = counts.held;

    const q = search.value.trim().toLocaleLowerCase('vi');
    const rows = comments
      .filter((c) => (activeTab === 'all' ? c.status !== 'removed' : c.status === activeTab))
      .filter((c) => !q || `${c.name} ${c.text}`.toLocaleLowerCase('vi').includes(q))
      .reverse();

    if (!rows.length) {
      const msg = q ? 'Không tìm thấy tin nhắn phù hợp.'
        : activeTab === 'held' ? 'Không có tin nhắn nào đang chờ xem xét. 🎉'
        : activeTab === 'removed' ? 'Chưa có tin nhắn nào bị xoá.' : 'Chưa có tin nhắn nào.';
      list.replaceChildren(h('div', { class: 'moderation-empty', text: msg }));
    } else {
      list.replaceChildren(...rows.map((c) => modRow(c, stream)));
    }

    const pinned = comments.find((c) => c.id === stream.pinnedId && c.status === 'visible');
    $('pinned-box').replaceChildren(pinned
      ? h('div', { class: 'pinned-card' },
          h('strong', { text: pinned.name }),
          h('p', { text: pinned.text }),
          actionBtn('Bỏ ghim', '', () => store.togglePin(pinned.id)))
      : h('p', { class: 'note', text: 'Chưa ghim tin nào. Chọn "📌 Ghim" ở một tin nhắn để hiện lên đầu khung chat của người xem.' }));
  }

  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
    activeTab = tab.dataset.tab;
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-active', t === tab));
    refresh();
  }));
  search.addEventListener('input', refresh);

  /* ----- công cụ demo: tạo bình luận mẫu (gắn nhãn thủ công, KHÔNG phải logic lọc) ----- */
  const rnd = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const NAMES = ['Thanh Tùng', 'Bảo Ngọc', 'Đức Anh', 'Phương Thảo', 'Hải Đăng', 'Khánh Vy'];
  const SAMPLES = {
    normal: () => ({ name: rnd(NAMES), text: rnd(['Mọi người ơi xem đã quá!', 'Cảnh này nhìn mãi không chán 😍', 'Chào anh chủ kênh nha 👋']) }),
    link: () => ({ name: `shop_${Math.floor(Math.random() * 900 + 100)}`, text: 'Giảm 90% hôm nay: http://ban-hang-gia-re.example/x?id=88', status: 'held', flag: 'link', reason: 'Chứa đường liên kết lạ: ban-hang-gia-re.example' }),
    spam: () => ({ name: `user${Math.floor(Math.random() * 9000 + 1000)}`, text: 'xem kênh mình xem kênh mình xem kênh mình xem kênh mình', status: 'held', flag: 'spam', reason: 'Tin nhắn lặp lại 4 lần' }),
    word: () => ({ name: `kiem_tien_${Math.floor(Math.random() * 90 + 10)}`, text: 'Kiếm tiền nhanh mỗi ngày, mua ngay khoá học này', status: 'held', flag: 'word', reason: 'Chứa từ bị chặn: "kiếm tiền nhanh", "mua ngay"' })
  };
  document.querySelectorAll('[data-demo]').forEach((btn) => btn.addEventListener('click', () => {
    store.addComment(SAMPLES[btn.dataset.demo]());
    if (btn.dataset.demo !== 'normal') toast('Đã thêm 1 tin nhắn vào mục "Chờ xem xét"');
  }));
  $('reset-demo').addEventListener('click', () => { if (confirm('Đặt lại toàn bộ dữ liệu mẫu?')) store.reset(); });

  /* =============== Bộ lọc =============== */
  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  function setPath(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => o[k], obj)[last] = value;
  }

  const SPAM_NOTES = {
    low: 'Chỉ giữ lại spam rất rõ ràng (lặp trên 5 lần). Ít chặn nhầm nhất.',
    medium: 'Cân bằng giữa chặn spam và tránh chặn nhầm (lặp từ 3 lần).',
    high: 'Chặt chẽ nhất (lặp từ 2 lần). Có thể chặn nhầm người xem bình thường.'
  };

  function renderChips(container, items, onRemove) {
    container.replaceChildren(...(items.length
      ? items.map((value, i) => h('span', { class: 'word-chip' }, value,
          h('button', { type: 'button', 'aria-label': `Xoá ${value}`, onClick: () => onRemove(i) }, '×')))
      : [h('span', { class: 'note', text: 'Chưa có mục nào.' })]));
  }

  function renderFilters() {
    const settings = store.getSettings();
    document.querySelectorAll('[data-path]').forEach((el) => {
      const value = getPath(settings, el.dataset.path);
      if (el.type === 'checkbox') el.checked = Boolean(value);
      else if (el.type === 'radio') el.checked = el.value === String(value);
      else el.value = value;
    });
    document.querySelectorAll('.filter-card').forEach((card) => {
      card.classList.toggle('is-off', !settings[card.dataset.card].enabled);
    });
    document.querySelectorAll('[data-show-when]').forEach((el) => {
      const [path, expected] = el.dataset.showWhen.split('=');
      el.hidden = String(getPath(settings, path)) !== expected;
    });
    $('spam-level-note').textContent = SPAM_NOTES[settings.spam.level];
    $('words-count').textContent = `${settings.words.list.length} từ`;

    renderChips($('chips-whitelist'), settings.link.whitelist, (i) => {
      const s = store.getSettings(); s.link.whitelist.splice(i, 1); saveFilterSettings(s);
    });
    renderChips($('chips-words'), settings.words.list, (i) => {
      const s = store.getSettings(); s.words.list.splice(i, 1); saveFilterSettings(s);
    });
  }

  document.querySelectorAll('[data-path]').forEach((el) => el.addEventListener('change', () => {
    const settings = store.getSettings();
    setPath(settings, el.dataset.path, el.type === 'checkbox' ? el.checked : el.value);
    saveFilterSettings(settings);
  }));

  let saveStatusTimer;
  function showSaveStatus(status) {
    const box = $('filter-save-status');
    clearTimeout(saveStatusTimer);
    box.classList.remove('is-saving', 'is-error');
    if (status === 'saving') {
      box.textContent = 'Đang lưu...';
      box.classList.add('is-saving');
    } else if (status === 'error') {
      box.textContent = 'Không lưu được · Thử lại';
      box.classList.add('is-error');
    } else {
      box.textContent = 'Đã lưu';
    }
  }

  function saveFilterSettings(settings) {
    showSaveStatus('saving');
    try {
      store.saveSettings(settings);
      saveStatusTimer = setTimeout(() => showSaveStatus('saved'), 350);
    } catch (error) {
      console.error('Không lưu được cấu hình bộ lọc:', error);
      showSaveStatus('error');
    }
  }

  $('filter-save-status').addEventListener('click', () => {
    if ($('filter-save-status').classList.contains('is-error')) saveFilterSettings(store.getSettings());
  });

  function bindAddForm(formId, getList, normalizeValue, errorId) {
    const form = $(formId);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = form.querySelector('input');
      const error = $(errorId);
      const value = normalizeValue(input.value);
      if (!value) {
        error.textContent = normalizeValue === normalizeDomain ? 'Vui lòng nhập một domain hợp lệ.' : 'Vui lòng nhập từ hoặc cụm từ.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      const settings = store.getSettings();
      const items = getList(settings);
      if (items.map((item) => item.toLocaleLowerCase('vi')).includes(value.toLocaleLowerCase('vi'))) {
        error.textContent = 'Mục này đã có trong danh sách.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      items.push(value);
      error.textContent = '';
      input.removeAttribute('aria-invalid');
      saveFilterSettings(settings);
      input.value = '';
    });
  }

  function normalizeDomain(raw) {
    let value = String(raw || '').trim().toLocaleLowerCase('vi');
    value = value.replace(/^(?:https?:\/\/)?(?:www\.)?/, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
    if (!value || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value)) return '';
    return value;
  }

  bindAddForm('form-whitelist', (s) => s.link.whitelist, normalizeDomain, 'whitelist-error');
  bindAddForm('form-words', (s) => s.words.list, (raw) => String(raw || '').trim().replace(/\s+/g, ' '), 'words-error');

  /* =============== Người dùng bị chặn =============== */
  function renderBanned() {
    const banned = store.getSettings().banned;
    const box = $('banned-list');
    if (!banned.length) {
      box.replaceChildren(h('div', { class: 'moderation-empty', text: 'Chưa chặn ai. Bạn có thể chặn người dùng từ mục "Trò chuyện trực tiếp".' }));
      return;
    }
    box.replaceChildren(...banned.map((b) => h('div', { class: 'banned-row' },
      h('span', { class: 'moderation-avatar', style: 'background:#9aa0a6', text: b.name.charAt(0).toUpperCase() }),
      h('div', { class: 'moderation-copy' }, h('span', { class: 'moderation-name', text: b.name }), h('div', { class: 'moderation-time', text: `Chặn lúc ${clock(b.at)}` })),
      actionBtn('Bỏ chặn', 'ok', () => { store.unban(b.name); toast(`Đã bỏ chặn ${b.name}`); })
    )));
  }

  /* =============== Khởi động =============== */
  function refresh() {
    const comments = store.getComments();
    const stream = store.getStream();
    renderOverview(comments, stream);
    fillStreamForm(stream);
    renderChat(comments, stream);
    renderFilters();
    renderBanned();
  }
  store.onChange(refresh);
  setInterval(() => { $('elapsed').textContent = elapsed(store.now() - store.getStream().startedAt); }, 1000);
  route();
  refresh();
})();
