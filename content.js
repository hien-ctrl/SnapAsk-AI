(() => {
  if (window.__SNAPASK_CONTENT_LOADED__) return;
  window.__SNAPASK_CONTENT_LOADED__ = true;

  // --- Ephemeral In-Memory Session State (NEVER written to storage!) ---
  let hostEl = null;
  let shadowRoot = null;
  let overlayEl = null;
  let chatEl = null;
  let modelMenuEl = null;
  let lightboxEl = null;

  let config = null;
  let sessionImage = null; // { dataUrl, width, height }
  let panes = [];
  let choices = [];
  let menuSide = 0;
  let outsideListenerAttached = false;
  let keydownAttached = false;
  let modelMenuOpen = false;
  let dragCleanup = null;
  let generation = 0;
  let positionObserver = null;

  // --- Styles scoped to the chat ---
  const SHADOW_CSS = `
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }

    /* Capture Overlay */
    .overlay {
      position: fixed;
      inset: 0;
      pointer-events: auto;
      cursor: crosshair;
      touch-action: none;
      user-select: none;
      overflow: hidden;
      background-color: rgba(2, 6, 23, 0.25);
      background-size: 100% 100%;
      background-repeat: no-repeat;
    }

    .overlay > img { display: block; width: 100%; height: 100%; pointer-events: none; }
    .overlay.busy { cursor: progress; }
    .overlay.busy .overlay-hint { top: 50%; }

    .overlay-dim {
      position: fixed;
      inset: 0;
      background: rgba(2, 6, 23, 0.48);
      pointer-events: none;
    }

    .overlay-hint {
      position: fixed;
      top: 18px;
      left: 50%;
      transform: translateX(-50%);
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 16px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.92);
      color: #f8fafc;
      border: 1px solid rgba(148, 163, 184, 0.32);
      box-shadow: 0 12px 32px rgba(2, 6, 23, 0.5);
      font-size: 13px;
      font-weight: 500;
      pointer-events: none;
      backdrop-filter: blur(8px);
      white-space: nowrap;
    }

    .hint-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #818cf8;
      box-shadow: 0 0 0 3px rgba(129, 140, 248, 0.28);
    }

    .hint-kbd {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.14);
      color: #e2e8f0;
    }

    .sel-rect {
      position: fixed;
      border: 2px solid #818cf8;
      border-radius: 3px;
      box-shadow: 0 0 0 9999px rgba(2, 6, 23, 0.52), 0 0 0 1px rgba(255, 255, 255, 0.65) inset;
      pointer-events: none;
      display: none;
    }

    .sel-rect.active {
      display: block;
    }

    .sel-size {
      position: absolute;
      bottom: -26px;
      right: 0;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.92);
      color: #e2e8f0;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      border: 1px solid rgba(148, 163, 184, 0.3);
    }

    /* Floating Ephemeral Chat Window */
    .chat {
      position: fixed;
      width: 438px;
      max-width: calc(100vw - 24px);
      max-height: min(640px, calc(100vh - 24px));
      display: flex;
      flex-direction: column;
      pointer-events: auto;
      background: #0f172a;
      color: #f1f5f9;
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 16px;
      box-shadow: 0 24px 64px rgba(2, 6, 23, 0.62), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
      overflow: hidden;
      font-size: 13px;
      line-height: 1.5;
      animation: popIn 0.16s cubic-bezier(0.16, 1, 0.3, 1);
    }

    @keyframes popIn {
      from { opacity: 0; transform: scale(0.96) translateY(6px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }

    /* Header */
    .chat-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      background: linear-gradient(180deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.92));
      border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      cursor: grab;
      touch-action: none;
      user-select: none;
      position: relative;
      flex-shrink: 0;
    }

    .chat-head:active {
      cursor: grabbing;
    }

    .head-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }

    .brand-icon {
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: linear-gradient(135deg, #6366f1, #0d9488);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      flex-shrink: 0;
    }

    .brand-icon svg {
      width: 14px;
      height: 14px;
    }

    .model-trigger {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 270px;
      padding: 4px 9px;
      border-radius: 8px;
      background: rgba(51, 65, 85, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.24);
      color: #f8fafc;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.14s ease, border-color 0.14s ease;
    }

    .model-trigger:hover {
      background: rgba(71, 85, 105, 0.85);
      border-color: rgba(129, 140, 248, 0.5);
    }

    .p-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .model-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .head-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .icon-btn {
      width: 27px;
      height: 27px;
      border-radius: 7px;
      border: none;
      background: transparent;
      color: #94a3b8;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.14s ease, color 0.14s ease;
    }

    .icon-btn:hover {
      background: rgba(148, 163, 184, 0.18);
      color: #f8fafc;
    }

    .icon-btn.close:hover {
      background: rgba(239, 68, 68, 0.2);
      color: #fca5a5;
    }

    .icon-btn svg {
      width: 15px;
      height: 15px;
    }

    /* Custom Model Picker Popover (stays inside Shadow DOM) */
    .model-menu {
      position: absolute;
      top: 48px;
      left: 12px;
      right: 12px;
      max-height: 310px;
      overflow-y: auto;
      background: #1e293b;
      border: 1px solid rgba(148, 163, 184, 0.3);
      border-radius: 12px;
      box-shadow: 0 18px 40px rgba(2, 6, 23, 0.65);
      padding: 6px;
      z-index: 20;
      display: none;
    }

    .model-menu { overscroll-behavior: contain; }
    .model-menu.open {
      display: block;
    }

    .menu-group-label {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px 4px;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #94a3b8;
    }

    .menu-item {
      width: 100%;
      border: none;
      background: transparent;
      color: #e2e8f0;
      text-align: left;
      padding: 7px 9px;
      border-radius: 8px;
      font-size: 12px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .menu-item:hover {
      background: rgba(99, 102, 241, 0.2);
      color: #fff;
    }

    .menu-item.selected {
      background: rgba(99, 102, 241, 0.28);
      color: #c7d2fe;
      font-weight: 600;
    }

    .menu-item .m-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .menu-foot {
      border-top: 1px solid rgba(148, 163, 184, 0.16);
      margin-top: 4px;
      padding-top: 4px;
    }

    .menu-manage {
      width: 100%;
      border: none;
      background: transparent;
      color: #818cf8;
      font-size: 11.5px;
      font-weight: 600;
      padding: 6px 8px;
      border-radius: 7px;
      cursor: pointer;
      text-align: center;
    }

    .menu-manage:hover {
      background: rgba(99, 102, 241, 0.14);
    }

    /* Body */
    .chat-body {
      flex: 1;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-height: min(150px, 24vh);
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: rgba(148, 163, 184, 0.35) transparent;
    }

    .chat-body::-webkit-scrollbar {
      width: 6px;
    }

    .chat-body::-webkit-scrollbar-thumb {
      background: rgba(148, 163, 184, 0.32);
      border-radius: 999px;
    }

    /* Preview & Quick Prompt Starter */
    .snap-card {
      background: rgba(30, 41, 59, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.18);
      border-radius: 12px;
      padding: 9px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .snap-img-wrap {
      position: relative;
      border-radius: 8px;
      overflow: hidden;
      background: #020617;
      border: 1px solid rgba(148, 163, 184, 0.2);
      cursor: zoom-in;
      display: flex;
      align-items: center;
      justify-content: center;
      max-height: 140px;
    }

    .snap-img-wrap img {
      max-width: 100%;
      max-height: 138px;
      object-fit: contain;
      display: block;
    }

    .snap-zoom-tag {
      position: absolute;
      right: 6px;
      bottom: 6px;
      font-size: 10px;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(15, 23, 42, 0.8);
      color: #e2e8f0;
      opacity: 0;
      transition: opacity 0.14s ease;
    }

    .snap-img-wrap:hover .snap-zoom-tag {
      opacity: 1;
    }

    .prompt-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .prompt-pill {
      border: 1px solid rgba(129, 140, 248, 0.38);
      background: rgba(79, 70, 229, 0.16);
      color: #c7d2fe;
      border-radius: 999px;
      padding: 5px 11px;
      font-size: 11.8px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
    }

    .prompt-pill:hover {
      background: rgba(79, 70, 229, 0.32);
      border-color: #818cf8;
      color: #fff;
      transform: translateY(-1px);
    }

    .helper-note {
      font-size: 11.2px;
      color: #94a3b8;
    }

    /* Missing Key Card */
    .empty-key-card {
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(245, 158, 11, 0.36);
      border-radius: 12px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      color: #fde68a;
      font-size: 12.2px;
    }

    .primary-btn {
      border: none;
      border-radius: 8px;
      padding: 7px 12px;
      background: #4f46e5;
      color: #fff;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      align-self: flex-start;
    }

    .primary-btn:hover {
      background: #4338ca;
    }

    /* Messages */
    .user-bubble > div { white-space: pre-wrap; }
    .chat-body > * { flex-shrink: 0; min-width: 0; }
    .msg {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .msg.user {
      align-items: flex-end;
    }

    .user-bubble {
      max-width: 90%;
      background: linear-gradient(135deg, #4338ca, #4f46e5);
      color: #ffffff;
      padding: 8px 11px;
      border-radius: 12px 12px 3px 12px;
      font-size: 12.5px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      word-break: break-word;
    }

    .user-thumb {
      max-width: 100%;
      max-height: 74px;
      border-radius: 7px;
      object-fit: contain;
      background: #020617;
      cursor: zoom-in;
      border: 1px solid rgba(255, 255, 255, 0.2);
      align-self: flex-start;
    }

    .msg.assistant {
      align-items: stretch;
    }

    .ai-bubble {
      background: rgba(30, 41, 59, 0.78);
      border: 1px solid rgba(148, 163, 184, 0.16);
      border-radius: 12px 12px 12px 3px;
      padding: 10px 12px;
      color: #f1f5f9;
      font-size: 13px;
      line-height: 1.56;
      word-break: break-word;
      user-select: text;
    }

    .ai-bubble.error {
      background: rgba(220, 38, 38, 0.14);
      border-color: rgba(248, 113, 113, 0.36);
      color: #fecaca;
    }

    .ai-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 0 3px;
    }

    .ai-model-tag {
      font-size: 10.5px;
      color: #64748b;
    }

    .ai-btns {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .mini-btn {
      border: none;
      background: transparent;
      color: #94a3b8;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 5px;
      cursor: pointer;
    }

    .mini-btn:hover {
      background: rgba(148, 163, 184, 0.18);
      color: #f8fafc;
    }

    .typing-dots {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 2px;
    }

    .typing-dots span {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #818cf8;
      animation: bounce 1.2s infinite ease-in-out;
    }

    .typing-dots span:nth-child(2) { animation-delay: 0.18s; }
    .typing-dots span:nth-child(3) { animation-delay: 0.36s; }

    @keyframes bounce {
      0%, 80%, 100% { transform: scale(0.75); opacity: 0.45; }
      40% { transform: scale(1.1); opacity: 1; }
    }

    .stream-cursor::after {
      content: '▍';
      color: #818cf8;
      margin-left: 2px;
      animation: blink 0.9s steps(1) infinite;
    }

    @keyframes blink {
      50% { opacity: 0; }
    }

    /* Markdown & Math Styles */
    .sa-p { margin: 0 0 8px; }
    .sa-p:last-child { margin-bottom: 0; }
    .sa-h1, .sa-h2, .sa-h3, .sa-h4 {
      font-weight: 700;
      margin: 10px 0 6px;
      color: #f8fafc;
      line-height: 1.3;
    }
    .sa-h1 { font-size: 15.5px; }
    .sa-h2 { font-size: 14.5px; }
    .sa-h3 { font-size: 13.5px; }
    .sa-h4 { font-size: 13px; color: #cbd5e1; }
    .sa-h1:first-child, .sa-h2:first-child, .sa-h3:first-child { margin-top: 0; }

    .sa-list {
      margin: 4px 0 8px 18px;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .sa-quote {
      border-left: 3px solid #6366f1;
      padding: 4px 10px;
      margin: 6px 0;
      background: rgba(99, 102, 241, 0.1);
      border-radius: 0 6px 6px 0;
      color: #cbd5e1;
    }

    .sa-hr {
      border: none;
      border-top: 1px solid rgba(148, 163, 184, 0.22);
      margin: 8px 0;
    }

    .ai-bubble a {
      color: #7dd3fc;
      text-decoration: underline;
    }

    .sa-icode {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.8px;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.2);
      color: #a5f3fc;
    }

    .sa-code-block {
      margin: 8px 0;
      border-radius: 9px;
      overflow: hidden;
      background: #020617;
      border: 1px solid rgba(148, 163, 184, 0.22);
    }

    .sa-code-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 10px;
      background: rgba(30, 41, 59, 0.85);
      font-size: 10.5px;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .sa-copy-code {
      border: none;
      background: rgba(148, 163, 184, 0.18);
      color: #e2e8f0;
      font-size: 10.5px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 5px;
      cursor: pointer;
    }

    .sa-copy-code:hover {
      background: rgba(99, 102, 241, 0.45);
    }

    .sa-code-block pre {
      padding: 9px 11px;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.8px;
      line-height: 1.48;
      color: #e2e8f0;
    }

    .sa-table-wrap {
      overflow-x: auto;
      margin: 6px 0;
    }

    .sa-table {
      border-collapse: collapse;
      width: 100%;
      font-size: 12px;
    }

    .sa-table th, .sa-table td {
      border: 1px solid rgba(148, 163, 184, 0.24);
      padding: 4px 8px;
      text-align: left;
    }

    .sa-table th {
      background: rgba(51, 65, 85, 0.55);
      font-weight: 600;
    }

    /* Math Rendering */
    .sa-math-inline {
      font-family: "Cambria Math", "STIX Two Math", Georgia, "Times New Roman", serif;
      font-size: 1.05em;
      color: #e0e7ff;
    }

    .sa-math-block {
      font-family: "Cambria Math", "STIX Two Math", Georgia, "Times New Roman", serif;
      font-size: 1.12em;
      color: #e0e7ff;
      background: rgba(2, 6, 23, 0.48);
      border: 1px solid rgba(129, 140, 248, 0.22);
      border-radius: 9px;
      padding: 9px 12px;
      margin: 8px 0;
      text-align: center;
      overflow-x: auto;
      line-height: 1.65;
    }

    .sa-frac {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      vertical-align: middle;
      margin: 0 2px;
      line-height: 1.12;
      font-size: 0.9em;
    }

    .sa-num {
      padding: 0 3px 1px;
      border-bottom: 1px solid currentColor;
    }

    .sa-den {
      padding: 1px 3px 0;
    }

    .sa-sqrt {
      display: inline-flex;
      align-items: stretch;
      vertical-align: middle;
      margin: 0 1px;
    }

    .sa-root-idx {
      font-size: 0.65em;
      margin-right: -1px;
      align-self: flex-start;
      line-height: 1;
    }

    .sa-rad {
      display: inline-flex;
      align-items: flex-end;
      font-size: 1.18em;
      line-height: 0.92;
      margin-right: 0;
      padding-right: 1px;
    }

    .sa-radicand {
      display: inline-block;
      border-top: 1.2px solid currentColor;
      padding: 2px 3px 0 2px;
      line-height: 1.15;
    }

    .sa-mtext {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-style: normal;
      font-size: 0.92em;
    }

    .sa-mfunc {
      font-style: normal;
      margin-right: 2px;
    }

    .sa-vec {
      display: inline-block;
      position: relative;
      padding-top: 3px;
    }

    .sa-vec::before {
      content: '→';
      position: absolute;
      top: -8px;
      left: 50%;
      transform: translateX(-50%);
      font-size: 0.62em;
    }

    .sa-over {
      border-top: 1px solid currentColor;
      padding-top: 1px;
    }

    .sa-boxed {
      display: inline-block;
      border: 1.5px solid #34d399;
      background: rgba(16, 185, 129, 0.14);
      color: #a7f3d0;
      padding: 2px 7px;
      border-radius: 5px;
      font-weight: 700;
    }

    .sa-cases {
      display: inline-flex;
      align-items: center;
      vertical-align: middle;
      gap: 4px;
    }

    .sa-cases-brace {
      font-size: 2.2em;
      font-weight: 200;
      line-height: 0.9;
    }

    .sa-cases-rows {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
    }

    .sa-case-row {
      display: inline-flex;
      gap: 10px;
    }

    .sa-case-cond {
      font-size: 0.88em;
      color: #cbd5e1;
    }

    .sa-mat-wrap {
      display: inline-flex;
      align-items: center;
      vertical-align: middle;
      gap: 3px;
    }

    .sa-mat-delim {
      font-size: 1.9em;
      font-weight: 200;
      line-height: 0.9;
    }

    .sa-mat-grid {
      display: inline-flex;
      flex-direction: column;
      gap: 2px;
    }

    .sa-mat-row {
      display: inline-flex;
      gap: 10px;
      justify-content: center;
    }

    .sa-mat-cell {
      min-width: 16px;
      text-align: center;
    }

    /* Footer Composer */
    .chat-foot {
      padding: 9px 10px;
      border-top: 1px solid rgba(148, 163, 184, 0.16);
      background: rgba(15, 23, 42, 0.96);
      display: flex;
      flex-direction: column;
      gap: 6px;
      flex-shrink: 0;
    }

    .composer {
      display: flex;
      align-items: flex-end;
      gap: 7px;
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 11px;
      padding: 6px 6px 6px 10px;
      transition: border-color 0.14s ease;
    }

    .composer:focus-within {
      border-color: #818cf8;
    }

    .composer textarea {
      min-width: 0;
      flex: 1;
      border: none;
      background: transparent;
      color: #f8fafc;
      font-size: 12.6px;
      line-height: 1.4;
      resize: none;
      min-height: 22px;
      max-height: 96px;
      outline: none;
      padding: 2px 0;
    }

    .composer textarea::placeholder {
      color: #64748b;
    }

    .send-btn {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      border: none;
      background: #4f46e5;
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.14s ease;
    }

    .send-btn:hover:not(:disabled) {
      background: #4338ca;
    }

    .send-btn.stop {
      background: #dc2626;
    }

    .send-btn.stop:hover {
      background: #b91c1c;
    }

    .send-btn:disabled {
      opacity: 0.45;
      cursor: default;
    }

    .send-btn svg {
      width: 15px;
      height: 15px;
    }

    .foot-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10.3px;
      color: #64748b;
      padding: 0 2px;
    }

    .foot-meta, .ai-model-tag, .composer textarea::placeholder { color: #a5b4ca; }
    .ai-model-tag { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ai-btns { flex-shrink: 0; }
    .ai-bubble a { color: #a5c8ff; }
    .chat button:focus-visible { outline: 2px solid #a5b4fc; outline-offset: 2px; }
    @media (max-height: 370px), (max-width: 395px) {
      .foot-meta, .hint-kbd { display: none; }
      .chat-body { padding: 8px; min-height: 0; }
      .overlay-hint { font-size: 11px; padding: 6px 10px; }
      .composer textarea { max-height: 48px; }
    }
    @media (prefers-reduced-motion: reduce) {
      * { transition: none !important; animation: none !important; }
    }

    /* Lightbox */
    .lightbox {
      position: fixed;
      inset: 0;
      background: rgba(2, 6, 23, 0.86);
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: auto;
      z-index: 50;
      padding: 24px;
      cursor: zoom-out;
    }

    .lightbox img {
      max-width: 92vw;
      max-height: 90vh;
      border-radius: 10px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.7);
      border: 1px solid rgba(148, 163, 184, 0.35);
    }

    .chat.dual { width: 886px; }
    .chat [hidden] { display: none !important; }
    .columns { display: flex; min-height: 0; }
    .columns .chat-body { min-width: 0; flex: 1 1 0; }
    .dual .columns {
      min-height: min(196px, 30vh);
      max-height: min(500px, calc(100vh - 154px));
    }
    .dual .chat-body + .chat-body { border-left: 1px solid #34435d; }
    .dual .head-left { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
    .dual .brand-icon { display: none; }
    .dual .chat-head { padding: 10px 12px; }
    @media (min-width: 731px) {
      .dual .head-left { grid-template-columns: calc(50% + 30px) minmax(0,1fr); gap: 24px; }
    }
    .dual .model-trigger {
      width: 100%; min-width: 0; max-width: none;
      border-color: #4b5185; background: #282e58;
    }
    .dual .model-trigger[data-side="1"] { border-color: #27585a; background: #153942; }
    .model-trigger:disabled { cursor: wait; }
    .model-trigger svg { margin-left: auto; flex-shrink: 0; }
    .model-trigger .model-name { min-width: 0; }
    .dual .model-trigger .model-name { text-align: left; }
    .dual .chat-body .user-bubble {
      max-width: 100%; width: 100%; flex-direction: row; align-items: center;
      background: #242e45; border-radius: 10px; font-size: 12px; color: #d8e1f1;
    }
    .dual .user-thumb { max-width: 76px; max-height: 52px; }
    .dual .chat-body:first-child .ai-bubble:not(.error) { border-top: 2px solid #818cf8; }
    .dual .chat-body:last-child .ai-bubble:not(.error) { border-top: 2px solid #2dd4bf; }
    .dual .chat-body:last-child { background: rgba(9, 20, 35, .22); }
    .dual .model-menu { width: calc(50% - 20px); }
    .dual .chat-body { min-height: 0; }
    .dual .model-menu.right { right: 12px; left: auto; }
    .free-badge {
      display: inline-block; flex-shrink: 0; padding: 1px 5px;
      background: #123e38; border: 1px solid #236454; color: #7af2c6;
      font-size: 9px; font-weight: 700; letter-spacing: .04em; border-radius: 5px;
    }
    .menu-item .m-label { margin-right: auto; }
    .menu-item:disabled { opacity: .45; cursor: default; }
    .dual .model-menu .menu-foot { margin-top: 6px; }
    .dual #sa-preview .snap-img-wrap { max-height: 190px; }
    .dual #sa-preview img { max-height: 188px; }
    .dual #sa-preview .prompt-pills { justify-content: center; }
    .dual #sa-preview .helper-note { text-align: center; }
    @media (max-width: 730px) {
      .dual .model-menu { width: auto; left: 10px; right: 10px; }
      .dual .model-menu.right { left: 10px; }
      .dual .model-trigger { gap: 4px; padding: 5px; font-size: 11px; }
      .dual .head-left { gap: 5px; grid-template-columns: repeat(2,minmax(0,1fr)); }
      .dual .chat-body { padding: 6px; }
      .dual .ai-bubble, .dual .user-bubble { padding: 7px; font-size: 12px; }
      .dual .chat-body .user-bubble { flex-direction: column; align-items: flex-start; }
      .dual .ai-foot { flex-wrap: wrap; gap: 4px; }
      .dual .ai-btns { flex-wrap: wrap; max-width: 100%; gap: 1px; }
    }
    @media (max-width: 525px) {
      .dual .model-trigger .p-dot, .dual .model-trigger svg { display: none; }
      .dual .chat-head { gap: 3px; padding: 7px; }
      .dual .free-badge { padding: 1px 3px; font-size: 8px; }
      .dual .model-trigger { flex-wrap: wrap; }
      .dual .model-menu { top: 100%; }
    }
  `;

  function esc(str) {
    return globalThis.SnapAskFormat
      ? globalThis.SnapAskFormat.escapeHtml(str)
      : String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
  }

  function renderRich(text) {
    try {
      return globalThis.SnapAskFormat.renderMarkdownMath(text);
    } catch {
      return esc(text).replace(/\n/g, '<br>');
    }
  }

  // --- Root Host Lifecycle ---

  function ensureHost() {
    if (hostEl && document.documentElement.contains(hostEl)) return;
    hostEl = document.createElement('div');
    hostEl.id = 'snapask-ai-root';
    hostEl.style.all = 'initial';
    hostEl.style.position = 'fixed';
    hostEl.style.inset = '0';
    hostEl.style.pointerEvents = 'none';
    hostEl.style.zIndex = '2147483647';
    shadowRoot = hostEl.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = SHADOW_CSS;
    shadowRoot.appendChild(style);
    document.documentElement.appendChild(hostEl);
    window.addEventListener('resize', fitChat);
    window.addEventListener('pagehide', endSession);
    document.addEventListener('visibilitychange', cancelHiddenCapture);
  }

  function cancelHiddenCapture() {
    if (document.hidden && !chatEl) endSession();
  }

  function fitChat() {
    if (!chatEl) return;
    const x = Math.max(8, Math.min(chatEl.offsetLeft, innerWidth - chatEl.offsetWidth - 8));
    const y = Math.max(8, Math.min(chatEl.offsetTop, innerHeight - chatEl.offsetHeight - 8));
    chatEl.style.left = x + 'px';
    chatEl.style.top = y + 'px';
    modelMenuEl.style.maxHeight = Math.min(310, Math.max(60, chatEl.clientHeight - 54)) + 'px';
  }

  function teardownHost() {
    window.removeEventListener('resize', fitChat);
    window.removeEventListener('pagehide', endSession);
    document.removeEventListener('visibilitychange', cancelHiddenCapture);
    positionObserver?.disconnect();
    positionObserver = null;
    if (hostEl) {
      hostEl.remove();
    }
    hostEl = null;
    shadowRoot = null;
    overlayEl = null;
    chatEl = null;
    modelMenuEl = null;
    lightboxEl = null;
    modelMenuOpen = false;
  }

  function detachGlobalListeners() {
    if (outsideListenerAttached) {
      window.removeEventListener('pointerdown', onOutsidePointerDown, true);
      outsideListenerAttached = false;
    }
    if (keydownAttached) {
      window.removeEventListener('keydown', onGlobalKeydown, true);
      keydownAttached = false;
    }
    if (dragCleanup) {
      dragCleanup();
      dragCleanup = null;
    }
  }

  /**
   * Completely ends the current question session:
   * aborts any streaming request, wipes all in-memory messages & image, removes UI.
   */
  function endSession() {
    generation++;
    for (const pane of panes) pane.dispose();
    panes = [];
    choices = [];
    config = null;
    detachGlobalListeners();
    sessionImage = null;
    teardownHost();
  }

  function onGlobalKeydown(e) {
    if (e.key !== 'Escape') return;
    if (lightboxEl) {
      e.preventDefault();
      e.stopPropagation();
      closeLightbox();
      return;
    }
    if (modelMenuOpen) {
      e.preventDefault();
      e.stopPropagation();
      setModelMenuOpen(false);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    endSession();
  }

  function onOutsidePointerDown(e) {
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    // A closed shadow root retargets events to its host outside the tree.
    if (path.includes(hostEl) || e.target === hostEl) return;
    // Clicked outside the floating chat -> end and wipe session immediately!
    endSession();
  }

  function attachKeydownListener() {
    if (!keydownAttached) {
      window.addEventListener('keydown', onGlobalKeydown, true);
      keydownAttached = true;
    }
  }

  // --- Capture Overlay & Image Cropping ---

  function openCaptureOverlay(screenshotDataUrl, incomingConfig) {
    endSession();
    const session = generation;
    config = incomingConfig || {};
    ensureHost();
    attachKeydownListener();

    overlayEl = document.createElement('div');
    overlayEl.className = 'overlay';
    const bitmap = new Image();
    bitmap.alt = '';
    bitmap.draggable = false;
    overlayEl.innerHTML = `
      <div class="overlay-dim" id="ov-dim"></div>
      <div class="sel-rect" id="ov-rect"><span class="sel-size" id="ov-size">0 × 0</span></div>
      <div class="overlay-hint">
        <span class="hint-dot"></span>
        <span>Kéo chuột để chọn vùng cần hỏi AI</span>
        <span class="hint-kbd">Esc hủy</span>
      </div>
    `;
    overlayEl.prepend(bitmap);
    shadowRoot.appendChild(overlayEl);
    const hint = overlayEl.querySelector('.overlay-hint');
    function showError() {
      if (session !== generation || !overlayEl) return;
      hint.textContent = 'Không đọc được ảnh. Hãy đóng bằng Esc và chụp lại.';
      hint.style.display = '';
      overlayEl.classList.add('busy');
    }
    bitmap.addEventListener('error', showError, { once: true });
    bitmap.src = screenshotDataUrl;

    const dimEl = shadowRoot.getElementById('ov-dim');
    const rectEl = shadowRoot.getElementById('ov-rect');
    const sizeEl = shadowRoot.getElementById('ov-size');

    let pointer = null;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let selBox = null;

    overlayEl.addEventListener('pointerdown', (e) => {
      if (!e.isTrusted || e.button !== 0 || dragging || overlayEl.classList.contains('busy')) return;
      pointer = e.pointerId;
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      selBox = { left: startX, top: startY, width: 0, height: 0 };
      hint.style.display = 'none';
      dimEl.style.display = 'none';
      rectEl.classList.add('active');
      updateRect(startX, startY);
      try {
        overlayEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore for synthetic events without active pointer capture
      }
    });

    const updateRect = (curX, curY) => {
      const left = Math.max(0, Math.min(startX, curX));
      const top = Math.max(0, Math.min(startY, curY));
      const right = Math.min(window.innerWidth, Math.max(startX, curX));
      const bottom = Math.min(window.innerHeight, Math.max(startY, curY));
      const width = right - left;
      const height = bottom - top;
      selBox = { left, top, width, height };
      rectEl.style.left = `${left}px`;
      rectEl.style.top = `${top}px`;
      rectEl.style.width = `${width}px`;
      rectEl.style.height = `${height}px`;
      sizeEl.textContent = `${Math.round(width)} × ${Math.round(height)}`;
      // Keep size pill visible even near bottom edge
      sizeEl.style.bottom = bottom > window.innerHeight - 32 ? '6px' : '-26px';
    };

    overlayEl.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pointer) return;
      updateRect(e.clientX, e.clientY);
    });

    const finishDrag = async (e) => {
      if (!e.isTrusted || !dragging || e.pointerId !== pointer) return;
      updateRect(e.clientX, e.clientY);
      dragging = false;
      try {
        overlayEl.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }

      if (!selBox || selBox.width < 12 || selBox.height < 12) {
        endSession();
        return;
      }

      const finalBox = { ...selBox };
      overlayEl.classList.add('busy');
      hint.textContent = 'Đang cắt ảnh…';
      hint.style.display = '';

      try {
        const cropped = await cropScreenshot(
          bitmap,
          finalBox,
          Number(config.maxImageDimension) || 1600
        );
        if (session !== generation || document.hidden || !hostEl?.isConnected) return;
        overlayEl.remove();
        overlayEl = null;
        sessionImage = cropped;
        openFloatingChat(finalBox);
      } catch (err) {
        if (overlayEl) showError();
        else if (session === generation) endSession();
      }
    };

    overlayEl.addEventListener('pointerup', finishDrag);
    overlayEl.addEventListener('pointercancel', () => endSession());
  }

  async function cropScreenshot(img, rect, maxDim = 1600) {
    const viewWidth = window.innerWidth;
    const viewHeight = window.innerHeight;
    await img.decode();
    if (!img.isConnected) throw new Error('Đã đóng phiên.');
    // Scale accurately using actual bitmap vs CSS viewport ratio (handles Windows DPI + zoom!)
    const scaleX = img.naturalWidth / Math.max(1, viewWidth);
    const scaleY = img.naturalHeight / Math.max(1, viewHeight);

    const sx = Math.max(0, Math.round(rect.left * scaleX));
    const sy = Math.max(0, Math.round(rect.top * scaleY));
    const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(rect.width * scaleX)));
    const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(rect.height * scaleY)));

    let dw = sw;
    let dh = sh;
    const longest = Math.max(dw, dh);
    if (longest > maxDim) {
      const factor = maxDim / longest;
      dw = Math.max(1, Math.round(dw * factor));
      dh = Math.max(1, Math.round(dh * factor));
    }

    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

    const encode = type => new Promise((done, fail) =>
      canvas.toBlob(blob => blob ? done(blob) : fail(new Error('Lỗi mã hóa ảnh')), type, 0.9));
    let blob = await encode('image/png');
    if (blob.size > 1800000) blob = await encode('image/jpeg');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ dataUrl: reader.result, width: dw, height: dh });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // --- Floating chat ---

  function modelInfo(side) {
    const { keyId, model } = choices[side];
    const group = config.catalog.find(k => k.id === keyId);
    const entry = group?.models.find(m => m.id === model);
    if (!entry) return { color: '#f59e0b', text: 'Chưa thêm API key' };
    return {
      keyId, model, provider: group.provider, color: group.color, free: entry.free,
      text: group.providerName + ' · ' + (group.provider === 'openrouter' && model === 'openrouter/free' ? 'Free Router' : model),
    };
  }

  function freeBadge(model) {
    return model.free ? '<span class="free-badge" title="Có gói miễn phí theo hạn mức">FREE</span>' : '';
  }

  function modelButton(side) {
    const info = modelInfo(side);
    const title = (config.second ? (side ? 'Phải · ' : 'Trái · ') : '') + info.text +
      ' · ' + (config.catalog.find(k => k.id === info.keyId)?.label || 'Chọn key');
    return `<button type="button" class="model-trigger" data-side="${side}" title="${esc(title)}">
      <span class="p-dot" style="background:${info.color}"></span>
      <span class="model-name">${esc(info.text)}</span>${freeBadge(info)}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>`;
  }

  function computeChatPosition(selBox) {
    const chatW = Math.min(config.second ? 886 : 438, window.innerWidth - 24);
    const estH = Math.min(540, window.innerHeight - 24);
    const margin = 14;

    // 1. Prefer right of selection so question remains visible
    if (window.innerWidth - (selBox.left + selBox.width) >= chatW + margin * 2) {
      const left = selBox.left + selBox.width + margin;
      const top = Math.max(margin, Math.min(window.innerHeight - estH - margin, selBox.top));
      return { left, top };
    }
    // 2. Try left of selection
    if (selBox.left >= chatW + margin * 2) {
      const left = selBox.left - chatW - margin;
      const top = Math.max(margin, Math.min(window.innerHeight - estH - margin, selBox.top));
      return { left, top };
    }
    // 3. Place below selection
    if (window.innerHeight - (selBox.top + selBox.height) >= 260) {
      const left = Math.max(margin, Math.min(window.innerWidth - chatW - margin, selBox.left));
      const top = Math.min(window.innerHeight - 300, selBox.top + selBox.height + margin);
      return { left, top };
    }
    // 4. Fallback top-right corner
    return {
      left: Math.max(margin, window.innerWidth - chatW - margin),
      top: margin,
    };
  }

  function openFloatingChat(selBox) {
    ensureHost();
    attachKeydownListener();

    choices = [{ keyId: config.activeKeyId, model: config.activeModel }];
    if (config.second) choices.push({ ...config.second });
    chatEl = document.createElement('div');
    chatEl.className = config.second ? 'chat dual' : 'chat';
    chatEl.setAttribute('role', 'dialog');
    chatEl.setAttribute('aria-label', 'SnapAsk AI');
    const pos = computeChatPosition(selBox);
    chatEl.style.left = `${pos.left}px`;
    chatEl.style.top = `${pos.top}px`;

    chatEl.innerHTML = `
      <div class="chat-head" id="sa-drag-handle">
        <div class="head-left">
          <span class="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 8V5a1 1 0 0 1 1-1h3"></path>
              <path d="M16 4h3a1 1 0 0 1 1 1v3"></path>
              <path d="M20 16v3a1 1 0 0 1-1 1h-3"></path>
              <path d="M8 20H5a1 1 0 0 1-1-1v-3"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </span>
          ${choices.map((_, i) => modelButton(i)).join('')}
        </div>
        <div class="head-actions">
          <button type="button" class="icon-btn" id="sa-settings-btn" title="Cài đặt API key & Chế độ gửi">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3"></circle>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
            </svg>
          </button>
          <button type="button" class="icon-btn close" id="sa-close-btn" title="Đóng & kết thúc câu hỏi (Esc)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="model-menu" id="sa-model-menu"></div>
      </div>

      <div class="chat-body" id="sa-preview"></div>
      <div class="columns" id="sa-columns" hidden></div>

      <div class="chat-foot">
        <div class="composer">
          <textarea id="sa-input" aria-label="Nhập câu hỏi" rows="1" placeholder="Hỏi về ảnh hoặc hỏi nối tiếp..."></textarea>
          <button type="button" class="send-btn" id="sa-send-btn" title="Gửi (Enter)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </button>
        </div>
        <div class="foot-meta">
          <span>Click ra ngoài khung để đóng &amp; kết thúc</span>
          <span>Enter gửi · Shift+Enter xuống dòng</span>
        </div>
      </div>
    `;
    shadowRoot.appendChild(chatEl);
    modelMenuEl = shadowRoot.getElementById('sa-model-menu');

    positionObserver = new ResizeObserver(fitChat);
    positionObserver.observe(chatEl);
    bindChatEvents();
    setupChatDrag();
    const columns = shadowRoot.getElementById('sa-columns');
    panes = choices.map((_, side) => createPane(side, columns));
    if (config.second) {
      shadowRoot.getElementById('sa-input').placeholder = 'Hỏi cả hai AI…';
      chatEl.querySelector('.foot-meta span').textContent = 'Hai AI · Mỗi bên có lịch sử riêng';
    }
    renderPreview();

    window.addEventListener('pointerdown', onOutsidePointerDown, true);
    outsideListenerAttached = true;

    // Trigger behavior according to user's selected mode
    if (config.hasApiKey && config.sendMode === 'instant') {
      const instantPrompt =
        String(config.instantPromptText || '').trim() ||
        'Hãy đọc kỹ nội dung trong ảnh và giải chi tiết bằng tiếng Việt.';
      submitBoth(instantPrompt);
    } else {
      setTimeout(() => {
        const inp = shadowRoot?.getElementById('sa-input');
        if (inp) inp.focus();
      }, 40);
    }
  }

  function setupChatDrag() {
    const handle = shadowRoot.getElementById('sa-drag-handle');
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originL = 0;
    let originT = 0;

    const onDown = (e) => {
      if (e.target.closest('button') || e.target.closest('.model-menu')) return;
      dragging = true;
      const r = chatEl.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      originL = r.left;
      originT = r.top;
      try {
        handle.setPointerCapture(e.pointerId);
      } catch {
        // Ignore for synthetic events
      }
    };

    const onMove = (e) => {
      if (!dragging || !chatEl) return;
      const left = Math.max(8, Math.min(window.innerWidth - chatEl.offsetWidth - 8, originL + (e.clientX - startX)));
      const top = Math.max(8, Math.min(window.innerHeight - chatEl.offsetHeight - 8, originT + (e.clientY - startY)));
      chatEl.style.left = `${left}px`;
      chatEl.style.top = `${top}px`;
    };

    const onUp = () => {
      dragging = false;
    };

    handle.addEventListener('pointerdown', onDown);
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
    dragCleanup = () => {
      handle.removeEventListener('pointerdown', onDown);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
  }

  function bindChatEvents() {
    const closeBtn = shadowRoot.getElementById('sa-close-btn');
    const settingsBtn = shadowRoot.getElementById('sa-settings-btn');
    const inputEl = shadowRoot.getElementById('sa-input');
    const sendBtn = shadowRoot.getElementById('sa-send-btn');

    closeBtn.addEventListener('click', () => endSession());
    settingsBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }).catch(() => {});
    });

    chatEl.querySelector('.head-left').addEventListener('click', e => {
      const button = e.target.closest('.model-trigger');
      if (!button) return;
      const side = Number(button.dataset.side);
      setModelMenuOpen(!modelMenuOpen || menuSide !== side, side);
    });
    chatEl.addEventListener('pointerdown', e => {
      if (!e.target.closest('.model-trigger, .model-menu')) setModelMenuOpen(false);
    });

    chatEl.addEventListener('click', e => {
      const target = e.target;
      const settingsAction = target.closest('[data-action="open-settings"]');
      if (settingsAction) {
        chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }).catch(() => {});
        return;
      }

      const zoomTarget = target.closest('[data-action="zoom-img"]');
      if (zoomTarget && sessionImage?.dataUrl) {
        openLightbox(sessionImage.dataUrl);
        return;
      }

      const pill = target.closest('[data-prompt-text]');
      if (pill) {
        const promptText = pill.getAttribute('data-prompt-text') || '';
        if (promptText) {
          submitBoth(promptText);
        }
      }
    });

    // Auto-resize composer textarea
    inputEl.addEventListener('input', () => {
      inputEl.style.height = 'auto';
      inputEl.style.height = `${Math.min(96, inputEl.scrollHeight)}px`;
    });

    inputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        handleComposerSubmit();
      }
    });

    sendBtn.addEventListener('click', () => {
      if (busy()) {
        panes.forEach(pane => pane.stop());
      } else {
        handleComposerSubmit();
      }
    });
  }

  function busy() {
    return panes.some(pane => pane.streaming);
  }

  function submitBoth(text) {
    if (!config?.hasApiKey || !text || busy()) return;
    setModelMenuOpen(false);
    shadowRoot.getElementById('sa-preview')?.remove();
    shadowRoot.getElementById('sa-columns').hidden = false;
    for (const pane of panes) pane.ask(text);
  }

  function handleComposerSubmit() {
    const inputEl = shadowRoot?.getElementById('sa-input');
    if (!inputEl || !config?.hasApiKey || busy()) return;
    const text = inputEl.value.trim();
    if (!text) return;
    inputEl.value = '';
    inputEl.style.height = 'auto';
    submitBoth(text);
  }

  function setModelMenuOpen(open, side = 0) {
    menuSide = side;
    modelMenuEl?.classList.toggle('right', side === 1);
    modelMenuOpen = !!open;
    if (!modelMenuEl) return;
    if (!modelMenuOpen) {
      modelMenuEl.classList.remove('open');
      return;
    }
    renderModelMenu();
    modelMenuEl.classList.add('open');
    modelMenuEl.scrollTop = 0;
    const selected = modelMenuEl.querySelector('.selected');
    if (selected) modelMenuEl.scrollTop = Math.max(0, selected.offsetTop - 55);
  }

  function renderModelMenu() {
    const choice = choices[menuSide];
    const other = choices.length === 2 ? modelInfo(1 - menuSide) : null;
    const catalog = Array.isArray(config?.catalog) ? config.catalog : [];
    if (catalog.length === 0) {
      modelMenuEl.innerHTML = `
        <div style="padding:10px;font-size:12px;color:#cbd5e1;text-align:center;">
          Chưa có API key nào.
        </div>
        <div class="menu-foot">
          <button type="button" class="menu-manage" id="sa-menu-manage">+ Thêm API key trong Cài đặt</button>
        </div>
      `;
    } else {
      let html = '';
      for (const group of catalog) {
        html += `<div class="menu-group-label"><span class="p-dot" style="background:${group.color}"></span><span>${esc(group.label)}</span></div>`;
        for (const m of group.models) {
          const isSel = group.id === choice.keyId && m.id === choice.model;
          const conflict = group.provider === other?.provider && m.id === other.model;
          html += `
            <button type="button" class="menu-item ${isSel ? 'selected' : ''}"
              ${conflict ? 'disabled' : ''} data-key-id="${esc(group.id)}" data-model-id="${esc(m.id)}">
              <span class="m-label">${esc(m.label)}</span>${freeBadge(m)}
              ${isSel ? '<span>✓</span>' : ''}
            </button>
          `;
        }
      }
      html += `
        <div class="menu-foot">
          <button type="button" class="menu-manage" id="sa-menu-manage">Quản lý API key &amp; Model…</button>
        </div>
      `;
      modelMenuEl.innerHTML = html;
    }

    modelMenuEl.querySelectorAll('.menu-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const keyId = btn.dataset.keyId;
        const modelId = btn.dataset.modelId;
        const side = menuSide;
        if (panes[side].streaming) return;
        if (panes[side].hasHistory && keyId !== choice.keyId &&
            !window.confirm('Lần gửi tiếp theo sẽ chia sẻ ngữ cảnh của AI này với tài khoản mới. Đổi key?')) return;
        choices[side] = { keyId, model: modelId };
        const selector = '.model-trigger[data-side="' + side + '"]';
        chatEl.querySelector(selector).outerHTML = modelButton(side);
        setModelMenuOpen(false);
        const label = chatEl.querySelector(selector + ' .model-name');
        const notSaved = () => {
          if (label.isConnected) label.textContent += ' · Chỉ phiên này';
        };
        chrome.runtime.sendMessage({ type: 'UPDATE_ACTIVE_MODEL', side, keyId, model: modelId })
          .then(res => { if (!res?.ok) notSaved(); }, notSaved);
      });
    });

    const manageBtn = modelMenuEl.querySelector('#sa-menu-manage');
    if (manageBtn) {
      manageBtn.addEventListener('click', () => {
        setModelMenuOpen(false);
        chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }).catch(() => {});
      });
    }
  }

  function openLightbox(dataUrl) {
    if (lightboxEl) closeLightbox();
    lightboxEl = document.createElement('div');
    lightboxEl.className = 'lightbox';
    lightboxEl.innerHTML = `<img src="${dataUrl}" alt="Ảnh chụp phóng to" />`;
    lightboxEl.addEventListener('click', () => closeLightbox());
    shadowRoot.appendChild(lightboxEl);
  }

  function closeLightbox() {
    if (lightboxEl) {
      lightboxEl.remove();
      lightboxEl = null;
    }
  }

  async function copyToClipboard(text, btn, doneLabel) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      if (!shadowRoot) return;
      shadowRoot.appendChild(ta);
      ta.select();
      try {
        if (!document.execCommand('copy')) doneLabel = 'Không thể copy';
      } catch {
        doneLabel = 'Không thể copy';
      }
      ta.remove();
    }
    const prev = btn.textContent;
    btn.textContent = doneLabel;
    setTimeout(() => {
      if (btn && btn.isConnected) btn.textContent = prev;
    }, 1400);
  }

  // --- Rendering Messages ---

  function updateSendButton() {
    const btn = shadowRoot?.getElementById('sa-send-btn');
    if (!btn) return;
    btn.disabled = !config.hasApiKey;
    shadowRoot.getElementById('sa-input').disabled = !config.hasApiKey;
    for (const [i, pane] of panes.entries()) {
      chatEl.querySelector('.model-trigger[data-side="' + i + '"]').disabled = pane.streaming;
    }
    if (busy()) {
      btn.classList.add('stop');
      btn.title = 'Dừng trả lời';
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;
    } else {
      btn.classList.remove('stop');
      btn.title = 'Gửi (Enter)';
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>`;
    }
  }

  function renderPreview() {
    const bodyEl = shadowRoot.getElementById('sa-preview');
    if (!bodyEl) return;

    let html = '';

    // Show missing API key guidance if user hasn't added any key yet
    if (!config?.hasApiKey) {
      html += `
        <div class="empty-key-card">
          <div><strong>Chưa có API Key.</strong> Hãy thêm ít nhất 1 key để bắt đầu giải bài từ ảnh.</div>
          <button type="button" class="primary-btn" data-action="open-settings">Mở Cài đặt thêm API Key</button>
        </div>
      `;
    }

    // Initial manual preview card before first message is sent
    if (sessionImage?.dataUrl) {
      const prompts = Array.isArray(config?.prompts) ? config.prompts : [];
      html += `
        <div class="snap-card">
          <div class="snap-img-wrap" data-action="zoom-img" title="Bấm để xem ảnh lớn">
            <img src="${sessionImage.dataUrl}" alt="Vùng màn hình đã chụp" />
            <span class="snap-zoom-tag">Phóng to</span>
          </div>
          ${
            config?.hasApiKey
              ? `
            <div class="prompt-pills">
              ${prompts
                .map(
                  (p) =>
                    `<button type="button" class="prompt-pill" data-prompt-text="${esc(p.text)}">${esc(p.label)}</button>`
                )
                .join('')}
            </div>
            <div class="helper-note">${config.second ? 'Gửi cùng một câu hỏi và ảnh cho cả hai AI.' : 'Chọn một yêu cầu hoặc tự nhập câu hỏi bên dưới.'}</div>
          `
              : ''
          }
        </div>
      `;
    }
    bodyEl.innerHTML = html;
    updateSendButton();
  }

  // Each column owns its port, request, message history and paint schedule.
  function createPane(side, columns) {
    const bodyEl = document.createElement('section');
    bodyEl.className = 'chat-body';
    bodyEl.setAttribute('aria-label', side ? 'Trả lời bên phải' : 'Trả lời bên trái');
    columns.append(bodyEl);
    let sessionMessages = []; // [{ role: 'user'|'assistant', text, label?, images?, error?, modelLabel? }]
    let activePort = null;
    let currentRequestId = null;
    let isStreaming = false;
    let stickToBottom = true;
    let renderTimer = null;
    let lastPaint = 0;
    let frozenCount = 0;
    function disconnectPort() {
      if (activePort) {
        try {
          activePort.disconnect();
        } catch {
          // Ignore
        }
        activePort = null;
      }
      currentRequestId = null;
      isStreaming = false;
    }

    bodyEl.addEventListener('scroll', () => {
      const dist = bodyEl.scrollHeight - bodyEl.scrollTop - bodyEl.clientHeight;
      stickToBottom = dist < 48;
    });

    // Delegated clicks inside chat body (copy, retry, change model)
    bodyEl.addEventListener('click', async (e) => {
      const target = e.target;

      const copyCodeBtn = target.closest('.sa-copy-code');
      if (copyCodeBtn) {
        const rawCode = copyCodeBtn.closest('.sa-code-block')?.querySelector('pre code')?.textContent || '';
        await copyToClipboard(rawCode, copyCodeBtn, 'Đã copy');
        return;
      }

      const copyReplyBtn = target.closest('[data-action="copy-reply"]');
      if (copyReplyBtn) {
        const idx = Number(copyReplyBtn.dataset.idx);
        const msg = sessionMessages[idx];
        if (msg?.text) await copyToClipboard(msg.text, copyReplyBtn, 'Đã copy ✓');
        return;
      }

      const retryBtn = target.closest('[data-action="retry"]');
      if (retryBtn) {
        if (!isStreaming && Number(retryBtn.dataset.idx) === sessionMessages.length - 1) retryLastQuestion();
        return;
      }

      const switchBtn = target.closest('[data-action="open-model"]');
      if (switchBtn) {
        setModelMenuOpen(true, side);
        return;
      }
    });

    function renderChatBody() {
      let html = '';
      // Keep completed turns in place, including thumbnails, selections and scrolled code.
      clearTimeout(renderTimer);
      renderTimer = null;
      if (frozenCount === 0) bodyEl.replaceChildren();
      while (bodyEl.childElementCount > frozenCount) bodyEl.lastElementChild.remove();
      for (let i = frozenCount; i < sessionMessages.length; i++) {
        const m = sessionMessages[i];
        if (m.role === 'user') {
          const thumbHtml =
            m.images && m.images.length > 0
              ? `<img class="user-thumb" src="${m.images[0].dataUrl}" data-action="zoom-img" alt="Ảnh câu hỏi" title="Bấm để phóng to" />`
              : '';
          html += `
            <div class="msg user">
              <div class="user-bubble">
                ${thumbHtml}
                <div>${esc(m.text)}</div>
              </div>
            </div>
          `;
        } else {
          const isLastStreaming = isStreaming && i === sessionMessages.length - 1;
          let innerHtml = '';
          if (m.error) {
            innerHtml = (m.text ? renderRich(m.text) + '<hr>' : '') + esc(m.error);
            if (m.billing) {
              innerHtml += '<div><a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener noreferrer">Kiểm tra thanh toán OpenAI ↗</a></div>';
            }
          } else if (!m.text && isLastStreaming) {
            innerHtml = `<span class="typing-dots"><span></span><span></span><span></span></span>`;
          } else {
            innerHtml = renderRich(m.text);
          }

          html += `
            <div class="msg assistant">
              <div dir="auto" class="ai-bubble ${m.error ? 'error' : ''} ${isLastStreaming && m.text ? 'stream-cursor' : ''}" data-ai-idx="${i}">${innerHtml}</div>
              ${
                !isLastStreaming
                  ? `
                <div class="ai-foot">
                  <span class="ai-model-tag">${esc(m.modelLabel || '')}</span>
                  <div class="ai-btns">
                    ${
                      m.error
                        ? `<button type="button" class="mini-btn" data-action="open-model">${m.billing ? 'Đổi key' : 'Đổi model'}</button>
                           <button type="button" class="mini-btn" data-action="retry" data-idx="${i}">Thử lại</button>`
                        : `<button type="button" class="mini-btn" data-action="copy-reply" data-idx="${i}">Copy</button>`
                    }
                  </div>
                </div>
              `
                  : ''
              }
            </div>
          `;
        }
      }

      bodyEl.insertAdjacentHTML('beforeend', html);
      frozenCount = Math.max(0, sessionMessages.length - (isStreaming ? 1 : 0));
      if (stickToBottom) {
        bodyEl.scrollTop = bodyEl.scrollHeight;
      }
      updateSendButton();
    }

    function schedulePaint(idx) {
      if (renderTimer !== null) return;
      const size = sessionMessages[idx].text.length;
      const interval = size < 2000 ? 45 : size < 8000 ? 85 : 160;
      renderTimer = setTimeout(() => {
        renderTimer = null;
        lastPaint = performance.now();
        patchStreamingBubble(idx);
      }, Math.max(0, interval - (performance.now() - lastPaint)));
    }

    function patchStreamingBubble(idx) {
      const bubble = bodyEl?.querySelector(`[data-ai-idx="${idx}"]`);
      const msg = sessionMessages[idx];
      if (!bubble || !msg) {
        renderChatBody();
        return;
      }
      bubble.classList.add('stream-cursor');
      bubble.innerHTML = renderRich(msg.text);
      if (stickToBottom && bodyEl) {
        bodyEl.scrollTop = bodyEl.scrollHeight;
      }
    }

    // --- Streaming Request Engine ---

    function ensurePort() {
      if (activePort) return activePort;
      activePort = chrome.runtime.connect({ name: 'snapask-stream' });

      const port = activePort;
      port.onMessage.addListener((msg) => {
        if (port !== activePort || !msg || msg.requestId !== currentRequestId) return;
        const lastIdx = sessionMessages.length - 1;
        const lastMsg = sessionMessages[lastIdx];
        if (!lastMsg || lastMsg.role !== 'assistant') return;

        if (msg.type === 'DELTA') {
          lastMsg.text += msg.text || '';
          schedulePaint(lastIdx);
          return;
        }

        if (msg.type === 'DONE') {
          lastMsg.modelLabel = modelInfo(side).text;
          isStreaming = false;
          currentRequestId = null;
          renderChatBody();
          return;
        }

        if (msg.type === 'ERROR') {
          lastMsg.billing = msg.billing === true;
          failStream(msg.error || 'Đã xảy ra lỗi khi nhận phản hồi AI.');
        }
      });

      port.onDisconnect.addListener(() => {
        void chrome.runtime.lastError;
        if (port !== activePort) return;
        activePort = null;
        if (isStreaming) failStream('Mất kết nối với tiện ích. Thử lại hoặc tải lại trang.');
      });

      return activePort;
    }

    function failStream(message) {
      const last = sessionMessages.at(-1);
      if (last?.role === 'assistant') last.error = message;
      isStreaming = false;
      currentRequestId = null;
      renderChatBody();
    }

    function abortActiveRequest() {
      if (!isStreaming) return;
      if (activePort && currentRequestId) {
        try {
          activePort.postMessage({ type: 'ABORT', requestId: currentRequestId });
        } catch {
          // Ignore
        }
      }
      const lastIdx = sessionMessages.length - 1;
      const lastMsg = sessionMessages[lastIdx];
      if (lastMsg && lastMsg.role === 'assistant') {
        lastMsg.stopped = true;
        if (!lastMsg.text.trim()) {
          lastMsg.text = '*(Đã dừng trả lời)*';
        } else {
          lastMsg.text += '\n\n*(Đã dừng)*';
        }
      }
      isStreaming = false;
      currentRequestId = null;
      renderChatBody();
    }

    function sendUserMessage(text, { attachInitialImage = false } = {}) {
      if (isStreaming) abortActiveRequest();
      if (!config?.hasApiKey) {
        renderChatBody();
        return;
      }

      const userMsg = {
        role: 'user',
        text,
        images: attachInitialImage && sessionImage ? [sessionImage] : [],
      };
      bodyEl.querySelector('[data-action="retry"]')?.remove();
      sessionMessages.push(userMsg);
      dispatchAssistantRequest();
    }

    function retryLastQuestion() {
      if (isStreaming) abortActiveRequest();
      if (sessionMessages.length > 0 && sessionMessages[sessionMessages.length - 1].role === 'assistant') {
        sessionMessages.pop();
        frozenCount = Math.min(frozenCount, sessionMessages.length);
      }
      if (sessionMessages.length === 0) return;
      dispatchAssistantRequest();
    }

    function dispatchAssistantRequest() {
      const activeInfo = modelInfo(side);
      // Preserve the first completed exchange and the latest eight.
      // Exclude interrupted pairs and UI-only notices from the model context.
      const pairs = [];
      for (let i = 0; i + 1 < sessionMessages.length; i += 2) {
        const answer = sessionMessages[i + 1];
        if (!answer.error && !answer.stopped) pairs.push([sessionMessages[i], answer]);
      }
      const history = pairs.length > 9 ? [pairs[0], ...pairs.slice(-8)] : pairs;
      const requestMessages = [...history.flat(), sessionMessages.at(-1)].map(({ role, text }, i) => ({
        role, text,
        images: i === 0 && sessionImage && (!history.length || config.resendImage) ? [sessionImage] : [],
      }));

      sessionMessages.push({
        role: 'assistant',
        text: '',
        modelLabel: activeInfo.text,
      });

      const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      currentRequestId = reqId;
      isStreaming = true;
      stickToBottom = true;
      renderChatBody();

      try {
        ensurePort().postMessage({
          type: 'ASK', side, requestId: reqId, keyId: activeInfo.keyId,
          provider: activeInfo.provider, model: activeInfo.model, messages: requestMessages,
        });
      } catch {
        activePort = null;
        failStream('Không gửi được câu hỏi. Hãy tải lại trang nếu vừa cập nhật tiện ích.');
      }
    }


    return {
      get streaming() { return isStreaming; },
      get hasHistory() { return sessionMessages.length > 0; },
      ask(text) { sendUserMessage(text, { attachInitialImage: !sessionMessages.length }); },
      stop: abortActiveRequest,
      dispose() {
        clearTimeout(renderTimer);
        disconnectPort();
        sessionMessages = [];
      },
    };
  }

  // --- Runtime Message Listener ---

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    switch (message?.type) {
      case 'SNAPASK_END_SESSION': {
        const hadOverlay = !!hostEl;
        endSession();
        sendResponse({ ok: true, hadOverlay });
        return;
      }

      case 'SNAPASK_OPEN_OVERLAY':
        if (document.hidden) {
          sendResponse({ ok: false });
          return;
        }
        openCaptureOverlay(message.screenshotDataUrl, message.config);
        sendResponse({ ok: true });
        return;

      default:
        break;
    }
  });
})();
