import {
  DEFAULT_PROMPTS,
  DEFAULT_SETTINGS,
  DEFAULT_SYSTEM_PROMPT,
  PROVIDERS,
  buildKeyModelCatalog,
  createKeyId,
  createPromptId,
  getModelsForKey,
  resolveActiveSelection,
  resolveSecondSelection,
} from './lib/config.js';

let settings = { ...DEFAULT_SETTINGS };
let editingKeyId = null;
let editingKeyDraft = null; // temporary customModels/fetchedModels while editing
let editingPromptId = null;
let toastTimer = null;
let saveQueue = Promise.resolve();
let choosingSecond = false;

// Full-page options mode detection
if (new URLSearchParams(location.search).get('page') === 'options') {
  document.body.classList.add('options-page');
}

const el = {
  btnCaptureNow: document.getElementById('btn-capture-now'),
  toast: document.getElementById('status-toast'),
  tabs: document.querySelectorAll('.tab'),
  panels: document.querySelectorAll('.tab-panel'),

  // General tab
  radioInstant: document.getElementById('radio-instant'),
  resendImage: document.getElementById('resend-image'),
  radioManual: document.getElementById('radio-manual'),
  cardModeInstant: document.getElementById('card-mode-instant'),
  cardModeManual: document.getElementById('card-mode-manual'),
  instantPromptBox: document.getElementById('instant-prompt-box'),
  selectDefaultPrompt: document.getElementById('select-default-prompt'),
  inputCustomInstant: document.getElementById('input-custom-instant'),
  quickModelSelect: document.getElementById('quick-model-select'),
  dualMode: document.getElementById('dual-mode'),
  secondModel: document.getElementById('second-model-select'),
  dualSettings: document.getElementById('dual-settings'),
  dualNotice: document.getElementById('dual-notice'),
  modelNote: document.getElementById('model-note'),
  noKeyHint: document.getElementById('no-key-hint'),
  btnGotoApi: document.getElementById('btn-goto-api'),
  btnShortcuts: document.getElementById('btn-shortcuts'),

  // API tab
  btnAddKey: document.getElementById('btn-add-key'),
  keysList: document.getElementById('keys-list'),
  keyForm: document.getElementById('key-form'),
  keyFormTitle: document.getElementById('key-form-title'),
  providerKeyLink: document.getElementById('provider-key-link'),
  kfProvider: document.getElementById('kf-provider'),
  kfLabel: document.getElementById('kf-label'),
  kfApiKey: document.getElementById('kf-apikey'),
  btnToggleSecret: document.getElementById('btn-toggle-secret'),
  btnFetchModels: document.getElementById('btn-fetch-models'),
  kfModel: document.getElementById('kf-model'),
  kfCustomModel: document.getElementById('kf-custom-model'),
  btnAddCustomModel: document.getElementById('btn-add-custom-model'),
  kfTestResult: document.getElementById('kf-test-result'),
  btnTestKey: document.getElementById('btn-test-key'),
  btnCancelKey: document.getElementById('btn-cancel-key'),
  btnSaveKey: document.getElementById('btn-save-key'),

  // Prompts tab
  btnAddPrompt: document.getElementById('btn-add-prompt'),
  promptsList: document.getElementById('prompts-list'),
  promptForm: document.getElementById('prompt-form'),
  promptFormTitle: document.getElementById('prompt-form-title'),
  pfLabel: document.getElementById('pf-label'),
  pfText: document.getElementById('pf-text'),
  btnCancelPrompt: document.getElementById('btn-cancel-prompt'),
  btnSavePrompt: document.getElementById('btn-save-prompt'),
  btnResetPrompts: document.getElementById('btn-reset-prompts'),
  systemPromptInput: document.getElementById('system-prompt-input'),
};

// --- Helpers ---

async function sendBg(msg) {
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch (err) {
    return { ok: false, error: err?.message || 'Lỗi kết nối background worker.' };
  }
}

