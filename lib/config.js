/**
 * Shared provider metadata, curated Vision-capable models,
 * prompt templates, and default settings for SnapAsk AI.
 */

// Standard image/text models with a published free tier. See README for sources.
const GEMINI_FREE = new Set([
  'gemini-helium', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite',
]);

export const PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    fullName: 'Google Gemini',
    color: '#4f46e5',
    keyPlaceholder: 'AIzaSy...',
    keyUrl: 'https://aistudio.google.com/apikey',
    defaultModel: 'gemini-helium',
    models: [
      { id: 'gemini-helium', label: 'Gemini Helium (Khuyên dùng • nhanh)' },
      { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Suy luận mạnh)' },
      { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Chuyên sâu)' },
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Tiết kiệm)' },
    ],
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    fullName: 'OpenAI (GPT)',
    color: '#0f766e',
    keyPlaceholder: 'sk-...',
    keyUrl: 'https://platform.openai.com/api-keys',
    defaultModel: 'gpt-6.1-terra',
    models: [
      { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra (Tối ưu ảnh & nhanh)' },
      { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol (Cân bằng)' },
      { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra (Suy luận mạnh)' },
      { id: 'gpt-6-luna', label: 'GPT-6 Luna (Tiết kiệm)' },
      { id: 'gpt-4o', label: 'GPT-4o (Legacy)' },
    ],
  },
  groq: {
    id: 'groq', name: 'Groq', fullName: 'Groq', color: '#dc5422',
    keyPlaceholder: 'gsk_...',
    keyUrl: 'https://console.groq.com/keys',
    defaultModel: 'qwen/qwen3.8-27b',
    models: [
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B' },
      { id: 'meta-models/muse-spark-open', label: 'Muse Spark Open' },
    ],
  },
  openrouter: {
    id: 'openrouter', name: 'OpenRouter', fullName: 'OpenRouter', color: '#4367cc',
    keyPlaceholder: 'sk-or-...',
    keyUrl: 'https://openrouter.ai/settings/keys',
    defaultModel: 'openrouter/free',
    models: [{ id: 'openrouter/free', label: 'Free Router (tự chọn model)' }],
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    fullName: 'Anthropic Claude',
    color: '#c2410c',
    keyPlaceholder: 'sk-ant-...',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    defaultModel: 'claude-sonnet-5-6',
    models: [
      { id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6' },
      { id: 'claude-opus-5-6', label: 'Claude Opus 5.6' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (Cân bằng)' },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (Chuyên sâu)' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (Siêu nhanh)' },
      { id: 'claude-fable-5-2', label: 'Claude Fable 5.2 (Suy luận cao)' },
    ],
  },
};

export const DEFAULT_PROMPTS = [
  {
    id: 'solve-detail',
    label: 'Giải chi tiết',
    text: 'Hãy đọc kỹ nội dung trong ảnh và giải bài tập / trả lời câu hỏi từng bước thật rõ ràng, dễ hiểu bằng tiếng Việt. Nêu rõ đáp án cuối cùng ở cuối.',
  },
  {
    id: 'answer-only',
    label: 'Chỉ đáp án',
    text: 'Hãy đọc câu hỏi trong ảnh và đưa ra đáp án đúng nhất thật ngắn gọn, chính xác (kèm 1 câu giải thích cực ngắn nếu cần).',
  },
  {
    id: 'hint-step',
    label: 'Gợi ý từng bước',
    text: 'Đừng đưa thẳng đáp án cuối cùng. Hãy gợi ý hướng tư duy và bước đầu tiên để tôi tự giải bài trong ảnh bằng tiếng Việt.',
  },
  {
    id: 'translate-explain',
    label: 'Dịch & giải thích',
    text: 'Hãy dịch chính xác nội dung trong ảnh sang tiếng Việt tự nhiên, sau đó giải thích các từ khóa hoặc khái niệm quan trọng.',
  },
];

export const DEFAULT_SYSTEM_PROMPT =
  'Bạn là trợ lý học tập và giải quyết vấn đề nhanh chóng, chính xác. Trả lời bằng tiếng Việt rõ ràng (giữ nguyên thuật ngữ chuyên ngành hoặc code khi cần). Dùng Markdown gọn gàng và công thức LaTeX ($...$ hoặc $$...$$) cho toán/lý/hóa. Không lan man.';

export const DEFAULT_SETTINGS = {
  sendMode: 'manual', // 'instant' | 'manual'
  defaultPromptId: 'solve-detail',
  customInstantPrompt: '', // If non-empty, overrides defaultPromptId text when sendMode === 'instant'
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  apiKeys: [], // [{ id, provider, label, apiKey, customModels: [], fetchedModels: [] }]
  activeKeyId: '',
  activeModel: '',
  dualMode: false,
  secondKeyId: '',
  secondModel: '',
  prompts: DEFAULT_PROMPTS,
  resendImage: true,
  maxImageDimension: 1600,
};

// No fallback to another key for the second AI. Both destinations must be explicit.
export function resolveSecondSelection(settings) {
  const primary = resolveActiveSelection(settings);
  const key = settings.apiKeys.find(k => k.id === settings.secondKeyId && k.apiKey);
  const model = settings.secondModel;
  if (!primary.keyRecord || !key || !getModelsForKey(key).some(m => m.id === model)) return null;
  if (primary.keyRecord.provider === key.provider && primary.model === model) return null;
  return { keyId: key.id, model };
}

export function createKeyId() {
  return `key_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createPromptId() {
  return `prm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Resolve all available models for a single API key record,
 * deduplicating curated + custom + live-fetched models.
 */
export function getModelsForKey(keyRecord) {
  if (!keyRecord || !PROVIDERS[keyRecord.provider]) return [];
  const provider = PROVIDERS[keyRecord.provider];
  const live = keyRecord.fetchedModels || [];
  const freeIds = new Set(live.filter(m => m?.free === true).map(m => m.id));
  const seen = new Set();
  const list = [];

  const push = (id, label, source) => {
    const cleanId = String(id || '').trim();
    if (!cleanId || seen.has(cleanId)) return;
    seen.add(cleanId);
    // FREE denotes an available free tier, never a balance check on the user's account.
    const free = (provider.id === 'gemini' && GEMINI_FREE.has(cleanId.replace(/^models\//, ''))) ||
      (provider.id === 'groq' && cleanId === 'qwen/qwen3.8-27b') ||
      (provider.id === 'openrouter' && (cleanId === 'openrouter/free' ||
        cleanId.endsWith(':free') || freeIds.has(cleanId)));
    list.push({ id: cleanId, label: label || cleanId, source, free });
  };

  for (const m of keyRecord.customModels || []) {
    push(typeof m === 'string' ? m : m.id, typeof m === 'string' ? `${m} (Tùy chỉnh)` : m.label, 'custom');
  }
  for (const m of live) {
    push(typeof m === 'string' ? m : m.id, typeof m === 'string' ? m : (m.label || m.id), 'api');
  }
  for (const m of provider.models) {
    push(m.id, live.length ? m.label + ' · Gợi ý' : m.label, 'curated');
  }
  return list;
}

/**
 * Resolve active { keyRecord, model } safely even if keys were edited/deleted.
 */
export function resolveActiveSelection(settings) {
  const keys = Array.isArray(settings?.apiKeys) ? settings.apiKeys : [];
  const usable = keys.filter((k) => k && k.apiKey && PROVIDERS[k.provider]);
  if (usable.length === 0) return { keyRecord: null, model: '' };

  let keyRecord = usable.find((k) => k.id === settings.activeKeyId) || usable[0];
  const models = getModelsForKey(keyRecord);
  const providerDefault = PROVIDERS[keyRecord.provider].defaultModel;

  let model = String(settings.activeModel || '').trim();
  if (!model || !models.some((m) => m.id === model)) {
    model = models[0]?.id || providerDefault;
  }

  return { keyRecord, model };
}

/**
 * Resolve the text used when "Gửi ngay khi thả chuột" mode runs.
 */
export function resolveInstantPromptText(settings) {
  const custom = String(settings?.customInstantPrompt || '').trim();
  if (custom) return custom;
  const prompts = Array.isArray(settings?.prompts) && settings.prompts.length > 0
    ? settings.prompts
    : DEFAULT_PROMPTS;
  const found = prompts.find((p) => p.id === settings?.defaultPromptId) || prompts[0];
  return found?.text || DEFAULT_PROMPTS[0].text;
}

/**
 * Build a grouped model switcher list across all configured API keys.
 */
export function buildKeyModelCatalog(settings) {
  const keys = Array.isArray(settings?.apiKeys) ? settings.apiKeys : [];
  return keys
    .filter((k) => k && k.apiKey && PROVIDERS[k.provider])
    .map((k) => ({
      id: k.id,
      provider: k.provider,
      providerName: PROVIDERS[k.provider].name,
      color: PROVIDERS[k.provider].color,
      label: k.label || PROVIDERS[k.provider].fullName,
      models: getModelsForKey(k),
    }));
}
