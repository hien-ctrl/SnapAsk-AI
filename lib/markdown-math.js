(() => {
  if (globalThis.SnapAskFormat) return;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- LaTeX Symbol Maps ---
  const LATEX_SYMBOLS = {
    // Greek lowercase
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
    zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
    lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ',
    rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ',
    phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    // Greek uppercase
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
    Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    // Operators & Relations
    times: '×', div: '÷', cdot: '·', ast: '∗', star: '⋆', pm: '±', mp: '∓',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
    approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝',
    ll: '≪', gg: '≫',
    // Sets & Logic
    in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆',
    supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖',
    emptyset: '∅', varnothing: '∅', forall: '∀', exists: '∃', nexists: '∄',
    neg: '¬', land: '∧', lor: '∨', therefore: '∴', because: '∵',
    mathbbR: 'ℝ', mathbbN: 'ℕ', mathbbZ: 'ℤ', mathbbQ: 'ℚ', mathbbC: 'ℂ',
    // Calculus & Misc
    infty: '∞', sum: '∑', prod: '∏', int: '∫', iint: '∬', iiint: '∭',
    oint: '∮', partial: '∂', nabla: '∇',
    // Arrows
    rightarrow: '→', to: '→', leftarrow: '←', leftrightarrow: '↔',
    Rightarrow: '⇒', implies: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⇔',
    mapsto: '↦', uparrow: '↑', downarrow: '↓',
    // Geometry & Dots
    angle: '∠', triangle: '△', perp: '⊥', parallel: '∥', circ: '∘',
    degree: '°', prime: '′', ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', dots: '…',
    // Spacing
    quad: ' ', qquad: '  ', ',': ' ', ';': ' ', ':': ' ', '!': '', ' ': ' ',
    // Escaped punctuation
    '%': '%', '$': '$', '&': '&', '#': '#', '_': '_', '{': '{', '}': '}',
  };

  const MATH_FUNCS = new Set([
    'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
    'sinh', 'cosh', 'tanh', 'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min',
    'sup', 'inf', 'det', 'dim', 'ker', 'gcd', 'lcm', 'mod', 'deg',
  ]);

  const BLACKBOARD_MAP = {
    R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', E: '𝔼', F: '𝔽',
  };

  function readBracedArg(src, pos) {
    while (pos < src.length && src[pos] === ' ') pos++;
    if (pos >= src.length) return { content: '', next: pos };
    if (src[pos] === '{') {
      let depth = 1;
      let i = pos + 1;
      while (i < src.length && depth > 0) {
        if (src[i] === '\\' && i + 1 < src.length) {
          i += 2;
          continue;
        }
        if (src[i] === '{') depth++;
        else if (src[i] === '}') depth--;
        i++;
      }
      return { content: src.slice(pos + 1, Math.max(pos + 1, depth ? i : i - 1)), next: i };
    }
    if (src[pos] === '\\') {
      const m = /^\\[a-zA-Z]+|^\\./.exec(src.slice(pos));
      if (m) return { content: m[0], next: pos + m[0].length };
    }
    return { content: src[pos], next: pos + 1 };
  }

  function readBracketOpt(src, pos) {
    while (pos < src.length && src[pos] === ' ') pos++;
    if (src[pos] !== '[') return null;
    const end = src.indexOf(']', pos + 1);
    if (end === -1) return null;
    return { content: src.slice(pos + 1, end), next: end + 1 };
  }

  function renderMatrix(envName, body) {
    const rows = body
      .trim()
      .split(/\\\\/)
      .map((r) => r.trim())
      .filter(Boolean)
      .map((r) => r.split('&').map((c) => renderLatex(c.trim())));

    if (envName === 'cases') {
      const rowsHtml = rows
        .map((cols) => {
          const left = cols[0] || '';
          const right = cols.slice(1).join(' ');
          return `<span class="sa-case-row"><span>${left}</span>${right ? `<span class="sa-case-cond">${right}</span>` : ''}</span>`;
        })
        .join('');
      return `<span class="sa-cases"><span class="sa-cases-brace">{</span><span class="sa-cases-rows">${rowsHtml}</span></span>`;
    }

    const delims = {
      pmatrix: ['(', ')'],
      bmatrix: ['[', ']'],
      vmatrix: ['|', '|'],
      Vmatrix: ['‖', '‖'],
      matrix: ['', ''],
    };
    const [openD, closeD] = delims[envName] || ['', ''];
    const gridRows = rows
      .map(
        (cols) =>
          `<span class="sa-mat-row">${cols.map((c) => `<span class="sa-mat-cell">${c}</span>`).join('')}</span>`
      )
      .join('');
    return `<span class="sa-mat-wrap">${openD ? `<span class="sa-mat-delim">${escapeHtml(openD)}</span>` : ''}<span class="sa-mat-grid">${gridRows}</span>${closeD ? `<span class="sa-mat-delim">${escapeHtml(closeD)}</span>` : ''}</span>`;
  }

  let mathDepth = 0;
  function renderLatex(raw) {
    if (mathDepth >= 40 || raw?.length > 12000) return escapeHtml(raw);
    mathDepth++;
    try { return formatMath(raw); }
    finally { mathDepth--; }
  }

  function formatMath(raw) {
    const src = String(raw || '').trim();
    let out = '';
    let i = 0;

    while (i < src.length) {
      const ch = src[i];

      if (ch === '\\') {
        // Check \begin{env}...\end{env}
        if (src.startsWith('\\begin{', i)) {
          const envArg = readBracedArg(src, i + 6);
          const envName = envArg.content.trim();
          const endTag = `\\end{${envName}}`;
          const endIdx = src.indexOf(endTag, envArg.next);
          if (endIdx !== -1) {
            const inner = src.slice(envArg.next, endIdx);
            if (['cases', 'pmatrix', 'bmatrix', 'vmatrix', 'Vmatrix', 'matrix'].includes(envName)) {
              out += renderMatrix(envName, inner);
            } else {
              // aligned / gather / array fallback
              const lines = inner
                .split(/\\\\/)
                .map((ln) => renderLatex(ln.replace(/&/g, ' ')))
                .join('<br>');
              out += `<span class="sa-aligned">${lines}</span>`;
            }
            i = endIdx + endTag.length;
            continue;
          }
        }

        // Parse command name
        const cmdMatch = /^\\([a-zA-Z]+|.)/.exec(src.slice(i));
        if (!cmdMatch) {
          i++;
          continue;
        }
        const cmd = cmdMatch[1];
        i += cmdMatch[0].length;

        if (cmd === 'left' || cmd === 'right' || cmd === 'big' || cmd === 'Big' || cmd === 'bigg' || cmd === 'Bigg') {
          // Consume delimiter if '.' skip it
          if (i < src.length && src[i] === '.') i++;
          continue;
        }

        if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
          const num = readBracedArg(src, i);
          const den = readBracedArg(src, num.next);
          out += `<span class="sa-frac"><span class="sa-num">${renderLatex(num.content)}</span><span class="sa-den">${renderLatex(den.content)}</span></span>`;
          i = den.next;
          continue;
        }

        if (cmd === 'sqrt') {
          const opt = readBracketOpt(src, i);
          const startPos = opt ? opt.next : i;
          const arg = readBracedArg(src, startPos);
          const idxHtml = opt ? `<sup class="sa-root-idx">${renderLatex(opt.content)}</sup>` : '';
          out += `<span class="sa-sqrt">${idxHtml}<span class="sa-rad">√</span><span class="sa-radicand">${renderLatex(arg.content)}</span></span>`;
          i = arg.next;
          continue;
        }

        if (cmd === 'text' || cmd === 'textrm' || cmd === 'textup' || cmd === 'mathrm' || cmd === 'operatorname') {
          const arg = readBracedArg(src, i);
          out += `<span class="sa-mtext">${escapeHtml(arg.content)}</span>`;
          i = arg.next;
          continue;
        }

        if (cmd === 'mathbf' || cmd === 'textbf' || cmd === 'boldsymbol' || cmd === 'bm') {
          const arg = readBracedArg(src, i);
          out += `<strong>${renderLatex(arg.content)}</strong>`;
          i = arg.next;
          continue;
        }

        if (cmd === 'mathit' || cmd === 'textit') {
          const arg = readBracedArg(src, i);
          out += `<em>${renderLatex(arg.content)}</em>`;
          i = arg.next;
          continue;
        }

        if (cmd === 'mathbb') {
          const arg = readBracedArg(src, i);
          const key = arg.content.trim();
          out += escapeHtml(BLACKBOARD_MAP[key] || key);
          i = arg.next;
          continue;
        }

        if (cmd === 'vec' || cmd === 'overrightarrow') {
          const arg = readBracedArg(src, i);
          out += `<span class="sa-vec">${renderLatex(arg.content)}</span>`;
          i = arg.next;
          continue;
        }

        if (cmd === 'bar' || cmd === 'overline') {
          const arg = readBracedArg(src, i);
          out += `<span class="sa-over">${renderLatex(arg.content)}</span>`;
          i = arg.next;
          continue;
        }

        if (cmd === 'hat' || cmd === 'widehat') {
          const arg = readBracedArg(src, i);
          out += `${renderLatex(arg.content)}\u0302`;
          i = arg.next;
          continue;
        }

        if (cmd === 'boxed') {
          const arg = readBracedArg(src, i);
          out += `<span class="sa-boxed">${renderLatex(arg.content)}</span>`;
          i = arg.next;
          continue;
        }

        if (cmd === '\\') {
          out += '<br>';
          continue;
        }

        if (MATH_FUNCS.has(cmd)) {
          out += `<span class="sa-mfunc">${escapeHtml(cmd)}</span>`;
          continue;
        }

        if (cmd in LATEX_SYMBOLS) {
          out += escapeHtml(LATEX_SYMBOLS[cmd]);
          continue;
        }

        out += escapeHtml(cmd);
        continue;
      }

      if (ch === '^') {
        const arg = readBracedArg(src, i + 1);
        out += `<sup>${renderLatex(arg.content)}</sup>`;
        i = arg.next;
        continue;
      }

      if (ch === '_') {
        const arg = readBracedArg(src, i + 1);
        out += `<sub>${renderLatex(arg.content)}</sub>`;
        i = arg.next;
        continue;
      }

      if (ch === '{' || ch === '}') {
        i++;
        continue;
      }

      if (ch === '-') {
        out += '−';
        i++;
        continue;
      }

      out += escapeHtml(ch);
      i++;
    }

    return out;
  }

  // --- Markdown + Math Pipeline ---

  function renderInline(text, storeToken) {
    let s = String(text || '');
    if (s.length > 12000) return escapeHtml(s);

    // 1. Inline code first so $ or * inside backticks stay literal
    s = s.replace(/`([^`\n]+)`/g, (_, code) =>
      storeToken(`<code class="sa-icode">${escapeHtml(code)}</code>`)
    );

    // 2. Inline LaTeX: \( ... \)
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) =>
      storeToken(`<span class="sa-math-inline">${renderLatex(expr)}</span>`)
    );

    // 3. Inline LaTeX: $ ... $ (avoid matching currency like "$5 and $10")
    s = s.replace(/(?<!\\)\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$/g, (match, expr) => {
      if (/^\d[\d.,]*$/.test(expr.trim()) && !/\\[a-zA-Z]/.test(expr)) {
        return match;
      }
      return storeToken(`<span class="sa-math-inline">${renderLatex(expr)}</span>`);
    });

    // Escape remaining HTML safely
    s = escapeHtml(s);

    // Keep URLs outside the remaining formatting passes and token expansion.
    s = s.replace(/\[([^\]\n]{1,512})\]\((https?:\/\/[^\s)\uE000\uE001]{1,2048})\)/g,
      (_, label, url) => storeToken('<a href="' + url +
        '" target="_blank" rel="noopener noreferrer">' + label + '</a>'));

    // Bold, italic, strikethrough
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__(.+?)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])\*([^*\n]+?)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
    s = s.replace(/~~(.+?)~~/g, '<del>$1</del>');

    return s;
  }

  function renderTable(lines, storeToken) {
    const parseRow = (line) =>
      line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());

    const headers = parseRow(lines[0]);
    const bodyLines = lines.slice(2);
    const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h, storeToken)}</th>`).join('')}</tr></thead>`;
    const tbody = `<tbody>${bodyLines
      .map((line) => {
        const cols = parseRow(line);
        return `<tr>${cols.map((c) => `<td>${renderInline(c, storeToken)}</td>`).join('')}</tr>`;
      })
      .join('')}</tbody>`;
    return `<div class="sa-table-wrap"><table class="sa-table">${thead}${tbody}</table></div>`;
  }

  function renderMarkdownMath(rawText) {
    const tokens = [];
    const storeToken = (html) => {
      const key = `\uE000T${tokens.length}\uE001`;
      tokens.push(html);
      return key;
    };

    let src = String(rawText || '').replace(/\r\n/g, '\n').replace(/[\uE000\uE001]/g, '\uFFFD');

    // 1. Extract fenced code blocks (including unclosed block while streaming!)
    src = src.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)(?:```|$)/g, (_, lang, code) => {
      const cleanLang = escapeHtml((lang || 'code').toLowerCase());
      const trimmedCode = code.replace(/\n$/, '');
      const escapedCode = escapeHtml(trimmedCode);
      const html = `<div class="sa-code-block"><div class="sa-code-head"><span>${cleanLang}</span><button type="button" class="sa-copy-code">Copy</button></div><pre><code>${escapedCode}</code></pre></div>`;
      return `\n\n${storeToken(html)}\n\n`;
    });

    // 2. Extract display math blocks: $$ ... $$ and \[ ... \]
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) =>
      `\n\n${storeToken(`<div class="sa-math-block">${renderLatex(expr)}</div>`)}\n\n`
    );
    src = src.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) =>
      `\n\n${storeToken(`<div class="sa-math-block">${renderLatex(expr)}</div>`)}\n\n`
    );

    const lines = src.split('\n');
    const htmlParts = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Standalone placeholder token (code block or display math)
      if (/^\uE000T\d+\uE001$/.test(trimmed)) {
        htmlParts.push(trimmed);
        i++;
        continue;
      }

      // Heading
      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (headingMatch) {
        const level = Math.min(4, headingMatch[1].length);
        htmlParts.push(`<h${level} class="sa-h${level}">${renderInline(headingMatch[2], storeToken)}</h${level}>`);
        i++;
        continue;
      }

      // Horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        htmlParts.push('<hr class="sa-hr" />');
        i++;
        continue;
      }

      // Table
      if (
        trimmed.includes('|') &&
        i + 1 < lines.length &&
        /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(lines[i + 1].trim())
      ) {
        const tLines = [lines[i], lines[i + 1]];
        i += 2;
        while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
          tLines.push(lines[i]);
          i++;
        }
        htmlParts.push(renderTable(tLines, storeToken));
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const qLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        htmlParts.push(
          `<blockquote class="sa-quote">${qLines.map((l) => renderInline(l, storeToken)).join('<br>')}</blockquote>`
        );
        continue;
      }

      // Unordered list
      if (/^[-*•]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push(renderInline(lines[i].trim().replace(/^[-*•]\s+/, ''), storeToken));
          i++;
        }
        htmlParts.push(`<ul class="sa-list">${items.map((it) => `<li>${it}</li>`).join('')}</ul>`);
        continue;
      }

      // Ordered list
      if (/^\d+[.)]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          items.push(renderInline(lines[i].trim().replace(/^\d+[.)]\s+/, ''), storeToken));
          i++;
        }
        htmlParts.push(`<ol class="sa-list">${items.map((it) => `<li>${it}</li>`).join('')}</ol>`);
        continue;
      }

      // Paragraph
      const pLines = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (
          !cur ||
          (pLines.length > 0 && cur.includes('|') && /^\|?\s*:?-{2,}:?\s*\|/.test(lines[i + 1]?.trim() || '')) ||
          /^\uE000T\d+\uE001$/.test(cur) ||
          /^#{1,4}\s+/.test(cur) ||
          /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
          /^[-*•]\s+/.test(cur) ||
          /^\d+[.)]\s+/.test(cur) ||
          cur.startsWith('>')
        ) {
          break;
        }
        pLines.push(renderInline(lines[i], storeToken));
        i++;
      }
      if (pLines.length) {
        htmlParts.push(`<p class="sa-p">${pLines.join('<br>')}</p>`);
      }
    }

    let result = htmlParts.join('\n');
    // Restore tokens (supports nested tokens from inline code/math inside tables/lists)
    let pass = 0;
    while (result.includes('\uE000T') && pass < 4) {
      result = result.replace(/\uE000T(\d+)\uE001/g, (_, idx) => tokens[Number(idx)] ?? '');
      pass++;
    }
    return result;
  }

  globalThis.SnapAskFormat = {
    escapeHtml,
    renderLatex,
    renderMarkdownMath,
  };
})();