function savePatch(patch, toastText = '') {
  const revision = settings.keysRevision;
  const save = async () => {
    const wasDual = settings.dualMode;
    const res = await sendBg({ type: 'SAVE_SETTINGS', patch, keysRevision: revision });
    if (!res?.ok || !res.settings) {
      renderAll();
      showToast(res?.error || 'Không lưu được cài đặt. Hãy thử lại.', true);
      return false;
    }
    settings = res.settings;
    renderAll();
    if (wasDual && !settings.dualMode && patch.dualMode !== false) {
      showToast('Đã tắt chế độ hai AI vì lựa chọn cũ không còn hợp lệ.', true);
    } else if (toastText) showToast(toastText);
    return true;
  };
  saveQueue = saveQueue.then(save, save);
  return saveQueue;
}

function showToast(text, isError = false) {
  clearTimeout(toastTimer);
  el.toast.textContent = text;
  el.toast.className = isError ? 'toast error' : 'toast';
  toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, 3000);
}

function maskKey(key) {
  const s = String(key || '');
  if (s.length <= 10) return '••••••••';
  return `${s.slice(0, 5)}••••${s.slice(-4)}`;
}

function switchTab(tabName) {
  el.tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === tabName));
  el.panels.forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
}

// --- Rendering ---

function renderAll() {
  renderGeneralTab();
  renderKeysTab();
  renderPromptsTab();
}

function renderGeneralTab() {
  const isInstant = settings.sendMode === 'instant';
  el.resendImage.checked = settings.resendImage !== false;
  el.radioInstant.checked = isInstant;
  el.radioManual.checked = !isInstant;
  el.cardModeInstant.classList.toggle('selected', isInstant);
  el.cardModeManual.classList.toggle('selected', !isInstant);
  el.instantPromptBox.classList.toggle('hidden', !isInstant);

  // Default prompt select for instant mode
  const prompts = Array.isArray(settings.prompts) ? settings.prompts : DEFAULT_PROMPTS;
  el.selectDefaultPrompt.innerHTML = '';
  for (const p of prompts) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.label;
    el.selectDefaultPrompt.appendChild(opt);
  }
  if (prompts.some((p) => p.id === settings.defaultPromptId)) {
    el.selectDefaultPrompt.value = settings.defaultPromptId;
  }
  if (document.activeElement !== el.inputCustomInstant) {
    el.inputCustomInstant.value = settings.customInstantPrompt || '';
  }

  // Quick model dropdown
  const catalog = buildKeyModelCatalog(settings);
  const active = resolveActiveSelection(settings);
  fillModelSelect(el.quickModelSelect, catalog, active.keyRecord?.id, active.model);
  el.noKeyHint.classList.toggle('hidden', catalog.length > 0);
  el.dualMode.disabled = !catalog.length;
  el.dualMode.checked = !!catalog.length &&
    (choosingSecond || (settings.dualMode === true && !!resolveSecondSelection(settings)));
  renderDualControls();
}

function displayName(m) {
  return (m.free ? 'FREE · ' : '') + m.label;
}

function fillModelSelect(select, catalog, keyId, model, exclude = null) {
  select.replaceChildren();
  for (const group of catalog) {
    const og = document.createElement('optgroup');
    og.label = group.providerName + ' — ' + group.label;
    for (const m of group.models) {
      if (group.provider === exclude?.keyRecord?.provider && m.id === exclude.model) continue;
      const opt = new Option((m.free ? 'FREE · ' : '') + group.providerName + ' · ' + m.label,
        group.id + '||' + m.id);
      opt.title = m.id;
      og.appendChild(opt);
    }
    if (og.children.length) select.appendChild(og);
  }
  select.disabled = select.options.length === 0;
  if (select.disabled || !keyId) {
    const label = !exclude ? 'Chưa có API key nào' :
      select.disabled ? 'Cần thêm model hoặc key khác' : 'Chọn AI thứ hai…';
    const prompt = new Option(label, '');
    prompt.disabled = true;
    select.prepend(prompt);
    select.value = '';
  } else {
    select.value = keyId + '||' + model;
  }
}

