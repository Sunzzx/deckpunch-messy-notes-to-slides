/**
 * DeckPunch core — pure client-side notes → slides parser.
 * Exported for browser (window.DeckPunch) and Node tests.
 */

const THEME_PRESETS = {
  midnight: {
    id: 'midnight',
    label: 'Midnight Pro',
    bg: '#0b1020',
    fg: '#e8eefc',
    accent: '#7c9cff',
    muted: '#8b97b3',
    card: '#141b2f'
  },
  linear: {
    id: 'linear',
    label: 'Linear Light',
    bg: '#f7f8fa',
    fg: '#111827',
    accent: '#5e6ad2',
    muted: '#6b7280',
    card: '#ffffff'
  },
  academic: {
    id: 'academic',
    label: 'Academic Serif',
    bg: '#fbf7ef',
    fg: '#1f1a14',
    accent: '#9a3412',
    muted: '#6b5e4f',
    card: '#fffdf8'
  },
  pitch: {
    id: 'pitch',
    label: 'Pitch Neon',
    bg: '#050505',
    fg: '#f5f5f5',
    accent: '#22d3ee',
    muted: '#a3a3a3',
    card: '#111111'
  },
  forest: {
    id: 'forest',
    label: 'Forest Brief',
    bg: '#0f1a14',
    fg: '#e7f5ec',
    accent: '#34d399',
    muted: '#86a894',
    card: '#16241c'
  }
};

function stripBom(text) {
  return String(text || '').replace(/^\uFEFF/, '');
}

function normalizeNewlines(text) {
  return stripBom(text).replace(/\r\n?/g, '\n');
}

function isBlank(line) {
  return !line || !String(line).trim();
}

function stripMdInline(s) {
  return String(s || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s?/, '')
    .trim();
}

function detectHeading(line) {
  const m = String(line).match(/^(#{1,6})\s+(.+)$/);
  if (m) return { level: m[1].length, text: stripMdInline(m[2]) };
  // ALL CAPS short titles as H1-ish (not bullets / hrs)
  const t = String(line).trim();
  if (
    t.length >= 3 &&
    t.length <= 72 &&
    t === t.toUpperCase() &&
    /[A-Z]/.test(t) &&
    !/^[-=*]{3,}$/.test(t) &&
    !/^\d+[.)]/.test(t)
  ) {
    return { level: 1, text: t };
  }
  // Numbered lines are list items (handled by isBullet), not headings.
  return null;
}

function isBullet(line) {
  return /^\s*([-*+]|\d+[.)])\s+/.test(line);
}

function bulletText(line) {
  return stripMdInline(String(line).replace(/^\s*([-*+]|\d+[.)])\s+/, ''));
}

function isHr(line) {
  return /^\s*([-*_])\1{2,}\s*$/.test(line);
}

function isNoteMarker(line) {
  return /^\s*(note|speaker|spk|aside)\s*:\s*/i.test(line);
}

function noteText(line) {
  return stripMdInline(String(line).replace(/^\s*(note|speaker|spk|aside)\s*:\s*/i, ''));
}

/**
 * Parse messy notes into structured slides.
 * @param {string} raw
 * @param {{ maxSlides?: number, titleFallback?: string }} [opts]
 * @returns {{ title: string, slides: Array<{title:string, bullets:string[], notes:string[], kind:string}>, meta: object }}
 */
