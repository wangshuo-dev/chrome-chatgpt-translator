const SESSION_URL = 'https://chatgpt.com/api/auth/session';
const CONV_URL = 'https://chatgpt.com/backend-api/conversation';

let tokenCache = { token: null, exp: 0 };

export async function getAccessToken(force = false) {
  const now = Date.now();
  if (!force && tokenCache.token && tokenCache.exp > now) return tokenCache.token;
  const res = await fetch(SESSION_URL, {
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  if (!res.ok) throw new Error('SESSION_' + res.status);
  const data = await res.json();
  if (!data || !data.accessToken) throw new Error('NOT_LOGGED_IN');
  tokenCache = { token: data.accessToken, exp: now + 25 * 60 * 1000 };
  return data.accessToken;
}

function uuid() {
  return crypto.randomUUID();
}

function buildPrompt(texts, targetLang) {
  const header = `You are a professional translation engine. Translate each numbered segment below into ${targetLang}.\n` +
    `Rules:\n- Output ONLY the translations with the SAME <<n>> markers, nothing else.\n` +
    `- Preserve inline punctuation, numbers, code, URLs, and markdown.\n` +
    `- Keep a natural, fluent tone.\n- Do NOT add explanations.\n\n`;
  const body = texts.map((t, i) => `<<${i + 1}>> ${t}`).join('\n\n');
  return header + body;
}

function parseNumbered(output, n) {
  const results = new Array(n).fill('');
  const re = /<<(\d+)>>\s*([\s\S]*?)(?=<<\d+>>|$)/g;
  let m;
  while ((m = re.exec(output)) !== null) {
    const idx = parseInt(m[1], 10) - 1;
    if (idx >= 0 && idx < n) results[idx] = m[2].trim();
  }
  if (results.every(x => !x) && n === 1) results[0] = output.trim();
  return results;
}

async function readSSE(res) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let finalText = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split('\n\n');
    buf = parts.pop();
    for (const chunk of parts) {
      const line = chunk.split('\n').find(l => l.startsWith('data:'));
      if (!line) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const obj = JSON.parse(payload);
        // Newer v1 SSE: {v: "..."} deltas, with initial snapshot
        if (typeof obj.v === 'string' && !obj.p) {
          finalText += obj.v;
          continue;
        }
        if (obj.message && obj.message.content && Array.isArray(obj.message.content.parts)) {
          const full = obj.message.content.parts.join('');
          if (full.length > finalText.length) finalText = full;
        }
      } catch { /* ignore */ }
    }
  }
  return finalText;
}

export async function translateBatch(texts, targetLang, model = 'auto') {
  if (!texts.length) return [];
  const token = await getAccessToken();
  const prompt = buildPrompt(texts, targetLang);
  const body = {
    action: 'next',
    messages: [{
      id: uuid(),
      author: { role: 'user' },
      content: { content_type: 'text', parts: [prompt] },
      metadata: {}
    }],
    parent_message_id: uuid(),
    model,
    timezone_offset_min: new Date().getTimezoneOffset(),
    conversation_mode: { kind: 'primary_assistant' },
    history_and_training_disabled: true,
    suggestions: [],
    force_paragen: false,
    force_rate_limit: false
  };
  const res = await fetch(CONV_URL, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + token,
      'Accept': 'text/event-stream',
      'OAI-Language': 'en-US'
    },
    body: JSON.stringify(body)
  });
  if (res.status === 401) {
    tokenCache = { token: null, exp: 0 };
    throw new Error('NOT_LOGGED_IN');
  }
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error('CONV_' + res.status + '_' + t.slice(0, 120));
  }
  const full = await readSSE(res);
  return parseNumbered(full, texts.length);
}