function renderDualControls() {
  const enabled = el.dualMode.checked;
  el.dualSettings.classList.toggle('hidden', !enabled);
  document.querySelector('label[for="quick-model-select"]').textContent = enabled ? 'AI bên trái' : 'AI chính';
  if (!enabled) return;
  const second = choosingSecond ? null : resolveSecondSelection(settings);
  fillModelSelect(el.secondModel, buildKeyModelCatalog(settings), second?.keyId,
    second?.model, resolveActiveSelection(settings));
  el.dualNotice.textContent = (second ? '' : 'Chọn AI thứ hai để kích hoạt. ') +
    'Mỗi câu hỏi được gửi đến cả hai AI với cùng ảnh ban đầu. Mỗi bên có thể tính phí riêng.';
}

function renderKeysTab() {
  const keys = Array.isArray(settings.apiKeys) ? settings.apiKeys : [];
  const active = resolveActiveSelection(settings);
  el.keysList.innerHTML = '';

  if (keys.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML =
      'Chưa có API key nào.<br>Nhấn <strong>+ Thêm key</strong> để cấu hình Gemini, OpenAI, Claude, Groq hoặc OpenRouter.';
    el.keysList.appendChild(empty);
    return;
  }

  for (const k of keys) {
    const meta = PROVIDERS[k.provider] || PROVIDERS.gemini;
    const isActive = active.keyRecord?.id === k.id;
    const item = document.createElement('div');
    item.className = `key-item ${isActive ? 'active' : ''}`;

    const top = document.createElement('div');
    top.className = 'key-item-top';

    const left = document.createElement('div');
    left.className = 'key-meta';
    const tag = document.createElement('span');
    tag.className = 'provider-tag';
    tag.style.background = meta.color;
    tag.textContent = meta.name;
    const title = document.createElement('span');
    title.className = 'key-title';
    title.textContent = k.label || meta.fullName;
    left.appendChild(tag);
    left.appendChild(title);
    top.appendChild(left);

    if (isActive) {
      const badge = document.createElement('span');
      badge.className = 'chip-active';
      badge.textContent = 'Đang dùng';
      top.appendChild(badge);
    }

    const sub = document.createElement('div');
    sub.className = 'key-sub';
    const displayModel = isActive ? active.model : (k.preferredModel || getModelsForKey(k)[0]?.id || meta.defaultModel);
    sub.textContent = `${maskKey(k.apiKey)} · ${displayModel}`;
    if (getModelsForKey(k).some(m => m.id === displayModel && m.free)) {
      const badge = document.createElement('span');
      badge.className = 'free-chip';
      badge.textContent = 'FREE';
      sub.append(' ', badge);
    }
    if (settings.dualMode && settings.secondKeyId === k.id) {
      const right = document.createElement('div');
      right.className = 'key-sub';
      right.textContent = 'AI bên phải · ' + settings.secondModel;
      sub.appendChild(right);
    }

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    if (!isActive) {
      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'btn-small primary';
      useBtn.textContent = 'Chọn dùng';
      useBtn.addEventListener('click', () => {
        const nextModel = k.preferredModel || getModelsForKey(k)[0]?.id || meta.defaultModel;
        savePatch({ activeKeyId: k.id, activeModel: nextModel }, `Đã chuyển sang ${k.label || meta.name}`);
      });
      actions.appendChild(useBtn);
    }

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-small';
    editBtn.textContent = 'Sửa';
    editBtn.addEventListener('click', () => openKeyForm(k));
    actions.appendChild(editBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-small danger';
    delBtn.textContent = 'Xóa';
    delBtn.addEventListener('click', () => {
      if (!confirm('Xóa key “' + (k.label || meta.name) + '” khỏi máy này?')) return;
      const nextKeys = keys.filter((x) => x.id !== k.id);
      const patch = { apiKeys: nextKeys };
      if (settings.activeKeyId === k.id) {
        patch.activeKeyId = nextKeys[0]?.id || '';
        patch.activeModel = nextKeys[0]?.preferredModel || getModelsForKey(nextKeys[0])[0]?.id || '';
      }
      savePatch(patch, 'Đã xóa API key').then(saved => {
        if (saved && editingKeyId === k.id) closeKeyForm();
      });
    });
    actions.appendChild(delBtn);

    item.appendChild(top);
    item.appendChild(sub);
    item.appendChild(actions);
    el.keysList.appendChild(item);
  }
}

function openKeyForm(existingKey = null) {
  editingKeyId = existingKey?.id || null;
  const provider = existingKey?.provider || 'gemini';
  editingKeyDraft = {
    customModels: Array.isArray(existingKey?.customModels) ? [...existingKey.customModels] : [],
    fetchedModels: Array.isArray(existingKey?.fetchedModels) ? [...existingKey.fetchedModels] : [],
  };

  el.keyFormTitle.textContent = existingKey ? 'Chỉnh sửa API Key' : 'Thêm API Key mới';
  el.kfProvider.value = provider;
  el.kfLabel.value = existingKey?.label || '';
  el.kfApiKey.value = existingKey?.apiKey || '';
  el.kfApiKey.type = 'password';
  el.kfCustomModel.value = '';
  el.kfTestResult.classList.add('hidden');

  updateProviderFormMeta(existingKey?.preferredModel || PROVIDERS[provider].defaultModel);
  el.keyForm.classList.remove('hidden');
  if (!document.body.classList.contains('options-page')) {
    el.keyForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function closeKeyForm() {
  editingKeyId = null;
  editingKeyDraft = null;
  el.kfApiKey.value = '';
  el.kfApiKey.type = 'password';
  el.keyForm.classList.add('hidden');
}

function updateProviderFormMeta(selectedModelId = '') {
  const provider = el.kfProvider.value;
  const meta = PROVIDERS[provider] || PROVIDERS.gemini;
  el.providerKeyLink.href = meta.keyUrl;
  el.kfApiKey.placeholder = meta.keyPlaceholder;
  el.modelNote.textContent = provider === 'openrouter'
    ? 'Free Router tự chọn model miễn phí có hỗ trợ yêu cầu. Ảnh có thể được chuyển đến nhà cung cấp khác qua OpenRouter.'
    : 'FREE là model có gói miễn phí theo hạn mức. Kiểm tra gói tài khoản trước khi dùng.';

  const models = getModelsForKey({
    provider,
    customModels: editingKeyDraft?.customModels || [],
    fetchedModels: editingKeyDraft?.fetchedModels || [],
  });

  el.kfModel.innerHTML = '';
  for (const m of models) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = displayName(m);
    opt.title = m.id;
    el.kfModel.appendChild(opt);
  }

  if (selectedModelId && models.some((m) => m.id === selectedModelId)) {
    el.kfModel.value = selectedModelId;
  } else if (models.length > 0) {
    el.kfModel.value = models[0].id;
  }
}

function renderPromptsTab() {
  const prompts = Array.isArray(settings.prompts) ? settings.prompts : DEFAULT_PROMPTS;
  el.promptsList.innerHTML = '';

  for (const p of prompts) {
    const item = document.createElement('div');
    item.className = 'prompt-item';

    const top = document.createElement('div');
    top.className = 'key-item-top';
    const title = document.createElement('span');
    title.className = 'key-title';
    title.textContent = p.label;

    const btns = document.createElement('div');
    btns.className = 'item-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-small';
    editBtn.textContent = 'Sửa';
    editBtn.addEventListener('click', () => openPromptForm(p));
    btns.appendChild(editBtn);

    if (prompts.length > 1) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-small danger';
      delBtn.textContent = 'Xóa';
      delBtn.addEventListener('click', () => {
        const next = prompts.filter((x) => x.id !== p.id);
        const patch = { prompts: next };
        if (settings.defaultPromptId === p.id) {
          patch.defaultPromptId = next[0]?.id || '';
        }
        savePatch(patch, 'Đã xóa prompt mẫu');
      });
      btns.appendChild(delBtn);
    }

    top.appendChild(title);
    top.appendChild(btns);

    const desc = document.createElement('div');
    desc.className = 'prompt-desc';
    desc.textContent = p.text;

    item.appendChild(top);
    item.appendChild(desc);
    el.promptsList.appendChild(item);
  }

  if (document.activeElement !== el.systemPromptInput) {
    el.systemPromptInput.value = settings.systemPrompt || DEFAULT_SYSTEM_PROMPT;
  }
}

function openPromptForm(existing = null) {
  editingPromptId = existing?.id || null;
  el.promptFormTitle.textContent = existing ? 'Chỉnh sửa prompt mẫu' : 'Thêm prompt mẫu';
  el.pfLabel.value = existing?.label || '';
  el.pfText.value = existing?.text || '';
  el.promptForm.classList.remove('hidden');
  el.pfLabel.focus();
}

function closePromptForm() {
  editingPromptId = null;
  el.promptForm.classList.add('hidden');
}

// --- Event Binding ---

function bindEvents() {
  // Capture button
  el.btnCaptureNow.addEventListener('click', async () => {
    await saveQueue;
    const isOptionsPage = document.body.classList.contains('options-page');
    if (isOptionsPage) {
      showToast('Hãy mở trang cần chụp và dùng phím tắt hoặc biểu tượng SnapAsk AI.');
      return;
    }
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    // Fire capture message with fromPopup: true so background waits briefly for popup close
    chrome.runtime.sendMessage({
      type: 'START_CAPTURE',
      tabId: tab?.id,
      fromPopup: true,
    }).catch(() => {});
    window.close();
  });

  // Tabs
  el.tabs.forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  // General tab events
  const onModeChange = () => {
    const mode = el.radioInstant.checked ? 'instant' : 'manual';
    savePatch(
      { sendMode: mode },
      mode === 'instant' ? 'Đã bật: Gửi ngay khi thả chuột' : 'Đã bật: Chờ bấm gửi / chọn prompt'
    );
  };
  el.resendImage.addEventListener('change', () => {
    savePatch({ resendImage: el.resendImage.checked }, 'Đã cập nhật cách gửi ảnh');
  });
  el.radioInstant.addEventListener('change', onModeChange);
  el.radioManual.addEventListener('change', onModeChange);

  el.selectDefaultPrompt.addEventListener('change', () => {
    savePatch({ defaultPromptId: el.selectDefaultPrompt.value });
  });
  el.inputCustomInstant.addEventListener('change', () => {
    savePatch({ customInstantPrompt: el.inputCustomInstant.value.trim() }, 'Đã lưu prompt tự gửi');
  });

  el.dualMode.addEventListener('change', () => {
    choosingSecond = el.dualMode.checked && !resolveSecondSelection(settings);
    renderDualControls();
    if (choosingSecond) {
      el.secondModel.focus();
      return;
    }
    savePatch({ dualMode: el.dualMode.checked },
      el.dualMode.checked ? 'Đã bật chế độ hai AI' : 'Đã chuyển sang một AI');
  });
  el.secondModel.addEventListener('change', () => {
    const [secondKeyId, secondModel] = el.secondModel.value.split('||');
    if (secondKeyId && secondModel) {
      choosingSecond = false;
      savePatch({ dualMode: true, secondKeyId, secondModel }, 'Đã bật chế độ hai AI');
    }
  });
  el.quickModelSelect.addEventListener('change', () => {
    const [keyId, model] = String(el.quickModelSelect.value || '').split('||');
    if (keyId && model) {
      savePatch({ activeKeyId: keyId, activeModel: model }, 'Đã đổi model đang dùng');
    }
  });

  el.btnGotoApi.addEventListener('click', () => switchTab('api'));
  el.btnShortcuts.addEventListener('click', () => {
    sendBg({ type: 'OPEN_SHORTCUTS' });
  });

  // API key form events
  el.btnAddKey.addEventListener('click', () => openKeyForm(null));
  el.btnCancelKey.addEventListener('click', closeKeyForm);

  el.kfApiKey.addEventListener('input', () => {
    if (editingKeyDraft) {
      const { customModels, fetchedModels } = editingKeyDraft;
      editingKeyDraft = { customModels, fetchedModels: [] };
      if (fetchedModels.length) updateProviderFormMeta(el.kfModel.value);
    }
    el.kfTestResult.classList.add('hidden');
  });
  el.kfModel.addEventListener('change', () => el.kfTestResult.classList.add('hidden'));
  el.kfProvider.addEventListener('change', () => {
    el.kfApiKey.value = '';
    el.kfApiKey.type = 'password';
    editingKeyDraft = { customModels: [], fetchedModels: [] };
    updateProviderFormMeta(PROVIDERS[el.kfProvider.value]?.defaultModel || '');
    el.kfTestResult.classList.add('hidden');
  });

  el.btnToggleSecret.addEventListener('click', () => {
    el.kfApiKey.type = el.kfApiKey.type === 'password' ? 'text' : 'password';
  });

  el.btnAddCustomModel.addEventListener('click', () => {
    const customId = el.kfCustomModel.value.trim();
    if (customId.includes('||')) return showToast('Tên model không hợp lệ.', true);
    if (!customId) return;
    if (!editingKeyDraft) editingKeyDraft = { customModels: [], fetchedModels: [] };
    if (!editingKeyDraft.customModels.includes(customId)) {
      editingKeyDraft.customModels.unshift(customId);
    }
    el.kfCustomModel.value = '';
    updateProviderFormMeta(customId);
  });

  el.btnFetchModels.addEventListener('click', async () => {
    const apiKey = el.kfApiKey.value.trim();
    const provider = el.kfProvider.value;
    if (!apiKey) {
      el.kfTestResult.textContent = 'Vui lòng nhập API key trước khi tải danh sách model.';
      el.kfTestResult.className = 'test-result error';
      return;
    }
    el.btnFetchModels.textContent = 'Đang tải…';
    el.btnFetchModels.disabled = true;
    const draft = editingKeyDraft;
    const res = await sendBg({ type: 'FETCH_MODELS', provider, apiKey });
    el.btnFetchModels.textContent = 'Tải model từ API';
    el.btnFetchModels.disabled = false;
    if (!draft || draft !== editingKeyDraft) return;

    if (!res?.ok) {
      el.kfTestResult.textContent = res?.error || 'Không tải được danh sách model.';
      el.kfTestResult.className = 'test-result error';
      return;
    }

    const prevModel = el.kfModel.value;
    editingKeyDraft.fetchedModels = res.models || [];
    if (!editingKeyDraft.fetchedModels.length) {
      el.kfTestResult.textContent = 'Không tìm thấy model phù hợp. Bạn có thể nhập tên model thủ công.';
      el.kfTestResult.className = 'test-result error';
      return;
    }
    const keep = prevModel === PROVIDERS[provider].defaultModel ||
      editingKeyDraft.fetchedModels.some(m => m.id === prevModel) ||
      editingKeyDraft.customModels.includes(prevModel);
    updateProviderFormMeta(keep ? prevModel : editingKeyDraft.fetchedModels[0].id);
    el.kfTestResult.textContent = `Đã tải thành công ${editingKeyDraft.fetchedModels.length} model từ API!`;
    el.kfTestResult.className = 'test-result ok';
  });

  el.btnTestKey.addEventListener('click', async () => {
    const apiKey = el.kfApiKey.value.trim();
    const provider = el.kfProvider.value;
    const model = el.kfModel.value;
    if (!apiKey) {
      el.kfTestResult.textContent = 'Vui lòng nhập API key trước khi kiểm tra.';
      el.kfTestResult.className = 'test-result error';
      return;
    }
    el.btnTestKey.textContent = 'Đang test…';
    el.btnTestKey.disabled = true;
    const draft = editingKeyDraft;
    const res = await sendBg({ type: 'TEST_KEY', provider, apiKey, model });
    el.btnTestKey.textContent = 'Kiểm tra';
    el.btnTestKey.disabled = false;
    if (!draft || draft !== editingKeyDraft || model !== el.kfModel.value) return;

    if (res?.ok) {
      el.kfTestResult.textContent = `Kết nối thành công với ${model}! (${res.preview || 'OK'})`;
      el.kfTestResult.className = 'test-result ok';
    } else {
      el.kfTestResult.textContent = res?.error || 'Kết nối thất bại.';
      el.kfTestResult.className = 'test-result error';
    }
  });

  el.btnSaveKey.addEventListener('click', async () => {
    const provider = el.kfProvider.value;
    const apiKey = el.kfApiKey.value.trim();
    if (!apiKey) {
      el.kfTestResult.textContent = 'API key không được để trống.';
      el.kfTestResult.className = 'test-result error';
      return;
    }
    const label = el.kfLabel.value.trim() || `${PROVIDERS[provider].name} key`;
    const preferredModel = el.kfModel.value || PROVIDERS[provider].defaultModel;
    const keys = Array.isArray(settings.apiKeys) ? [...settings.apiKeys] : [];

    // An open chat must never silently use a replacement credential.
    const old = keys.find(k => k.id === editingKeyId);
    const savedId = old && old.apiKey === apiKey && old.provider === provider
      ? old.id : createKeyId();
    const record = {
      id: savedId,
      provider,
      label,
      apiKey,
      preferredModel,
      customModels: editingKeyDraft?.customModels || [],
      fetchedModels: editingKeyDraft?.fetchedModels || [],
    };

    if (editingKeyId) {
      const idx = keys.findIndex((k) => k.id === editingKeyId);
      if (idx !== -1) keys[idx] = record;
      else keys.push(record);
    } else {
      keys.push(record);
    }

    const patch = { apiKeys: keys };
    if (!settings.activeKeyId || editingKeyId === settings.activeKeyId || keys.length === 1) {
      patch.activeKeyId = savedId;
      patch.activeModel = preferredModel;
    }

    const draft = editingKeyDraft;
    el.btnSaveKey.disabled = true;
    try {
      if (await savePatch(patch, 'Đã lưu API key!') && editingKeyDraft === draft) closeKeyForm();
    } finally {
      el.btnSaveKey.disabled = false;
    }
  });

  // Prompts tab events
  el.btnAddPrompt.addEventListener('click', () => openPromptForm(null));
  el.btnCancelPrompt.addEventListener('click', closePromptForm);

  el.btnSavePrompt.addEventListener('click', async () => {
    const label = el.pfLabel.value.trim();
    const text = el.pfText.value.trim();
    if (!label || !text) {
      showToast('Vui lòng nhập đầy đủ tên nút và nội dung prompt.', true);
      return;
    }
    const prompts = Array.isArray(settings.prompts) ? [...settings.prompts] : [...DEFAULT_PROMPTS];
    if (editingPromptId) {
      const idx = prompts.findIndex((p) => p.id === editingPromptId);
      if (idx !== -1) prompts[idx] = { id: editingPromptId, label, text };
    } else {
      prompts.push({ id: createPromptId(), label, text });
    }
    if (await savePatch({ prompts }, 'Đã lưu prompt mẫu')) closePromptForm();
  });

  el.btnResetPrompts.addEventListener('click', () => {
    if (!confirm('Khôi phục lời nhắc hệ thống và thay thế tất cả mẫu hiện tại?')) return;
    savePatch(
      {
        prompts: DEFAULT_PROMPTS,
        defaultPromptId: DEFAULT_PROMPTS[0].id,
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
      },
      'Đã khôi phục prompt mặc định'
    );
  });

  el.systemPromptInput.addEventListener('change', () => {
    savePatch({ systemPrompt: el.systemPromptInput.value.trim() || DEFAULT_SYSTEM_PROMPT }, 'Đã lưu System Prompt');
  });
}

// --- Init ---

async function init() {
  document.querySelector('.app').inert = true;
  const res = await sendBg({ type: 'GET_SETTINGS' });
  if (res?.ok && res.settings) {
    settings = { ...DEFAULT_SETTINGS, ...res.settings };
  } else {
    el.toast.textContent = res?.error || 'Không thể tải cài đặt. Vui lòng mở lại tiện ích.';
    el.toast.className = 'toast error';
    return;
  }
  bindEvents();
  document.querySelector('.app').inert = false;
  renderAll();
  chrome.commands.getAll().then(commands => {
    const key = commands.find(c => c.name === 'snap-capture')?.shortcut || 'Chưa gán phím';
    for (const element of document.querySelectorAll('kbd.shortcut-badge, .info-label kbd')) {
      element.textContent = key;
    }
    document.querySelector('.capture-btn span').textContent = 'Chụp vùng màn hình ngay';
  }).catch(() => {});

  if (location.hash === '#api') {
    switchTab('api');
    if ((settings.apiKeys || []).length === 0) {
      openKeyForm(null);
    }
  } else if (location.hash === '#prompts') {
    switchTab('prompts');
  }
}

init();
