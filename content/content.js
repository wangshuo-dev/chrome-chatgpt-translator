(() => {
  const SKIP_TAGS = new Set(['SCRIPT','STYLE','NOSCRIPT','CODE','PRE','TEXTAREA','INPUT','SELECT','OPTION','SVG','CANVAS','IFRAME','VIDEO','AUDIO','MATH']);
  const BLOCK_SELECTOR = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, figcaption, summary, article, section > div, td, th';
  const MARK_ATTR = 'data-cgpt-tr';
  let settings = null;

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden';
  }
  function isSkipped(el) {
    let cur = el;
    while (cur && cur !== document.body) {
      if (cur.nodeType === 1) {
        if (SKIP_TAGS.has(cur.tagName)) return true;
        if (cur.isContentEditable) return true;
        if (cur.getAttribute && cur.getAttribute(MARK_ATTR)) return true;
      }
      cur = cur.parentNode;
    }
    return false;
  }
  function hasMeaningfulText(el) {
    const t = (el.innerText || '').trim();
    if (t.length < 2) return false;
    if (!/[A-Za-zÀ-ɏ]/.test(t)) return false;
    return true;
  }

  function collectBlocks(root = document.body) {
    const out = [];
    const candidates = root.querySelectorAll(BLOCK_SELECTOR);
    for (const el of candidates) {
      if (el.hasAttribute(MARK_ATTR)) continue;
      if (isSkipped(el.parentElement || el)) continue;
      if (SKIP_TAGS.has(el.tagName)) continue;
      if (!isVisible(el)) continue;
      if (!hasMeaningfulText(el)) continue;
      if (el.querySelector(BLOCK_SELECTOR)) continue;
      out.push(el);
    }
    return out;
  }

  function sendBG(msg) {
    return new Promise(resolve => {
      chrome.runtime.sendMessage(msg, resolve);
    });
  }

  async function translateElements(elements) {
    if (!elements.length) return;
    for (const el of elements) el.setAttribute(MARK_ATTR, 'pending');
    const texts = elements.map(el => el.innerText.trim());
    const resp = await sendBG({ type: 'translate', texts });
    if (!resp || !resp.ok) {
      console.warn('[cgpt-tr] translate failed:', resp && resp.error);
      for (const el of elements) el.removeAttribute(MARK_ATTR);
      if (resp && resp.error === 'NOT_LOGGED_IN') {
        showToast('请先登录 https://chatgpt.com（Plus 订阅），然后刷新本页');
      }
      return;
    }
    elements.forEach((el, i) => {
      const tr = (resp.result[i] || '').trim();
      if (!tr) { el.removeAttribute(MARK_ATTR); return; }
      el.setAttribute(MARK_ATTR, 'done');
      if (settings.mode === 'replace') {
        const orig = document.createElement('span');
        orig.className = 'cgpt-tr-orig-hidden';
        orig.textContent = el.innerText;
        el.innerHTML = '';
        el.appendChild(orig);
        const t = document.createElement('span');
        t.className = 'cgpt-tr-replaced';
        t.textContent = tr;
        el.appendChild(t);
      } else {
        const box = document.createElement('div');
        box.className = 'cgpt-tr-bilingual';
        box.textContent = tr;
        el.appendChild(box);
      }
    });
  }

  async function translatePage() {
    const host = location.hostname;
    if (settings.blocklist.some(d => host.endsWith(d))) return;
    const blocks = collectBlocks();
    const batch = [];
    for (const el of blocks) {
      batch.push(el);
      if (batch.length >= 10) {
        translateElements(batch.splice(0));
      }
    }
    if (batch.length) translateElements(batch.splice(0));
  }

  // ---- Selection bubble
  let selBtn = null;
  function hideSelBtn() { if (selBtn) { selBtn.remove(); selBtn = null; } }
  document.addEventListener('mouseup', (e) => {
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel && sel.toString().trim();
      hideSelBtn();
      if (!text || text.length < 2) return;
      const range = sel.getRangeAt(0);
      const r = range.getBoundingClientRect();
      selBtn = document.createElement('div');
      selBtn.className = 'cgpt-tr-selbtn';
      selBtn.textContent = '译';
      selBtn.style.top = (window.scrollY + r.bottom + 4) + 'px';
      selBtn.style.left = (window.scrollX + r.left) + 'px';
      selBtn.addEventListener('mousedown', async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const t = text;
        showPopup(r, '翻译中…');
        const resp = await sendBG({ type: 'translate', texts: [t] });
        if (resp && resp.ok) showPopup(r, resp.result[0] || '(空)');
        else showPopup(r, '失败：' + (resp && resp.error || 'unknown'));
        hideSelBtn();
      });
      document.body.appendChild(selBtn);
    }, 10);
  });
  document.addEventListener('mousedown', (e) => {
    if (selBtn && !selBtn.contains(e.target)) hideSelBtn();
  });

  let popup = null;
  function showPopup(rect, text) {
    if (popup) popup.remove();
    popup = document.createElement('div');
    popup.className = 'cgpt-tr-popup';
    popup.textContent = text;
    popup.style.top = (window.scrollY + rect.bottom + 26) + 'px';
    popup.style.left = (window.scrollX + rect.left) + 'px';
    document.body.appendChild(popup);
    setTimeout(() => {
      const closer = (ev) => {
        if (popup && !popup.contains(ev.target)) {
          popup.remove(); popup = null;
          document.removeEventListener('mousedown', closer);
        }
      };
      document.addEventListener('mousedown', closer);
    }, 50);
  }

  // ---- Hover translate
  let hoverTimer = null;
  let hoverTarget = null;
  document.addEventListener('mouseover', (e) => {
    const el = e.target;
    if (!(el instanceof Element)) return;
    const block = el.closest(BLOCK_SELECTOR);
    if (!block || block === hoverTarget) return;
    if (block.hasAttribute(MARK_ATTR)) return;
    hoverTarget = block;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (hoverTarget !== block) return;
      if (!settings || !settings.hoverEnabled) return;
      // lightweight: only translate on alt-hold
    }, 600);
  });

  // alt + hover to translate one block
  document.addEventListener('mousemove', (e) => {
    if (!e.altKey) return;
    const el = e.target;
    if (!(el instanceof Element)) return;
    const block = el.closest(BLOCK_SELECTOR);
    if (!block || block.hasAttribute(MARK_ATTR)) return;
    if (!hasMeaningfulText(block)) return;
    block.setAttribute(MARK_ATTR, 'pending');
    translateElements([block]);
  });

  function showToast(text) {
    const t = document.createElement('div');
    t.className = 'cgpt-tr-toast';
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 5000);
  }

  // ---- Mutation observer for dynamic content
  let moTimer = null;
  const mo = new MutationObserver(() => {
    if (!settings || !settings.enabled || settings.mode === 'selection-only') return;
    clearTimeout(moTimer);
    moTimer = setTimeout(() => translatePage(), 800);
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'translatePage') translatePage();
    if (msg.type === 'translateSelection') {
      const sel = window.getSelection();
      const t = sel && sel.toString().trim();
      if (!t) return;
      const r = sel.getRangeAt(0).getBoundingClientRect();
      showPopup(r, '翻译中…');
      sendBG({ type: 'translate', texts: [t] }).then(resp => {
        if (resp && resp.ok) showPopup(r, resp.result[0] || '(空)');
      });
    }
    if (msg.type === 'settingsChanged') bootstrap(true);
  });

  async function bootstrap(refresh = false) {
    const resp = await sendBG({ type: 'getSettings' });
    if (!resp || !resp.ok) return;
    settings = resp.settings;
    settings.hoverEnabled = true;
    const host = location.hostname;
    if (settings.blocklist.some(d => host.endsWith(d))) return;
    if (settings.enabled && settings.mode !== 'selection-only') {
      translatePage();
      if (!refresh) mo.observe(document.body, { childList: true, subtree: true });
    }
  }
  bootstrap();
})();
