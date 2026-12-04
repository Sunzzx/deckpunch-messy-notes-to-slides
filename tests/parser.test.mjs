import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNotesToSlides,
  renderDeckHtml,
  canGenerate,
  incrementUsage,
  getUsageCount,
  isProUnlocked,
  unlockPro,
  stripMdInline,
  THEME_PRESETS
} from '../public/parser.js';

describe('stripMdInline', () => {
  it('strips emphasis and links', () => {
    assert.equal(stripMdInline('**bold** and [x](http://y)'), 'bold and x');
    assert.equal(stripMdInline('`code` _i_'), 'code i');
  });
});

describe('parseNotesToSlides', () => {
  it('builds title + content slides from markdown headings', () => {
    const raw = `# Launch Plan
## Goals
- Ship freemium gate
- Add export HTML
Note: Mention Stripe hook
## Risks
1. Scope creep
2. Design debt
`;
    const deck = parseNotesToSlides(raw);
    assert.ok(deck.slides.length >= 3);
    assert.equal(deck.title, 'Launch Plan');
    assert.ok(deck.slides.some((s) => s.title === 'Goals'));
    const goals = deck.slides.find((s) => s.title === 'Goals');
    assert.deepEqual(goals.bullets, ['Ship freemium gate', 'Add export HTML']);
    assert.ok(goals.notes.some((n) => /Stripe/i.test(n)));
    assert.ok(deck.meta.slideCount >= 3);
    assert.ok(deck.meta.bulletCount >= 4);
  });

  it('splits on horizontal rules', () => {
    const deck = parseNotesToSlides('Alpha point one\n\n---\n\nBeta point two\n- detail');
    assert.ok(deck.slides.length >= 2);
  });

  it('handles empty input with helpful slide', () => {
    const deck = parseNotesToSlides('   \n\n');
    assert.equal(deck.slides.length, 1);
    assert.match(deck.slides[0].bullets[0] || deck.slides[0].title, /Paste|Empty|deck/i);
  });

  it('respects maxSlides and reports truncated', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `## S${i}\n- a\n`).join('\n');
    const deck = parseNotesToSlides(lines, { maxSlides: 5 });
    assert.ok(deck.slides.length <= 5);
    assert.equal(deck.meta.truncated, true);
  });

  it('detects ALL CAPS section titles', () => {
    const deck = parseNotesToSlides('AGENDA\n- intro\n- demo');
    assert.ok(deck.slides.some((s) => s.title === 'AGENDA'));
  });
});

describe('renderDeckHtml', () => {
  it('emits navigable self-contained html for each theme', () => {
    const deck = parseNotesToSlides('# T\n## A\n- one\nNote: aside');
    for (const id of Object.keys(THEME_PRESETS)) {
      const html = renderDeckHtml(deck, id, { showNotes: true });
      assert.match(html, /<!DOCTYPE html>/i);
      assert.match(html, /class="slide/);
      assert.match(html, /ArrowRight/);
      assert.match(html, /aside|notes/i);
      assert.ok(html.includes(THEME_PRESETS[id].bg) || html.includes('var(--bg)'));
    }
  });

  it('escapes html in titles', () => {
    const deck = {
      title: '<script>',
      slides: [{ title: '<img onerror=x>', bullets: ['a<b>'], notes: [], kind: 'title' }]
    };
    const html = renderDeckHtml(deck, 'midnight');
    assert.doesNotMatch(html, /<img onerror/);
    assert.match(html, /&lt;img/);
  });
});

describe('freemium gate', () => {
  it('tracks usage against free limit in memory store', () => {
    const mem = new Map();
    const store = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v))
    };
    assert.equal(getUsageCount(store), 0);
    let gate = canGenerate(store, 3, false);
    assert.equal(gate.ok, true);
    assert.equal(gate.remaining, 3);
    incrementUsage(store);
    incrementUsage(store);
    incrementUsage(store);
    gate = canGenerate(store, 3, false);
    assert.equal(gate.ok, false);
    assert.equal(gate.remaining, 0);
    gate = canGenerate(store, 3, true);
    assert.equal(gate.ok, true);
  });

  it('unlocks pro flag', () => {
    const mem = new Map();
    const store = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v))
    };
    assert.equal(isProUnlocked(store), false);
    unlockPro(store);
    assert.equal(isProUnlocked(store), true);
  });
});
