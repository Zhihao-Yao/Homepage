(() => {
  const get = id => document.getElementById(id);
  const dialog = get('visitors');
  const map = get('visit-map');
  const viewport = get('visit-viewport');
  const plus = get('visit-plus');
  const minus = get('visit-minus');
  let zoom = 1, drag = null;
  const tip = get('visit-tip');
  const detect = get('visit-detect');
  const pin = get('visit-pin');
  const status = get('visit-status');
  const regions = new Map();
  let labels, names, country, active, pending;
  let counts = new Map();

  function translate() {
    labels = isChinese ? {
      title: '你从哪里来？', close: '关闭', detect: '留下我的足迹',
      pin: '确认留下足迹', detected: '你可能来自',
      note: '地图根据 IP 识别国家或地区，每个 IP 只能留下一次足迹。',
      duplicate: '这个 IP 已经留下足迹啦，感谢相遇 ✓',
      saved: '谢谢你来访！', unavailable: '无法识别国家或地区，请重试。',
      loading: '正在加载地图…', error: '加载失败，请重新打开地图。', failed: '保存失败，请重新识别后再试。'
    } : {
      title: 'Where are you visiting from?', close: 'Close', detect: 'Leave my footprint',
      pin: 'Confirm footprint', detected: 'Looks like you’re visiting from',
      note: 'The map uses your IP to estimate your country or region and allows one footprint per IP.',
      duplicate: 'There’s already a pin from this IP. Glad you stopped by! ✓',
      saved: 'Thanks for visiting!', unavailable: 'Couldn’t detect your country or region. Please try again.',
      loading: 'Loading pins…', error: 'Couldn’t load pins. Reopen the map to retry.', failed: 'Couldn’t save. Please detect your location again.'
    };
    names = new Intl.DisplayNames(isChinese ? 'zh-CN' : 'en', { type: 'region' });
    get('visit-title').textContent = get('visit-open').textContent = labels.title;
    get('visit-close').setAttribute('aria-label', labels.close);
    plus.setAttribute('aria-label', isChinese ? '放大地图' : 'Zoom in');
    minus.setAttribute('aria-label', isChinese ? '缩小地图' : 'Zoom out');
    get('visit-note').textContent = labels.note;
    detect.textContent = labels.detect;
    pin.textContent = labels.pin;
  }
  translate();
  languageToggle.addEventListener('click', translate);

  function hideTip() {
    active?.classList.remove('active');
    active = null;
    tip.hidden = true;
  }
  function showTip(event) {
    if (event.pointerType !== 'mouse' || drag) return;
    const path = event.target;
    hideTip();
    if (!path.dataset.code) return;
    active = path;
    path.classList.add('active');
    tip.textContent = path.getAttribute('aria-label');
    tip.hidden = false;
    const box = viewport.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    tip.style.left = Math.max(0, Math.min(x - tip.offsetWidth / 2, box.width - tip.offsetWidth)) + 'px';
    tip.style.top = (y > tip.offsetHeight + 10 ? y - tip.offsetHeight - 10 : y + 10) + 'px';
  }
  map.addEventListener('pointerover', showTip);
  map.addEventListener('pointerleave', hideTip);
  viewport.addEventListener('scroll', hideTip);

  function setZoom(next) {
    hideTip();
    const ratio = next / zoom;
    const x = viewport.clientWidth / 2;
    const y = viewport.clientHeight / 2;
    const left = (viewport.scrollLeft + x) * ratio - x;
    const top = (viewport.scrollTop + y) * ratio - y;
    zoom = next;
    map.style.width = zoom * 100 + '%';
    map.classList.toggle('zoomed', zoom > 1);
    viewport.scrollTo(left, top);
    minus.disabled = zoom === 1;
    plus.disabled = zoom === 8;
  }
  plus.onclick = () => setZoom(zoom * 2);
  minus.onclick = () => setZoom(zoom / 2);

  // Touchscreens use native scrolling. Mouse users can drag the enlarged map.
  map.addEventListener('pointerdown', e => {
    if (zoom === 1 || e.pointerType !== 'mouse' || e.button !== 0) return;
    hideTip();
    drag = { x: e.clientX + viewport.scrollLeft, y: e.clientY + viewport.scrollTop };
    map.setPointerCapture(e.pointerId);
  });
  map.addEventListener('pointermove', e => {
    if (drag && map.hasPointerCapture(e.pointerId)) {
      viewport.scrollTo(drag.x - e.clientX, drag.y - e.clientY);
    }
  });
  map.addEventListener('lostpointercapture', () => { drag = null; });

  function draw() {
    if (!regions.size) {
      for (const [code, d] of Object.entries(visitorPaths)) {
        const path = document.createElementNS(map.namespaceURI, 'path');
        path.setAttribute('d', d);
        map.append(path);
        if (!code) continue;
        path.dataset.code = code;
        regions.set(code, path);
      }
    }
    hideTip();
    for (const [code, path] of regions) {
      const n = counts.get(code) || 0;
      path.classList.toggle('visited', n > 0);
      path.setAttribute('aria-label', names.of(code) + (isChinese ? ' · ' + n + ' 次标记' : ' · ' + n + (n === 1 ? ' pin' : ' pins')));
    }
  }

  // Closing the dialog invalidates a pending lookup or response.
  async function request(route, body, message, error, receive) {
    if (pending) return;
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(), 10000);
    detect.disabled = pin.disabled = true;
    status.textContent = message;
    try {
      const response = await fetch(restUrl + route, {
        headers: { apikey, 'Content-Type': 'application/json' },
        method: body ? 'POST' : 'GET', body: JSON.stringify(body),
        signal: controller.signal, cache: 'no-store'
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (pending === controller) receive(data);
    } catch {
      if (pending === controller) status.textContent = error;
    } finally {
      clearTimeout(timeout);
      if (pending === controller) {
        pending = null;
        detect.disabled = pin.disabled = false;
      }
    }
  }
  function resetDetection() {
    country = null;
    detect.hidden = false;
    pin.hidden = true;
  }
  dialog.addEventListener('close', () => {
    pending?.abort();
    pending = null;
    resetDetection();
    hideTip();
  });
  get('visit-close').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target === dialog && !dialog.matches(':hover')) dialog.close();
  });
  get('visit-open').onclick = () => {
    resetDetection();
    draw();
    dialog.showModal();
    setZoom(1);
    request('visitor_pins?select=country,pin_count', undefined, labels.loading, labels.error, rows => {
      counts = new Map(rows.map(row => [row.country, row.pin_count]));
      status.textContent = '';
      draw();
    });
  };
  detect.onclick = () => {
    resetDetection();
    request('rpc/visitor_pin_status', {}, '', labels.unavailable, ({ country: code, pinned }) => {
      if (pinned) {
        status.textContent = labels.duplicate;
        return;
      }
      if (!regions.has(code)) throw new Error();
      country = code;
      detect.hidden = true;
      pin.hidden = false;
      status.textContent = labels.detected + ' ' + names.of(code);
    });
  };
  pin.onclick = () => {
    if (pending || !country) return;
    const code = country;
    resetDetection();
    request('rpc/add_visitor_pin', { country_code: code }, '…', labels.failed, count => {
      if (count === null) {
        status.textContent = labels.duplicate;
        return;
      }
      counts.set(code, count);
      status.textContent = labels.saved;
      draw();
    });
  };
})();
