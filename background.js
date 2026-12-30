import {
  DEFAULT_SETTINGS, PROVIDERS, buildKeyModelCatalog, getModelsForKey,
  resolveActiveSelection, resolveInstantPromptText, resolveSecondSelection,
} from './lib/config.js';
import { fetchProviderModels, streamChatCompletion } from './lib/providers.js';

// Only extension pages and this worker can read local credentials.
const storageReady = chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
let pendingWrite = Promise.resolve();

async function readSettings() {
  await storageReady;
  const { settings: stored } = await chrome.storage.local.get('settings');
  const s = { ...DEFAULT_SETTINGS, ...stored };
  if (!Array.isArray(s.apiKeys)) s.apiKeys = [];
  if (!Array.isArray(s.prompts) || !s.prompts.length) s.prompts = DEFAULT_SETTINGS.prompts;
  return s;
}

// Serialize read/modify/write across the popup, settings tab and floating chats.
function saveSettings(patch, expectedRevision) {
  const write = pendingWrite.then(async () => {
    const current = await readSettings();
    const next = { ...current };
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (Object.hasOwn(patch, key)) next[key] = patch[key];
    }
    if ('apiKeys' in patch) {
      if ((current.keysRevision || '') !== (expectedRevision || '')) {
        throw new Error('Danh sách key đã thay đổi ở cửa sổ khác. Mở lại cài đặt rồi thử lại.');
      }
      next.keysRevision = crypto.randomUUID();
    }
    if (next.activeKeyId && ('activeModel' in patch || 'activeKeyId' in patch)) {
      checkSelection(next, next.activeKeyId, next.activeModel);
    }
    if (next.dualMode && !resolveSecondSelection(next)) {
      if (patch.dualMode || 'secondModel' in patch) {
        throw new Error('Hãy chọn hai model khác nhau cho hai bên.');
      }
      // Removing a key or choosing the same model on the left must not re-route photos.
      next.dualMode = false;
    }
    await chrome.storage.local.set({ settings: next });
    return next;
  });
  pendingWrite = write.catch(() => {});
  return write;
}

function checkSelection(settings, id, model, provider) {
  const key = settings.apiKeys.find(k => k.id === id && k.apiKey && Object.hasOwn(PROVIDERS, k.provider));
  if (!key || (provider && key.provider !== provider) || !getModelsForKey(key).some(m => m.id === model)) {
    throw new Error('Key hoặc model đã thay đổi. Hãy chụp lại để dùng cấu hình mới.');
  }
  return key;
}

function buildSessionConfigForContent(settings) {
  const { keyRecord, model } = resolveActiveSelection(settings);
  return {
    sendMode: settings.sendMode === 'instant' ? 'instant' : 'manual',
    instantPromptText: resolveInstantPromptText(settings),
    prompts: settings.prompts,
    maxImageDimension: Number(settings.maxImageDimension) || 1600,
    resendImage: settings.resendImage !== false,
    catalog: buildKeyModelCatalog(settings),
    activeKeyId: keyRecord?.id || '',
    activeModel: model || '',
    hasApiKey: !!keyRecord,
    second: settings.dualMode === true ? resolveSecondSelection(settings) : null,
  };
}

function isCapturableUrl(url) {
  return /^(https?|file):\/\//i.test(url || '');
}

function isContent(sender) {
  return sender?.id === chrome.runtime.id && sender.tab?.id != null &&
    sender.frameId === 0 && isCapturableUrl(sender.url);
}

const captures = new Map();
chrome.tabs.onActivated.addListener(({ windowId }) => captures.delete(windowId));

async function triggerCaptureOnTab(tab, fromPopup = false) {
  const tabId = tab?.id;
  const windowId = tab?.windowId;
  const token = {};
  const cancelled = 'Tab đã thay đổi. Hãy nhấn phím chụp lại.';
  async function verifyTab() {
    const [active] = await chrome.tabs.query({ active: true, windowId });
    if (captures.get(windowId) !== token || active?.id !== tabId || active.url !== tab.url) {
      throw new Error(cancelled);
    }
  }
  try {
    if (!tabId || !isCapturableUrl(tab.url)) {
      throw new Error('Hãy mở trang web cho phép tiện ích hoạt động rồi thử lại.');
    }
    captures.set(windowId, token);
    await pendingWrite;
    const settings = await readSettings();
    await verifyTab();
    // Inject only on demand. Bind all subsequent messages to this exact document.
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId }, files: ['lib/markdown-math.js', 'content.js'],
    }).catch(() => []);
    const documentId = injection?.documentId;
    if (!documentId) throw new Error(tab.url.startsWith('file:')
      ? 'Hãy bật quyền truy cập URL tệp. Trình xem PDF có thể chặn tiện ích.'
      : 'Trình duyệt không cho phép chụp trên trang này.');
    const send = message => chrome.tabs.sendMessage(tabId, message, { documentId });
    const ready = await send({ type: 'SNAPASK_END_SESSION' });
    if (!ready?.ok) throw new Error(cancelled);
    // Allow the old overlay and popup to disappear before reading the frame.
    if (fromPopup || ready.hadOverlay) await new Promise(r => setTimeout(r, fromPopup ? 120 : 55));
    await verifyTab();
    const screenshotDataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
    await verifyTab();
    const res = await send({
      type: 'SNAPASK_OPEN_OVERLAY', screenshotDataUrl, config: buildSessionConfigForContent(settings),
    });
    if (!res?.ok) throw new Error(cancelled);
    await chrome.action.setBadgeText({ tabId, text: '' });
    await chrome.action.setTitle({ tabId, title: chrome.runtime.getManifest().action.default_title });
    return { ok: true };
  } catch (e) {
    const error = e.message || 'Không thể chụp tab này.';
    if (tabId && (!captures.has(windowId) || captures.get(windowId) === token)) {
      await Promise.allSettled([
        chrome.action.setBadgeText({ tabId, text: '!' }),
        chrome.action.setBadgeBackgroundColor({ tabId, color: '#dc2626' }),
        chrome.action.setTitle({ tabId, title: 'SnapAsk AI — ' + error }),
      ]);
      setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {}), 3000);
    }
    return { ok: false, error };
  } finally {
    if (captures.get(windowId) === token) captures.delete(windowId);
  }
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'snap-capture') return;
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && active?.id !== tab.id) return;
  await triggerCaptureOnTab(active);
});