function parseNotesToSlides(raw, opts = {}) {
  const maxSlides = Math.max(1, Math.min(opts.maxSlides || 40, 80));
  const lines = normalizeNewlines(raw).split('\n');
  const slides = [];
  let deckTitle = opts.titleFallback || '';
  let current = null;

  function pushCurrent() {
    if (!current) return;
    const hasContent =
      (current.title && current.title.trim()) ||
      current.bullets.length > 0 ||
      current.notes.length > 0;
    if (!hasContent) return;
    if (!current.title) {
      current.title = current.bullets.shift() || 'Untitled';
      current.kind = current.kind || 'content';
    }
    current.title = stripMdInline(current.title).slice(0, 160);
    current.bullets = current.bullets.map((b) => b.slice(0, 280)).filter(Boolean).slice(0, 12);
    current.notes = current.notes.map((n) => n.slice(0, 500)).filter(Boolean).slice(0, 8);
    slides.push(current);
    current = null;
  }

  function ensureSlide(title, kind) {
    if (!current) {
      current = { title: title || '', bullets: [], notes: [], kind: kind || 'content' };
    } else if (title) {
      pushCurrent();
      current = { title, bullets: [], notes: [], kind: kind || 'content' };
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isBlank(line)) {
      // double blank can end a slide when we already have bullets
      if (current && current.bullets.length >= 1 && isBlank(lines[i + 1] || '')) {
        pushCurrent();
      }
      continue;
    }
    if (isHr(line)) {
      pushCurrent();
      continue;
    }
    if (isNoteMarker(line)) {
      ensureSlide('', 'content');
      current.notes.push(noteText(line));
      continue;
    }
    const heading = detectHeading(line);
    if (heading) {
      if (!deckTitle && heading.level <= 2) deckTitle = heading.text;
      if (heading.level === 1) {
        pushCurrent();
        current = { title: heading.text, bullets: [], notes: [], kind: slides.length === 0 ? 'title' : 'section' };
      } else {
        pushCurrent();
        current = { title: heading.text, bullets: [], notes: [], kind: 'content' };
      }
      continue;
    }
    if (isBullet(line)) {
      ensureSlide('', 'content');
      const t = bulletText(line);
      if (t) current.bullets.push(t);
      continue;
    }
    // plain paragraph
    const plain = stripMdInline(line);
    if (!plain) continue;
    if (!current) {
      // first non-heading line becomes deck title slide if empty
      if (!deckTitle) deckTitle = plain.slice(0, 80);
      current = { title: plain.slice(0, 120), bullets: [], notes: [], kind: 'title' };
    } else if (!current.bullets.length && !current.title) {
      current.title = plain.slice(0, 120);
    } else if (plain.length > 90 && current.bullets.length === 0) {
      // long prose → split into note + keep short title
      current.notes.push(plain);
    } else {
      current.bullets.push(plain.slice(0, 280));
    }
  }
  pushCurrent();

  // If nothing parsed, create a single helpful slide
  if (slides.length === 0) {
    slides.push({
      title: deckTitle || 'Empty deck',
      bullets: ['Paste markdown headings, bullets, or meeting notes to generate slides.'],
      notes: [],
      kind: 'title'
    });
  }

  // Cap slides
  const capped = slides.slice(0, maxSlides);

  // Ensure first slide is title-ish
  if (capped[0] && capped[0].kind !== 'title' && deckTitle) {
    capped.unshift({
      title: deckTitle,
      bullets: [],
      notes: [],
      kind: 'title'
    });
    while (capped.length > maxSlides) capped.pop();
  }

  if (!deckTitle) deckTitle = capped[0]?.title || 'Untitled Deck';

  const bulletCount = capped.reduce((n, s) => n + s.bullets.length, 0);
  const noteCount = capped.reduce((n, s) => n + s.notes.length, 0);

  return {
    title: deckTitle,
    slides: capped,
    meta: {
      slideCount: capped.length,
      bulletCount,
      noteCount,
      charCount: normalizeNewlines(raw).length,
      truncated: slides.length > maxSlides
    }
  };
}

/**
 * Render a deck object to self-contained HTML string.
 */
