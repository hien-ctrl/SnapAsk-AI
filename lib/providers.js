/**
 * Multi-provider Vision + Streaming API client for:
 * - Google Gemini (streamGenerateContent?alt=sse)
 * - OpenAI, Groq and OpenRouter (Chat Completions with SSE)
 * - Anthropic Claude (/v1/messages with stream: true, version 2026-10-21)
 */

function request(url, options) {
  return fetch(url, {
    redirect: 'error', credentials: 'omit', cache: 'no-store',
    signal: AbortSignal.timeout(18000), ...options,
  });
}

import { PROVIDERS } from './config.js';

const CHAT_BASES = {
  openai: 'https://api.openai.com/v1',
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
};

const ANTHROPIC_VERSION = '2026-10-21';

/**
 * Split a data URL ("data:image/png;base64,AAA...") into { mimeType, base64 }.
 */
function parseDataUrl(dataUrl) {
  const m = /^data:([^;,]+);base64,(.+)$/s.exec(String(dataUrl || ''));
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

/**
 * Parse an SSE stream from a fetch Response body.
 * Calls onEvent({ event, data }) for every complete SSE message block.
 */
async function readSseStream(response, onEvent, signal) {
  if (!response.body) {
    throw new Error('Phản hồi streaming rỗng từ máy chủ AI.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const flushBlock = (block) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines = [];

    for (const line of lines) {
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length > 0) {
      onEvent({ event: eventName, data: dataLines.join('\n') });
    }
  };

  try {
    while (true) {
      signal?.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || '';

      for (const block of parts) {
        if (block.trim()) flushBlock(block);
      }
    }

    signal?.throwIfAborted();
    // Flush remaining buffer if server closed without trailing blank line
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const block of buffer.split(/\r?\n\r?\n/)) {
        if (block.trim()) flushBlock(block);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore
    }
  }
}

// A 429 can be a depleted balance, a spending cap, or temporary throttling.
// The specific error code takes precedence over the broader error type.
function openAIError(error, status, retryAfter) {
  const code = String(error?.code || '');
  const detail = String(error?.message || error || '');
  const limits = {
    organization_spend_limit_exceeded: 'Tổ chức đã chạm giới hạn chi tiêu API.',
    project_spend_limit_exceeded: 'Dự án đã chạm giới hạn chi tiêu API.',
    api_key_spend_limit_exceeded: 'Key này đã chạm giới hạn chi tiêu API.',
    organization_usage_limit_exceeded: 'Tổ chức đã chạm hạn mức sử dụng API.',
  };
  let message;
  if (Object.hasOwn(limits, code)) {
    message = limits[code] + ' Hãy kiểm tra hạn mức hoặc chọn key khác trước khi thử lại.';
  } else if (code === 'credit_balance_exhausted' ||
      /no credits? remaining|out of credits|credit balance (?:is )?(?:exhausted|depleted|too low)/i.test(detail)) {
    message = 'Tài khoản API đã hết credit. Kiểm tra số dư hoặc chọn key của tài khoản còn credit. Đổi model trên cùng tài khoản sẽ không khắc phục được.';
  } else if (/rate_limit/.test(code) || /rate limit|requests per min|tokens per min/i.test(detail)) {
    const seconds = Math.ceil(Number(retryAfter));
    const delay = Number.isFinite(seconds) && seconds > 0 ? seconds + ' giây' : 'một lúc';
    return new Error('OpenAI (429) — Gửi yêu cầu quá nhanh. Hãy đợi ' + delay + ' rồi thử lại.');
  } else if (code === 'insufficient_quota' || error?.type === 'insufficient_quota' || /exceeded your current quota/i.test(detail)) {
    message = 'Hạn mức API không đủ. Kiểm tra số dư và giới hạn chi tiêu trước khi thử lại.';
  } else if (status === 429) {
    return new Error('OpenAI (429) — Yêu cầu bị giới hạn. Hãy kiểm tra hạn mức và tốc độ gửi.');
  } else {
    return null;
  }
  const result = new Error('OpenAI (' + (status || 429) + ') — ' + message);
  result.billing = true;
  return result;
}

async function extractHttpError(response, providerLabel) {
  let detail = '';
  let apiError;
  try {
    const raw = await response.text();
    try {
      const json = JSON.parse(raw);
      apiError = json?.error || json;
      detail =
        json?.error?.message ||
        json?.message ||
        (typeof json?.error === 'string' ? json.error : raw);
    } catch {
      detail = raw;
    }
  } catch {
    detail = response.statusText || '';
  }

  detail = String(detail || '').trim().slice(0, 320);
  if (providerLabel === 'OpenAI') {
    const classified = openAIError(apiError || detail, response.status, response.headers?.get('retry-after'));
    if (classified) throw classified;
  }

  if (response.status === 401 || response.status === 403) {
    return `${providerLabel}: API key không hợp lệ hoặc không có quyền truy cập model này (${response.status}). ${detail}`;
  }
  if (response.status === 404) {
    return `${providerLabel}: Không tìm thấy model đã chọn (${response.status}). Hãy thử đổi model khác. ${detail}`;
  }
  if (providerLabel === 'OpenRouter' && response.status === 402) {
    return 'OpenRouter (402) — Kiểm tra số dư và hạn mức của key, hoặc chọn một model FREE.';
  }
  if (response.status === 429) {
    return `${providerLabel}: Vượt quá giới hạn quota / tốc độ (${response.status}). Hãy thử đổi sang key dự phòng hoặc model khác. ${detail}`;
  }
  return `${providerLabel}: Lỗi HTTP ${response.status}. ${detail}`;
}

// --- Provider Request Builders ---

async function streamGemini({ apiKey, model, systemPrompt, messages, signal, onDelta }) {
  const safeModel = encodeURIComponent(String(model || '').replace(/^models\//, ''));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:streamGenerateContent?alt=sse`;

  const contents = messages.map((msg) => {
    const parts = [];
    for (const img of msg.images || []) {
      const parsed = parseDataUrl(img.dataUrl || img);
      if (parsed) {
        parts.push({
          inline_data: {
            mime_type: parsed.mimeType,
            data: parsed.base64,
          },
        });
      }
    }
    if (msg.text) {
      parts.push({ text: msg.text });
    }
    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });

  const body = { contents };
  if (systemPrompt && systemPrompt.trim()) {
    body.system_instruction = { parts: [{ text: systemPrompt.trim() }] };
  }

  const res = await request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await extractHttpError(res, 'Gemini'));
  }

  let fullText = '';
  let streamError = null;
  let finished = false;

  await readSseStream(
    res,
    ({ data }) => {
      if (!data) return;
      if (data === '[DONE]') { finished = true; return; }
      try {
        const json = JSON.parse(data);
        if (json?.error?.message) {
          streamError = new Error(`Gemini: ${json.error.message}`);
          return;
        }
        const reason = json.candidates?.[0]?.finishReason;
        if (reason) finished = true;
        if (reason === 'MAX_TOKENS') streamError = new Error('Gemini đã đạt giới hạn độ dài.');
        const parts = json?.candidates?.[0]?.content?.parts || [];
        for (const p of parts) {
          // Skip internal reasoning/thought blocks so user gets crisp answer
          if (p.thought === true) continue;
          if (typeof p.text === 'string' && p.text.length > 0) {
            fullText += p.text;
            onDelta(p.text);
          }
        }
      } catch {
        streamError = new Error('Không đọc được một phần phản hồi. Hãy thử lại.');
      }
    },
    signal
  );

  if (streamError) throw streamError;
  if (!fullText && !signal?.aborted) {
    throw new Error('Gemini không trả về nội dung (có thể do bộ lọc an toàn hoặc hết token).');
  }
  if (!finished && !signal?.aborted) throw new Error('Phản hồi bị gián đoạn. Hãy thử lại.');
  return fullText;
}

async function streamCompatible({ provider, apiKey, model, systemPrompt, messages, signal, onDelta }) {
  const url = CHAT_BASES[provider] + '/chat/completions';
  const name = PROVIDERS[provider].name;

  const formattedMessages = [];
  if (systemPrompt && systemPrompt.trim()) {
    formattedMessages.push({ role: 'system', content: systemPrompt.trim() });
  }

  for (const msg of messages) {
    if (msg.role === 'assistant') {
      formattedMessages.push({ role: 'assistant', content: msg.text || '' });
      continue;
    }

    const images = msg.images || [];
    if (images.length === 0) {
      formattedMessages.push({ role: 'user', content: msg.text || '' });
    } else {
      const content = [];
      if (msg.text) {
        content.push({ type: 'text', text: msg.text });
      }
      for (const img of images) {
        const dataUrl = typeof img === 'string' ? img : img.dataUrl;
        if (dataUrl) {
          content.push({
            type: 'image_url',
            image_url: provider === 'openai' ? { url: dataUrl, detail: 'auto' } : { url: dataUrl },
          });
        }
      }
      formattedMessages.push({ role: 'user', content });
    }
  }

  const res = await request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: formattedMessages,
      [provider === 'openrouter' ? 'max_tokens' : 'max_completion_tokens']: 4096,
      stream: true,
    }),
    signal,
  });

  if (!res.ok) {
    throw new Error(await extractHttpError(res, name));
  }

  let fullText = '';
  let streamError = null;
  let finished = false;

  await readSseStream(
    res,
    ({ data }) => {
      if (!data) return;
      if (data === '[DONE]') { finished = true; return; }
      try {
        const json = JSON.parse(data);
        const error = json?.error || json?.choices?.[0]?.error;
        if (error) {
          streamError = (provider === 'openai' && openAIError(error)) ||
            new Error(name + ' — ' + (error.message || 'Không thể hoàn thành yêu cầu.'));
          return;
        }
        const reason = json.choices?.[0]?.finish_reason;
        if (reason) finished = true;
        if (reason === 'length') streamError = new Error(name + ' đã đạt giới hạn độ dài.');
        if (reason === 'error') streamError = new Error(name + ' đã ngắt phản hồi. Hãy thử lại.');
        const delta = json?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta;
          onDelta(delta);
        } else if (Array.isArray(delta)) {
          for (const item of delta) {
            if (typeof item?.text === 'string' && item.text.length > 0) {
              fullText += item.text;
              onDelta(item.text);
            }
          }
        }
      } catch {
        streamError = new Error('Không đọc được một phần phản hồi. Hãy thử lại.');
      }
    },
    signal
  );

  if (streamError) throw streamError;
  if (!fullText && !signal?.aborted) {
    throw new Error(name + ' không trả về nội dung.');
  }
  if (!finished && !signal?.aborted) throw new Error('Phản hồi bị gián đoạn. Hãy thử lại.');
  return fullText;
}