function displayError(error, key) {
  let text = String(error?.message || 'Không thể hoàn thành yêu cầu.');
  if (key) text = text.replaceAll(key, '••••');
  return text.replace(/\b(?:sk-|gsk_|AIza)[\w-]{6,}/g, '••••').slice(0, 480);
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'snapask-stream' || !isContent(port.sender)) {
    port.disconnect();
    return;
  }
  let active;
  const stop = () => {
    active?.controller.abort();
    active = null;
  };
  port.onDisconnect.addListener(stop);
  port.onMessage.addListener(async msg => {
    if (msg?.type === 'ABORT' && msg.requestId === active?.id) return stop();
    if (msg?.type !== 'ASK' || !msg.requestId) return;
    stop();
    const controller = new AbortController();
    const requestId = msg.requestId;
    active = { id: requestId, controller };
    let key;
    let timer;
    let timeout;
    const post = payload => {
      if (active?.controller !== controller) return;
      try { port.postMessage({ ...payload, requestId }); } catch { stop(); }
    };
    const armTimeout = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        post({ type: 'ERROR', error: 'AI không phản hồi trong 90 giây. Hãy thử lại.' });
        controller.abort();
      }, 90000);
    };
    let buffered = '';
    function flush() {
      clearTimeout(timer);
      timer = null;
      if (buffered && !controller.signal.aborted) post({ type: 'DELTA', text: buffered });
      buffered = '';
    }
    try {
      await pendingWrite;
      const settings = await readSettings();
      if (controller.signal.aborted) return;
      if (msg.side === 1 && !settings.dualMode) {
        throw new Error('Chế độ hai AI đã tắt. Hãy chụp lại để dùng một AI.');
      }
      const selected = checkSelection(settings, msg.keyId, msg.model, msg.provider);
      key = selected.apiKey.trim();
      armTimeout();
      await streamChatCompletion({
        provider: selected.provider, apiKey: key, model: msg.model,
        systemPrompt: settings.systemPrompt, messages: msg.messages, signal: controller.signal,
        onDelta: text => {
          if (controller.signal.aborted) return;
          armTimeout();
          buffered += text;
          if (!timer) timer = setTimeout(flush, 32);
        },
      });
      flush();
      if (!controller.signal.aborted) post({ type: 'DONE', provider: selected.provider, model: msg.model });
    } catch (e) {
      flush();
      if (!controller.signal.aborted) post({ type: 'ERROR', error: displayError(e, key), billing: e.billing === true });
    } finally {
      clearTimeout(timeout);
      clearTimeout(timer);
      if (active?.controller === controller) active = null;
    }
  });
});

async function route(message, sender) {
  const popup = sender?.id === chrome.runtime.id &&
    sender.url?.split(/[?#]/)[0] === chrome.runtime.getURL('popup.html');
  const content = isContent(sender);
  if (!popup && !(content && ['UPDATE_ACTIVE_MODEL', 'OPEN_OPTIONS'].includes(message?.type))) {
    throw new Error('Không có quyền truy cập.');
  }
  switch (message.type) {
    case 'GET_SETTINGS':
      await pendingWrite;
      return { ok: true, settings: await readSettings() };
    case 'SAVE_SETTINGS':
      return { ok: true, settings: await saveSettings(message.patch, message.keysRevision) };
    case 'UPDATE_ACTIVE_MODEL':
      if (!message.keyId || !message.model) throw new Error('Hãy chọn key và model.');
      await saveSettings(message.side === 1
        ? { secondKeyId: message.keyId, secondModel: message.model }
        : { activeKeyId: message.keyId, activeModel: message.model });
      return { ok: true };
    case 'START_CAPTURE': {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id !== message.tabId) throw new Error('Tab đã thay đổi.');
      return triggerCaptureOnTab(tab, true);
    }
    case 'FETCH_MODELS':
      return { ok: true, models: await fetchProviderModels(message.provider, message.apiKey) };
    case 'TEST_KEY': {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      try {
        const preview = await streamChatCompletion({
          provider: message.provider, apiKey: message.apiKey.trim(), model: message.model.trim(),
          systemPrompt: 'Trả lời cực ngắn gọn.',
          messages: [{ role: 'user', text: 'Hãy trả lời đúng một từ: OK' }],
          signal: ctrl.signal, onDelta: () => {},
        });
        return { ok: true, preview: preview.trim().slice(0, 60) };
      } finally { clearTimeout(timer); }
    }
    case 'OPEN_OPTIONS':
      await chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?page=options#api') });
      return { ok: true };
    case 'OPEN_SHORTCUTS':
      await chrome.tabs.create({ url: /Edg\//.test(navigator.userAgent)
        ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts' });
      return { ok: true };
    default:
      throw new Error('Yêu cầu không hợp lệ.');
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  route(message, sender).then(respond, e => respond({
    ok: false, error: ['AbortError', 'TimeoutError'].includes(e.name)
      ? 'Hết thời gian chờ. Hãy thử lại.' : displayError(e, message?.apiKey),
  }));
  return true;
});
