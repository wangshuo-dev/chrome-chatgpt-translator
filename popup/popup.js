const DEFAULTS = {
  enabled: true, mode: 'bilingual', targetLang: '简体中文',
  model: 'auto', concurrency: 3,
  blocklist: ['chatgpt.com','openai.com','mail.google.com','docs.google.com'],
  allowlist: []
};

async function load() {
  const s = await chrome.storage.sync.get(DEFAULTS);
  document.getElementById('enabled').checked = s.enabled;
  document.getElementById('mode').value = s.mode;
  document.getElementById('targetLang').value = s.targetLang;
}
async function save(patch) {
  await chrome.storage.sync.set(patch);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'settingsChanged' }).catch(()=>{});
}

document.getElementById('enabled').addEventListener('change', e => save({ enabled: e.target.checked }));
document.getElementById('mode').addEventListener('change', e => save({ mode: e.target.value }));
document.getElementById('targetLang').addEventListener('change', e => save({ targetLang: e.target.value }));
document.getElementById('translateNow').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'translatePage' });
  window.close();
});
document.getElementById('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());

load();
