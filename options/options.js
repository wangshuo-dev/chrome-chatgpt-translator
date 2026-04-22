const DEFAULTS = {
  enabled: true, mode: 'bilingual', targetLang: '简体中文',
  model: 'auto', concurrency: 3,
  blocklist: ['chatgpt.com','openai.com','mail.google.com','docs.google.com'],
  allowlist: []
};

async function load() {
  const s = await chrome.storage.sync.get(DEFAULTS);
  document.getElementById('model').value = s.model;
  document.getElementById('concurrency').value = s.concurrency;
  document.getElementById('blocklist').value = s.blocklist.join('\n');
  document.getElementById('allowlist').value = s.allowlist.join('\n');
}
document.getElementById('save').addEventListener('click', async () => {
  const patch = {
    model: document.getElementById('model').value,
    concurrency: Math.max(1, Math.min(6, parseInt(document.getElementById('concurrency').value, 10) || 3)),
    blocklist: document.getElementById('blocklist').value.split('\n').map(s => s.trim()).filter(Boolean),
    allowlist: document.getElementById('allowlist').value.split('\n').map(s => s.trim()).filter(Boolean)
  };
  await chrome.storage.sync.set(patch);
  document.getElementById('status').textContent = '已保存 ✓';
  setTimeout(() => document.getElementById('status').textContent = '', 2000);
});
document.getElementById('clearCache').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'clearCache' }, () => {
    document.getElementById('status').textContent = '缓存已清除';
  });
});
load();