async function streamClaude({ apiKey, model, systemPrompt, messages, signal, onDelta }) {
  const url = 'https://api.anthropic.com/v1/messages';

  const formattedMessages = messages.map((msg) => {
    if (msg.role === 'assistant') {
      return { role: 'assistant', content: msg.text || '' };
    }
    const content = [];
    for (const img of msg.images || []) {
      const parsed = parseDataUrl(img.dataUrl || img);
      if (parsed) {
        content.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: parsed.mimeType,
            data: parsed.base64,
          },
        });
      }
    }
    if (msg.text) {
      content.push({ type: 'text', text: msg.text });
    }
    return { role: 'user', content };
  });

  const body = {
    model,
    max_tokens: 4096,
    messages: formattedMessages,
    stream: true,
  };
  if (systemPrompt && systemPrompt.trim()) {
    body.system = systemPrompt.trim();
  }

  const res = await request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'anthropic-version': ANTHROPIC_VERSION,
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await extractHttpError(res, 'Claude'));
  }

  let fullText = '';
  let streamError = null;
  let finished = false;

  await readSseStream(
    res,
    ({ event, data }) => {
      if (!data) return;
      try {
        const json = JSON.parse(data);
        if (json.type === 'message_stop') finished = true;
        if (json.delta?.stop_reason === 'max_tokens') streamError = new Error('Claude đã đạt giới hạn độ dài.');
        if (event === 'error' || json.type === 'error') {
          streamError = new Error(`Claude: ${json?.error?.message || 'Lỗi streaming.'}`);
          return;
        }
        if (
          json.type === 'content_block_delta' &&
          json.delta?.type === 'text_delta' &&
          typeof json.delta.text === 'string'
        ) {
          fullText += json.delta.text;
          onDelta(json.delta.text);
        }
      } catch {
        streamError = new Error('Không đọc được một phần phản hồi. Hãy thử lại.');
      }
    },
    signal
  );

  if (streamError) throw streamError;
  if (!fullText && !signal?.aborted) {
    throw new Error('Claude không trả về nội dung.');
  }
  if (!finished && !signal?.aborted) throw new Error('Phản hồi bị gián đoạn. Hãy thử lại.');
  return fullText;
}

