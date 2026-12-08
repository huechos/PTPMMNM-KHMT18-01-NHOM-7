/* Trang xem livestream (người xem). */
(function () {
  'use strict';
  const { h, toast, compact, full, clock, store } = LiveTube;
  const $ = (id) => document.getElementById(id);

  const messagesEl = $('messages');
  const form = $('comment-form');
  const input = $('comment-input');
  const viewerName = $('viewer-name');
  const jump = $('jump-latest');
  const VISIBLE_LIMIT = 120;

  if (store.isRemote) {
    fetch('/api/session')
      .then((response) => {
        if (!response.ok) throw new Error(`Máy chủ trả về ${response.status}.`);
        return response.json();
      })
      .then((session) => {
        if (session.isOwner) $('manage-channel-link').hidden = false;
      })
      .catch((error) => console.error('Không xác định được quyền quản lý kênh:', error));
  }

  function renderViewerName() {
    const initial = store.VIEWER.name.charAt(0).toUpperCase() || '?';
    $('composer-avatar').textContent = initial;
    $('viewer-avatar').textContent = initial;
  }
  viewerName.value = store.VIEWER.name;
  renderViewerName();
  viewerName.addEventListener('change', () => {
    const name = viewerName.value.trim();
    if (!name) return;
    if (!store.setViewerName(name)) {
      toast('Tên hiển thị phải có từ 1 đến 40 ký tự.');
      return;
    }
    viewerName.value = store.VIEWER.name;
    renderViewerName();
  });

  /* ---------- chat ---------- */
  const seen = new Set(); // id đã vẽ – chỉ tin mới mới có hiệu ứng xuất hiện
  function messageRow(c) {
    const isOwner = c.role === 'owner';
    const isNew = seen.size > 0 && !seen.has(c.id);
    seen.add(c.id);
    return h('div', { class: 'message' + (isOwner ? ' is-owner' : '') + (isNew ? ' is-new' : '') },
      h('span', { class: 'message-avatar', style: `background:${c.color}`, text: c.name.charAt(0).toUpperCase() }),
      h('div', { class: 'message-body' },
        h('span', { class: 'message-name', text: c.name }),
        isOwner && h('span', { class: 'badge-owner', title: 'Chủ kênh' }, '✓ Chủ kênh'),
        h('span', { class: 'message-time', text: clock(c.ts) }),
        h('div', { class: 'message-text', text: c.text })
      )
    );
  }

  const nearBottom = () => messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 80;

  function renderChat() {
    const stick = nearBottom();
    // Chỉ hiện bình luận đã được duyệt. 'held' / 'removed' do trang Studio quyết định.
    const visible = store.getComments().filter((c) => c.status === 'visible').slice(-VISIBLE_LIMIT);
    messagesEl.replaceChildren(...visible.map(messageRow));
    $('chat-count').textContent = full(visible.length);
    if (stick) { messagesEl.scrollTop = messagesEl.scrollHeight; jump.hidden = true; }
    else jump.hidden = false;
  }

  jump.addEventListener('click', () => { messagesEl.scrollTop = messagesEl.scrollHeight; jump.hidden = true; });
  messagesEl.addEventListener('scroll', () => { if (nearBottom()) jump.hidden = true; });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const name = viewerName.value.trim();
    if (!name) {
      toast('Hãy nhập tên hiển thị trước khi bình luận.');
      viewerName.focus();
      return;
    }
    if (!store.setViewerName(name)) {
      toast('Tên hiển thị phải có từ 1 đến 40 ký tự.');
      viewerName.focus();
      return;
    }
    viewerName.value = store.VIEWER.name;
    renderViewerName();
    if (store.isBanned(name)) {
      toast('Bạn đã bị chủ kênh chặn bình luận.');
      return;
    }
    const comment = store.addComment({ name, color: store.VIEWER.color, text });
    if (comment.status === 'held') toast('Bình luận đã được giữ lại để chủ kênh xem xét.');
    else if (comment.status === 'removed') toast('Bình luận không phù hợp đã được ẩn.');
    input.value = '';
    updateCharCount();
    messagesEl.scrollTop = messagesEl.scrollHeight;
  });

  /* ---------- emoji + đếm ký tự ---------- */
  const tray = $('emoji-tray');
  ['😀', '😍', '😂', '🥰', '👏', '🔥', '❤️', '👍', '🎉', '☁️'].forEach((emoji) => {
    tray.append(h('button', { type: 'button', text: emoji, 'aria-label': `Chèn ${emoji}`, onClick: () => {
      if (input.value.length < input.maxLength) input.value += emoji;
      input.focus();
      updateCharCount();
    } }));
  });
  $('emoji-toggle').addEventListener('click', () => { tray.hidden = !tray.hidden; });
  function updateCharCount() { $('char-count').textContent = `${input.value.length}/${input.maxLength}`; }
  input.addEventListener('input', updateCharCount);

  /* ---------- thông tin livestream, like, đăng ký, ghim ---------- */
  const heartsEl = $('hearts');
  function floatHeart() {
    const heart = h('span', { class: 'heart', text: '♥', style: `right:${14 + Math.random() * 40}px;animation-duration:${1.6 + Math.random()}s` });
    heartsEl.append(heart);
    setTimeout(() => heart.remove(), 2800);
  }

  function renderStream() {
    const s = store.getStream();
    $('stream-title').textContent = s.title;
    document.title = `${s.title} – LiveTube`;
    $('stream-description').textContent = s.description;
    $('player-viewers').textContent = full(s.viewers);
    $('viewer-line').textContent = `${full(s.viewers)} người đang xem`;

    $('like-count').textContent = compact(s.likes);
    const like = $('like-button');
    like.classList.toggle('is-active', s.viewerLiked);
    like.setAttribute('aria-pressed', String(s.viewerLiked));
    like.querySelector('.like-icon').textContent = s.viewerLiked ? '♥' : '♡';

    const sub = $('subscribe-button');
    sub.classList.toggle('subscribed', s.subscribed);
    sub.textContent = s.subscribed ? 'Đã đăng ký ✓' : 'Đăng ký';
    $('subscriber-count').textContent = s.subscribed ? '128 N người đăng ký (+1)' : '128 N người đăng ký';

    const pinned = store.getComments().find((c) => c.id === s.pinnedId && c.status === 'visible');
    $('pinned').hidden = !pinned;
    if (pinned) $('pinned-text').textContent = `${pinned.name}: ${pinned.text}`;
    tickStarted();
  }

  function tickStarted() {
    const mins = Math.max(1, Math.round((Date.now() - store.getStream().startedAt) / 60000));
    $('started-line').textContent = mins < 60
      ? `Đã phát trực tiếp ${mins} phút trước`
      : `Đã phát trực tiếp ${Math.floor(mins / 60)} giờ ${mins % 60} phút trước`;
  }

  $('like-button').addEventListener('click', () => {
    const wasLiked = store.getStream().viewerLiked;
    store.toggleLike();
    if (!wasLiked) for (let i = 0; i < 5; i++) setTimeout(floatHeart, i * 120);
  });
  $('dislike-button').addEventListener('click', (event) => {
    const btn = event.currentTarget;
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-active', on);
  });
  $('subscribe-button').addEventListener('click', () => store.toggleSubscribe());
  $('share-button').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); toast('Đã sao chép liên kết livestream'); }
    catch { toast('Không thể sao chép liên kết trên trình duyệt này'); }
  });

  /* ---------- người xem giả lập để demo trông "live" ---------- */
  const botUsers = ['Thanh Tùng', 'Bảo Ngọc', 'Đức Anh', 'Phương Thảo', 'Hải Đăng', 'Khánh Vy', 'Trung Kiên', 'Lan Chi'];
  const botLines = [
    'Cảnh đẹp quá anh ơi!', 'Lần đầu mình xem live ở Sa Pa, mê quá 😍', 'Âm thanh rõ lắm ạ', 'Chào từ Hà Nội 👋',
    'Ở trên đó gió lớn không anh?', 'Chúc anh chuyến đi vui vẻ ❤️', 'Camera nét ghê, anh dùng máy gì vậy?',
    'Đã đăng ký kênh rồi nha!', 'Mây trôi đẹp như tranh luôn 🌄', 'Mai anh đi Y Tý hả?'
  ];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  if (!store.isRemote) {
    setInterval(() => {
      if (document.hidden) return;
      store.addComment({ name: pick(botUsers), text: pick(botLines) });
    }, 7000);
  }

  /* ---------- khởi động ---------- */
  store.onChange(() => { renderStream(); renderChat(); });
  renderStream();
  renderChat();
  messagesEl.scrollTop = messagesEl.scrollHeight;
  setInterval(tickStarted, 30000);
})();
