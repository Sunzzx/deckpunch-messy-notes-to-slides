import {
  THEME_PRESETS,
  parseNotesToSlides,
  renderDeckHtml,
  canGenerate,
  incrementUsage,
  isProUnlocked,
  unlockPro
} from './parser.js';

const FREE_LIMIT = 3;
const CHECKOUT = 'https://buy.stripe.com/test_eVaeVxg7C7X6gJG144';
const LEADS_KEY = 'deckpunch_leads';

const SAMPLE = `# Q4 Product Review
## Wins this sprint
- Shipped webhook replay debugger to production
- Cut p95 API latency by 18%
- Closed 4 enterprise security questionnaires
Note: Call out the Acme renewal quote on this slide

## Open risks
1. On-call load still spiky on Mondays
2. Docs drift after the schema migration
3. Design system tokens not adopted in mobile

---

## Customer signal
- "Setup took under 10 minutes" — beta cohort
- NPS climbed from 32 → 47
Speaker: Pause for questions before the ask

## The ask
- Freeze scope until Friday freeze window
- Approve one contractor for docs debt
- Greenlight Pro analytics beta
`;

const els = {
  notes: document.getElementById('notesInput'),
  theme: document.getElementById('themeSelect'),
  notesToggle: document.getElementById('notesToggle'),
  punch: document.getElementById('punchBtn'),
  sample: document.getElementById('sampleBtn'),
  clear: document.getElementById('clearBtn'),
  meta: document.getElementById('metaBar'),
  error: document.getElementById('errorBanner'),
  stage: document.getElementById('previewStage'),
  prev: document.getElementById('prevSlide'),
  next: document.getElementById('nextSlide'),
  pos: document.getElementById('slidePos'),
  present: document.getElementById('presentBtn'),
  exportHtml: document.getElementById('exportHtmlBtn'),
  exportPdf: document.getElementById('exportPdfBtn'),
  usage: document.getElementById('usagePill'),
  proBtn: document.getElementById('proBtn'),
  waitlistBtn: document.getElementById('waitlistBtn'),
  paywall: document.getElementById('paywall'),
  paywallClose: document.getElementById('paywallClose'),
  checkout: document.getElementById('checkoutLink'),
  simulatePro: document.getElementById('simulatePro'),
  waitlist: document.getElementById('waitlist'),
  waitClose: document.getElementById('waitClose'),
  waitForm: document.getElementById('waitForm'),
  waitEmail: document.getElementById('waitEmail'),
  waitThanks: document.getElementById('waitThanks'),
  exportFrame: document.getElementById('exportFrame')
};

let state = {
  deck: null,
  index: 0,
  html: ''
};

function showError(msg) {
  if (!msg) {
    els.error.hidden = true;
    els.error.textContent = '';
    return;
  }
  els.error.hidden = false;
  els.error.textContent = msg;
}

function refreshUsageUi() {
  const pro = isProUnlocked();
  if (pro) {
    els.usage.textContent = 'Pro unlocked';
    els.usage.classList.add('pro');
    els.proBtn.textContent = 'Pro active';
    els.proBtn.disabled = true;
    return;
  }
  const gate = canGenerate(undefined, FREE_LIMIT, false);
  els.usage.classList.remove('pro');
  els.usage.textContent = `${gate.remaining} free left today`;
  els.proBtn.disabled = false;
  els.proBtn.textContent = 'Unlock Pro — $12';
}

function openModal(el) {
  el.hidden = false;
}
function closeModal(el) {
  el.hidden = true;
}

function setNavEnabled(on) {
  [els.prev, els.next, els.present, els.exportHtml, els.exportPdf].forEach((b) => {
    b.disabled = !on;
  });
}

