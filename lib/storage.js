export const DEFAULTS = {
  enabled: true,
  mode: 'bilingual',
  targetLang: '简体中文',
  model: 'auto',
  concurrency: 3,
  blocklist: ['chatgpt.com', 'openai.com', 'mail.google.com', 'docs.google.com'],
  allowlist: []
};

export async function getSettings() {
  const obj = await chrome.storage.sync.get(DEFAULTS);
  return { ...DEFAULTS, ...obj };
}

export async function setSettings(patch) {
  await chrome.storage.sync.set(patch);
}

const CACHE_NS = 'tr_cache_';
export async function cacheGet(key) {
  const r = await chrome.storage.local.get(CACHE_NS + key);
  return r[CACHE_NS + key];
}
export async function cacheSet(key, val) {
  await chrome.storage.local.set({ [CACHE_NS + key]: val });
}
export async function cacheClear() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter(k => k.startsWith(CACHE_NS));
  if (keys.length) await chrome.storage.local.remove(keys);
}

export async function hashKey(text, lang) {
  const buf = new TextEncoder().encode(lang + '|' + text);
  const digest = await crypto.subtle.digest('SHA-1', buf);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}
