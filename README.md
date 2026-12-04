# DeckPunch — Messy Notes → Polished Slides

**Punch chaotic meeting notes, markdown outlines, and bullet dumps into multi-theme slide decks** — fully in-browser, with speaker notes, keyboard navigation, and one-click HTML / Print-PDF export.

[![Live](https://img.shields.io/badge/live-deckpunch-7c9cff)](https://deckpunch-messy-notes-to-slides.vercel.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-22d3ee)](./LICENSE)

## Why

Founders and PMs still paste raw notes into Google Slides and reformat for 20 minutes. DeckPunch detects `#` headings, bullets, numbered lists, `---` breaks, and `Note:` / `Speaker:` lines, then emits a presentable deck in one click.

## Features

- **Zero upload** — parsing & rendering run client-side only
- **5 themes** — Midnight Pro, Linear Light, Academic Serif, Pitch Neon, Forest Brief
- **Speaker notes** — lines like `Note: pause here` become presenter asides
- **Export** — self-contained HTML (keyboard nav + print CSS) or browser Print → PDF
- **Freemium** — 3 free punches / day (localStorage), then Pro unlock ($12 lifetime checkout hook)
- **Waitlist capture** — email leads stored locally for Day-1 conversion

## Quick start

```bash
git clone https://github.com/Sunzzx/deckpunch-messy-notes-to-slides.git
cd deckpunch-messy-notes-to-slides
npm test
npx --yes serve public -p 4173
# open http://localhost:4173
```

## Usage

1. Paste markdown or messy notes into the editor  
2. Pick a theme  
3. Hit **Punch Deck**  
4. Navigate with ←/→, **Present**, **Export HTML**, or **Print / PDF**

### Example input

```markdown
# Q4 Review
## Wins
- Shipped freemium gate
Note: Mention Acme renewal
## Risks
1. Scope creep
---
## Ask
- Freeze scope Friday
```

## Monetization

| Tier | Limit | Price |
|------|-------|-------|
| Free | 3 deck generations / day | $0 |
| Pro  | Unlimited + all themes | $12 lifetime (Stripe Payment Link) |

Checkout hook: `https://buy.stripe.com/test_eVaeVxg7C7X6gJG144` (swap to live link in production).  
Return URL with `?pro=1` or use **I already paid — unlock locally** for offline Pro flag.

## Tests

```bash
npm test
```

Node native test runner covers parser structure, HTML escaping, theme render, and freemium gate math.

## Stack

- Vanilla ES modules (no build step)
- Vercel static hosting (`public/` + `vercel.json` rewrites)
- localStorage freemium + lead vault

## License

MIT © Sunzzx