function renderPreviewSlide() {
  if (!state.deck || !state.deck.slides.length) {
    els.stage.classList.add('empty');
    els.stage.innerHTML = `<div class="empty-state"><p>Your slides will appear here.</p><p class="muted">Tip: separate sections with <code>#</code> headings or <code>---</code>.</p></div>`;
    els.pos.textContent = '0 / 0';
    setNavEnabled(false);
    return;
  }
  const theme = THEME_PRESETS[els.theme.value] || THEME_PRESETS.midnight;
  const slide = state.deck.slides[state.index];
  const bullets =
    slide.bullets && slide.bullets.length
      ? `<ul>${slide.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
      : '';
  const notes =
    els.notesToggle.checked && slide.notes && slide.notes.length
      ? `<div class="notes">${slide.notes.map((n) => `<p>${escapeHtml(n)}</p>`).join('')}</div>`
      : '';
  els.stage.classList.remove('empty');
  els.stage.innerHTML = `<article class="slide-card" style="--slide-bg:${theme.bg};--slide-fg:${theme.fg};--slide-accent:${theme.accent};--slide-muted:${theme.muted}">
    <div class="idx">${state.index + 1} / ${state.deck.slides.length} · ${escapeHtml(slide.kind || 'content')}</div>
    <h3>${escapeHtml(slide.title)}</h3>
    ${bullets}
    ${notes}
  </article>`;
  els.pos.textContent = `${state.index + 1} / ${state.deck.slides.length}`;
  setNavEnabled(true);
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function updateMeta(deck) {
  if (!deck) {
    els.meta.hidden = true;
    return;
  }
  const m = deck.meta;
  els.meta.hidden = false;
  els.meta.innerHTML = [
    `<span>${m.slideCount} slides</span>`,
    `<span>${m.bulletCount} bullets</span>`,
    `<span>${m.noteCount} notes</span>`,
    `<span>${m.charCount} chars</span>`,
    m.truncated ? '<span>truncated</span>' : ''
  ]
    .filter(Boolean)
    .join('');
}

function rebuildHtml() {
  if (!state.deck) {
    state.html = '';
    return;
  }
  state.html = renderDeckHtml(state.deck, els.theme.value, {
    showNotes: els.notesToggle.checked,
    brand: 'DeckPunch'
  });
}

function punch() {
  showError('');
  const raw = els.notes.value;
  if (!String(raw || '').trim()) {
    showError('Paste some notes first — headings, bullets, or plain paragraphs.');
    return;
  }

  const pro = isProUnlocked();
  const gate = canGenerate(undefined, FREE_LIMIT, pro);
  if (!gate.ok) {
    openModal(els.paywall);
    return;
  }

  try {
    const deck = parseNotesToSlides(raw, { maxSlides: pro ? 60 : 40 });
    state.deck = deck;
    state.index = 0;
    rebuildHtml();
    updateMeta(deck);
    renderPreviewSlide();
    incrementUsage();
    refreshUsageUi();
  } catch (err) {
    console.error(err);
    showError(err?.message || 'Failed to parse notes.');
  }
}

function downloadHtml() {
  if (!state.html) return;
  const blob = new Blob([state.html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = (state.deck?.title || 'deck')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  a.href = url;
  a.download = `${safe || 'deckpunch'}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function presentOrPrint(mode) {
  if (!state.html) return;
  const w = window.open('', '_blank');
  if (!w) {
    showError('Popup blocked — allow popups to present or print.');
    return;
  }
  w.document.open();
  w.document.write(state.html);
  w.document.close();
  if (mode === 'print') {
    w.focus();
    setTimeout(() => {
      try {
        w.print();
      } catch {
        /* ignore */
      }
    }, 350);
  }
}

function saveLead(email) {
  let leads = [];
  try {
    leads = JSON.parse(localStorage.getItem(LEADS_KEY) || '[]');
  } catch {
    leads = [];
  }
  if (!Array.isArray(leads)) leads = [];
  const entry = { email, at: new Date().toISOString(), source: 'deckpunch-waitlist' };
  if (!leads.some((l) => l.email === email)) leads.push(entry);
  localStorage.setItem(LEADS_KEY, JSON.stringify(leads.slice(-200)));
}

// Events
els.punch.addEventListener('click', punch);
els.sample.addEventListener('click', () => {
  els.notes.value = SAMPLE;
  showError('');
});
els.clear.addEventListener('click', () => {
  els.notes.value = '';
  state.deck = null;
  state.html = '';
  state.index = 0;
  updateMeta(null);
  renderPreviewSlide();
  showError('');
});
els.theme.addEventListener('change', () => {
  rebuildHtml();
  renderPreviewSlide();
});
els.notesToggle.addEventListener('change', () => {
  rebuildHtml();
  renderPreviewSlide();
});
els.prev.addEventListener('click', () => {
  if (!state.deck) return;
  state.index = (state.index - 1 + state.deck.slides.length) % state.deck.slides.length;
  renderPreviewSlide();
});
els.next.addEventListener('click', () => {
  if (!state.deck) return;
  state.index = (state.index + 1) % state.deck.slides.length;
  renderPreviewSlide();
});
els.present.addEventListener('click', () => presentOrPrint('present'));
els.exportHtml.addEventListener('click', downloadHtml);
els.exportPdf.addEventListener('click', () => presentOrPrint('print'));

els.proBtn.addEventListener('click', () => openModal(els.paywall));
els.paywallClose.addEventListener('click', () => closeModal(els.paywall));
els.checkout.href = CHECKOUT;
els.simulatePro.addEventListener('click', () => {
  unlockPro();
  refreshUsageUi();
  closeModal(els.paywall);
});

els.waitlistBtn.addEventListener('click', () => {
  els.waitThanks.hidden = true;
  els.waitForm.hidden = false;
  openModal(els.waitlist);
});
els.waitClose.addEventListener('click', () => closeModal(els.waitlist));
els.waitForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const email = String(els.waitEmail.value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    els.waitEmail.setCustomValidity('Enter a valid email');
    els.waitEmail.reportValidity();
    return;
  }
  els.waitEmail.setCustomValidity('');
  saveLead(email);
  els.waitForm.hidden = true;
  els.waitThanks.hidden = false;
});

els.paywall.addEventListener('click', (e) => {
  if (e.target === els.paywall) closeModal(els.paywall);
});
els.waitlist.addEventListener('click', (e) => {
  if (e.target === els.waitlist) closeModal(els.waitlist);
});

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
  if (!state.deck) return;
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    els.next.click();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    els.prev.click();
  }
});

// Handle return from checkout with ?pro=1
try {
  const params = new URLSearchParams(location.search);
  if (params.get('pro') === '1') {
    unlockPro();
    history.replaceState({}, '', location.pathname);
  }
} catch {
  /* ignore */
}

refreshUsageUi();
renderPreviewSlide();

// Expose for smoke tests
window.__deckpunch = {
  punch,
  getState: () => state,
  FREE_LIMIT,
  refreshUsageUi
};
