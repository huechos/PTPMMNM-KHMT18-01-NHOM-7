/* Tiện ích DOM dùng chung. Luôn dùng textContent -> không bị chèn HTML từ bình luận (XSS). */
(function (global) {
  'use strict';
  const LiveTube = (global.LiveTube = global.LiveTube || {});

  /** h('div', {class:'a', onClick: fn}, 'text', childEl) */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([key, value]) => {
      if (value == null || value === false) return;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'style') el.style.cssText = value;
      else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
      else el.setAttribute(key, value === true ? '' : value);
    });
    kids.flat().forEach((kid) => {
      if (kid == null || kid === false) return;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    });
    return el;
  }

  let toastTimer;
  function toast(message) {
    let box = document.getElementById('toast');
    if (!box) {
      box = h('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' });
      document.body.append(box);
    }
    box.textContent = message;
    box.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('is-visible'), 2400);
  }

  /** 2406 -> "2,4 N" */
  function compact(n) {
    return n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' N' : String(n);
  }
  const full = (n) => new Intl.NumberFormat('vi-VN').format(n);
  const clock = (ts) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(ts);

  function elapsed(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const pad = (x) => String(x).padStart(2, '0');
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  }

  Object.assign(LiveTube, { h, toast, compact, full, clock, elapsed });
})(window);
