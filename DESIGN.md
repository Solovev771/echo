# Aura · visual system

Agent-facing snapshot of the live brand (menu + stash). Keep new UI on these rails — do not invent a second look.

## Brand

- **Name:** HookahPlace Aura / Аура
- **Surfaces:** public menu (`/`), warehouse (`/stash`)
- **Voice:** dark, amber heat, calm warehouse chrome — not “AI SaaS”

## Tokens (`src/app/globals.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--aura-black` | `#0b0b0b` | page ground |
| `--aura-paper` | `#111111` | panels |
| `--aura-white` | `#f5f5f5` | primary text |
| `--aura-muted` | `#a8a8a8` | secondary text |
| `--aura-glow` | `#e86a17` | primary CTA fill |
| `--aura-amber` | `#d4782a` | accents, focus, links |

## Type

- Display / UI: **Onest** (`--font-display`)
- Story italic: **CoFo Robert** (`--font-story`) — menu storytelling only
- No Inter / system-ui as the hero face

## Rules

1. **One amber family** — no purple-to-indigo gradients, no cyan glow.
2. **Warehouse hits** use `.stash-hit` (hover / press / `:focus-visible` / reduced motion already handled).
3. **Hard navigation** inside `/stash` (`<a href>`), not soft RSC client transitions.
4. **Cards are rare** — only when they contain a real interaction; hero of the public menu is full-bleed atmosphere, not inset media cards.
5. Prefer existing CSS variables over hard-coded hex; if you must hard-code, match the amber scale (`#e86a17` / `#d4782a` / `#f0a65a`).

## Out of scope for theme kits

Do not restyle Aura with Hallmark theme packs or Impeccable “new world” comps. Those tools may **critique/audit** only; shipping looks stay Aura.
