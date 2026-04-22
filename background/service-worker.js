import { translateBatch } from '../lib/chatgpt-client.js';
import { getSettings, cacheGet, cacheSet, hashKey, cacheClear } from '../lib/storage.js';

let running = 0;
const queue = [];
const MAX_BATCH_CHARS = 3500;

function schedule() {
  const { concurrency } = globalThis.__cfg || { concurrency: 3 };
  while (running < concurrency && queue.length) {
    const job = queue.shift();
    running++;
    job().finally(() => { running--; schedule(); });
  }
}

function enqueue(fn) {
  return new Promise((resolve, reject) => {
    queue.push(() => fn().then(resolve, reject));
    schedule();
  });
}

function chunk(texts) {
  const groups = [];
  let cur = [], size = 0;
  for (const t of texts) {
    const l = t.length + 10;
    if (cur.length && size + l > MAX_BATCH_CHARS) { groups.push(cur); cur = []; size = 0; }
    cur.push(t); size += l;
  }
  if (cur.length) groups.push(cur);
  return groups;
}

async function handleTranslate(texts, targetLang, model) {
  const out = new Array(texts.length);
  const miss = [];
  const missIdx = [];
  for (let i = 0; i < texts.length; i++) {
    const k = await hashKey(texts[i], targetLang);
    const cached = await cacheGet(k);
    if (cached) out[i] = cached;
    else { miss.push(texts[i]); missIdx.push(i); }
  }
  if (miss.length) {
    const groups = chunk(miss);
    let offset = 0;
    for (const g of groups) {
      const translated = await enqueue(() => translateBatch(g, targetLang, model));
      for (let j = 0; j < g.length; j++) {
        const origIdx = missIdx[offset + j];
        const tr = translated[j] || '';
        out[origIdx] = tr;
        if (tr) {
          const k = await hashKey(texts[origIdx], targetLang);
          await cacheSet(k, tr);
        }
      }
      offset += g.length;
    }
  }
  return out;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'translate') {
        const cfg = await getSettings();
        globalThis.__cfg = { concurrency: cfg.concurrency };
        const result = await handleTranslate(
          msg.texts,
          msg.targetLang || cfg.targetLang,
          msg.model || cfg.model
        );
        sendResponse({ ok: true, result });
      } else if (msg.type === 'clearCache') {
        await cacheClear();
        sendResponse({ ok: true });
      } else if (msg.type === 'getSettings') {
        sendResponse({ ok: true, settings: await getSettings() });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e.message || e) });
    }
  })();
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'translate-selection',
    title: '用 ChatGPT 翻译所选文本',
    contexts: ['selection']
  });
  chrome.contextMenus.create({
    id: 'translate-page',
    title: '翻译整个页面',
    contexts: ['page']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId === 'translate-selection') {
    chrome.tabs.sendMessage(tab.id, { type: 'translateSelection' });
  } else if (info.menuItemId === 'translate-page') {
    chrome.tabs.sendMessage(tab.id, { type: 'translatePage' });
  }
});