function renderDeckHtml(deck, themeId = 'midnight', options = {}) {
  const theme = THEME_PRESETS[themeId] || THEME_PRESETS.midnight;
  const showNotes = options.showNotes !== false;
  const brand = options.brand || 'DeckPunch';
  const escape = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const slidesHtml = deck.slides
    .map((slide, idx) => {
      const bullets =
        slide.bullets && slide.bullets.length
          ? `<ul class="bullets">${slide.bullets.map((b) => `<li>${escape(b)}</li>`).join('')}</ul>`
          : '';
      const notes =
        showNotes && slide.notes && slide.notes.length
          ? `<aside class="notes">${slide.notes.map((n) => `<p>${escape(n)}</p>`).join('')}</aside>`
          : '';
      const kindClass = slide.kind === 'title' ? 'is-title' : slide.kind === 'section' ? 'is-section' : 'is-content';
      return `<section class="slide ${kindClass}" data-index="${idx}" ${idx === 0 ? '' : 'hidden'}>
  <div class="slide-inner">
    <p class="slide-index">${idx + 1} / ${deck.slides.length}</p>
    <h1>${escape(slide.title)}</h1>
    ${bullets}
    ${notes}
  </div>
</section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escape(deck.title)} — ${escape(brand)}</title>
<style>
  :root {
    --bg: ${theme.bg};
    --fg: ${theme.fg};
    --accent: ${theme.accent};
    --muted: ${theme.muted};
    --card: ${theme.card};
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: var(--bg); color: var(--fg);
    font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; }
  body.academic { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  .deck { height: 100%; display: grid; place-items: stretch; }
  .slide { min-height: 100%; display: grid; place-items: center; padding: 4vh 6vw; }
  .slide[hidden] { display: none !important; }
  .slide-inner { width: min(1100px, 100%); background: var(--card); border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent);
    border-radius: 18px; padding: clamp(1.5rem, 4vw, 3rem); box-shadow: 0 20px 60px rgba(0,0,0,.25); }
  .slide-index { color: var(--muted); font-size: .85rem; letter-spacing: .08em; text-transform: uppercase; margin: 0 0 1rem; }
  h1 { font-size: clamp(1.8rem, 4.5vw, 3rem); line-height: 1.15; margin: 0 0 1.25rem; color: var(--fg); }
  .is-title h1 { font-size: clamp(2.2rem, 6vw, 3.6rem); }
  .bullets { margin: 0; padding-left: 1.25rem; font-size: clamp(1.05rem, 2.2vw, 1.35rem); line-height: 1.55; color: var(--fg); }
  .bullets li { margin: .45rem 0; }
  .bullets li::marker { color: var(--accent); }
  .notes { margin-top: 1.5rem; padding-top: 1rem; border-top: 1px dashed color-mix(in srgb, var(--muted) 50%, transparent); color: var(--muted); font-size: .95rem; }
  .notes p { margin: .35rem 0; }
  .hud { position: fixed; left: 0; right: 0; bottom: 0; display: flex; gap: .5rem; justify-content: center; padding: .75rem;
    background: linear-gradient(transparent, color-mix(in srgb, var(--bg) 92%, black)); }
  .hud button { appearance: none; border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); background: var(--card);
    color: var(--fg); border-radius: 999px; padding: .55rem 1rem; font-weight: 600; cursor: pointer; }
  .hud button:hover { border-color: var(--accent); }
  .brand { position: fixed; top: .75rem; right: 1rem; color: var(--muted); font-size: .75rem; letter-spacing: .06em; text-transform: uppercase; }
  @media print {
    .hud, .brand { display: none !important; }
    .slide { display: grid !important; page-break-after: always; min-height: 100vh; }
    .slide[hidden] { display: grid !important; }
  }
</style>
</head>
<body class="${theme.id === 'academic' ? 'academic' : ''}">
  <div class="brand">${escape(brand)}</div>
  <div class="deck" id="deck">
${slidesHtml}
  </div>
  <div class="hud">
    <button type="button" id="prevBtn" aria-label="Previous">← Prev</button>
    <button type="button" id="nextBtn" aria-label="Next">Next →</button>
    <button type="button" id="printBtn" aria-label="Print">Print / PDF</button>
  </div>
<script>
(function(){
  const slides = Array.from(document.querySelectorAll('.slide'));
  let i = 0;
  function show(n){
    i = (n + slides.length) % slides.length;
    slides.forEach((s, idx) => { if (idx === i) s.removeAttribute('hidden'); else s.setAttribute('hidden',''); });
  }
  document.getElementById('prevBtn').onclick = () => show(i-1);
  document.getElementById('nextBtn').onclick = () => show(i+1);
  document.getElementById('printBtn').onclick = () => window.print();
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); show(i+1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(i-1); }
    if (e.key === 'Home') { e.preventDefault(); show(0); }
    if (e.key === 'End') { e.preventDefault(); show(slides.length-1); }
  });
})();
</script>
</body>
</html>`;
}

/**
 * Freemium usage gate helpers (localStorage-backed when available).
 */
function usageKey() {
  const d = new Date();
  return `deckpunch_usage_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function getUsageCount(store) {
  const s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return 0;
  try {
    return parseInt(s.getItem(usageKey()) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function incrementUsage(store) {
  const s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  const next = getUsageCount(s) + 1;
  if (s) {
    try {
      s.setItem(usageKey(), String(next));
    } catch {
      /* ignore quota */
    }
  }
  return next;
}

function canGenerate(store, freeLimit = 3, isPro = false) {
  if (isPro) return { ok: true, remaining: Infinity, used: getUsageCount(store) };
  const used = getUsageCount(store);
  const remaining = Math.max(0, freeLimit - used);
  return { ok: remaining > 0, remaining, used, freeLimit };
}

function isProUnlocked(store) {
  const s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return false;
  try {
    return s.getItem('deckpunch_pro') === '1';
  } catch {
    return false;
  }
}

function unlockPro(store) {
  const s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (s) {
    try {
      s.setItem('deckpunch_pro', '1');
    } catch {
      /* ignore */
    }
  }
}

const api = {
  THEME_PRESETS,
  parseNotesToSlides,
  renderDeckHtml,
  getUsageCount,
  incrementUsage,
  canGenerate,
  isProUnlocked,
  unlockPro,
  stripMdInline,
  normalizeNewlines
};

if (typeof window !== 'undefined') {
  window.DeckPunch = api;
}

export {
  THEME_PRESETS,
  parseNotesToSlides,
  renderDeckHtml,
  getUsageCount,
  incrementUsage,
  canGenerate,
  isProUnlocked,
  unlockPro,
  stripMdInline,
  normalizeNewlines
};
export default api;