/**
 * Unified streaming dispatcher.
 */
export async function streamChatCompletion({
  provider,
  apiKey,
  model,
  systemPrompt,
  messages,
  signal,
  onDelta,
}) {
  if (!apiKey) {
    throw new Error('Chưa có API key. Hãy mở Cài đặt extension để thêm API key.');
  }
  if (!model) {
    throw new Error('Chưa chọn model AI.');
  }

  switch (provider) {
    case 'gemini':
      return streamGemini({ apiKey, model, systemPrompt, messages, signal, onDelta });
    case 'openai':
    case 'groq':
    case 'openrouter':
      return streamCompatible({ provider, apiKey, model, systemPrompt, messages, signal, onDelta });
    case 'claude':
      return streamClaude({ apiKey, model, systemPrompt, messages, signal, onDelta });
    default:
      throw new Error(`Nhà cung cấp không được hỗ trợ: ${provider}`);
  }
}

/**
 * Fetch live available model list from Gemini, OpenAI, or Claude API.
 * Returns [{ id, label }].
 */
export async function fetchProviderModels(provider, apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('Vui lòng nhập API key trước khi tải danh sách model.');

  if (provider === 'gemini') {
    const res = await request('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
      headers: { 'x-goog-api-key': key },
    });
    if (!res.ok) throw new Error(await extractHttpError(res, 'Gemini'));
    const json = await res.json();
    const models = (json?.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => ({
        id: String(m.name || '').replace(/^models\//, ''),
        label: m.displayName || String(m.name || '').replace(/^models\//, ''),
      }))
      .filter((m) => m.id && !/embedding|aqa|imagen|veo|tts|live|audio|image-/i.test(m.id));
    return models;
  }

  if (provider === 'groq' || provider === 'openrouter') {
    const suffix = provider === 'openrouter' ? '?input_modalities=image' : '';
    const res = await request(CHAT_BASES[provider] + '/models' + suffix, {
      headers: { Authorization: 'Bearer ' + key },
    });
    const meta = PROVIDERS[provider];
    if (!res.ok) throw new Error(await extractHttpError(res, meta.name));
    const { data } = await res.json();
    if (!Array.isArray(data)) throw new Error('Danh sách model không hợp lệ.');
    if (provider === 'groq') {
      // Groq's model list can omit modality metadata.
      return data.filter(m => m.active !== false && m.id &&
        (meta.models.some(x => x.id === m.id) || m.input_modalities?.includes('image')))
        .map(m => ({ id: m.id, label: meta.models.find(x => x.id === m.id)?.label || m.id }));
    }
    const zero = value => /^(0+)(\.0+)?$/.test(String(value));
    return data.filter(m => m.id && m.architecture?.input_modalities?.includes('image') &&
      (!m.architecture?.output_modalities || m.architecture.output_modalities.includes('text')))
      .map(({ id, name, pricing }) => ({
        id, label: name || id,
        free: id === 'openrouter/free' || id.endsWith(':free') ||
          (zero(pricing?.prompt) && zero(pricing?.completion) &&
            Object.values(pricing).every(zero)),
      }))
      .sort((a,b) => Number(b.free) - Number(a.free) || a.label.localeCompare(b.label));
  }

  if (provider === 'openai') {
    const res = await request('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(await extractHttpError(res, 'OpenAI'));
    const json = await res.json();
    const models = (json?.data || [])
      .map((m) => String(m.id || ''))
      .filter((id) => id && /^(gpt-|o[1345]|chatgpt-)/i.test(id))
      .filter((id) => !/realtime|audio|transcribe|tts|whisper|embedding|moderation|dall-e|image-|codex|search-preview/i.test(id))
      .sort()
      .reverse()
      .map((id) => ({ id, label: id }));
    return models;
  }

  if (provider === 'claude') {
    const res = await request('https://api.anthropic.com/v1/models?limit=100', {
      headers: {
        Authorization: `Bearer ${key}`,
        'anthropic-version': ANTHROPIC_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    });
    if (!res.ok) throw new Error(await extractHttpError(res, 'Claude'));
    const json = await res.json();
    return (json?.data || [])
      .map((m) => ({
        id: String(m.id || ''),
        label: m.display_name || String(m.id || ''),
      }))
      .filter((m) => m.id);
  }

  throw new Error(`Nhà cung cấp không được hỗ trợ: ${provider}`);
}
