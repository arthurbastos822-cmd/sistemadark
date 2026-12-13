---
name: Staghorn Content OS
world: cutting-room
mode: operate
---

# Staghorn visual system — Cutting Room

Staghorn is a dark content-operations workspace. Every route — dashboard, channels, ideas, editor, agents, voiceover, schedule, publish, analytics, niches and audio — shares one system: a near-black control-room canvas, a flush rail that reads like console hardware, cool-neutral ivory ink and **one** signal colour, tungsten copper. Surfaces are flat, geometry is squared, and type does the work that decoration used to do.

The direction replaced the earlier floating "quiet app" language (inset rounded rail, 20–26px cards, fully rounded pills, one inverted ivory card). The legacy layers (`globals.css`, `system.css`, `ops-ui.css`, `design-system.css`, `content-os.css`) still load first and remain the base for components; `app/studio-os.css` loads **last** and is the shipped layer. It remaps the `--os-*` tokens and the shared primitives, so old components inherit the new language without JavaScript changes.

## Foundation

- **Canvas** `--os-bg #070809`; frame `--os-frame #0A0C0D`; surface `#0F1214`; raised `#131718`; well `#090B0C`; hover `#181D1F`.
- **Hairlines** `--os-line #22282A`, `--os-line-soft #191E20`, `--os-line-strong #333C3F`. Dividers are 1px lines; shadows are reserved for things that actually float.
- **Ink** `--os-text #F0EDE6` (cool ivory); `--os-text-soft #D4D0C7`; `--os-soft #ABA79D`; `--os-muted #7E7B73`; `--os-faint #605E57`.
- **One signal: tungsten copper** `--os-accent #D08B57`, hover `#E39E68`, ink on copper `#150D07`. Primary actions, active navigation, the current workflow stage, focus and progress all use it. Nothing else is coloured for decoration.
- **Status is semantic and quiet**: sage `#8FD4A8`, amber `#E4C97E`, rose `#EC938C`, blue `#8CC0E4`. Status always pairs colour with text and a small LED dot; colour alone never carries meaning.
- **Depth**: a fixed 32px drafting grid at 2% white under the workspace, plus a barely-there copper wash at the top of the page. Panels carry a 1px inset top highlight instead of a drop shadow.
- **Texture**: no glass, no neon, no decorative gradients, no glow except the 2px active-rail signal.

## Shape and space

- The rail is flush: `0` radius, full viewport height, separated by a hairline. Panels are `12px` (`--st-radius-lg`), controls `5px`, tags `3px`, modals `12px`, avatars `5px`. Nothing is fully rounded except the 6px status dot and the scrollbar thumb.
- Spacing scale: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 48 (`--st-space-*`). Vertical rhythm: page header 20px bottom + 22px margin, section gaps 14px, card padding 14–18px.
- Content max width 1500px inside the rail, 26–30px gutters; the dashboard and operational tables use the extra width.

## Typography

Self-hosted via `next/font/local` (`app/fonts/`), no CDN at build time.

- **Display — Sora** (`--st-font-display`): page titles, dashboard figures, modal titles. Page titles `clamp(26px, 2.4vw, 34px)` / 640 / `-.035em`; stat figures `clamp(28px, 2.4vw, 38px)` / 640 / `-.04em`, tabular.
- **Body — Plus Jakarta Sans** (`--st-font-body`): everything else. Section titles 13.5px / 600; body 12.5–13px / 1.55; labels 10–12.5px.
- **Mono — JetBrains Mono** (`--st-font-mono`): kickers, group labels, timecodes, counters and data captions. 8.5–9.5px uppercase at `.13–.16em`; figures use `.06em`.
- Titles are sentence case. Uppercase is limited to short labels and mono metadata, never to sentences or headings.
- Line length is capped around 62ch for subtitles and empty-state copy.

## Motion

Motion explains state; it never delays content.

- **Entrances**: 300ms rise/fade for the first three content regions, 40–70ms stagger. The dashboard's console strip and panels do not animate.
- **Interaction**: 130–210ms for colour, border, background and focus. No hover lift, no button scale, no nav bounce.
- **Dock/resize**: 320ms drawer easing `cubic-bezier(.32,.72,0,1)`; the active-rail marker scales in over 240ms.
- **Count-up**: integer figures count once when data arrives (MotionFX), 900ms.
- **Reduced motion**: all entrances, sweeps and marker animations are disabled; spinners slow to 2.4s. Checked in CSS and in `components/MotionFX.js`.

## Component language

- **Shell rail**: 244px flush graphite rail (72px collapsed), 66px brand block with a 32px copper tile, numbered workflow groups (`01 Operação` … `04 Inteligência`), a 36px link row with a 2px copper signal bar for the active route, a bottom "Fluxo" panel that marks the current stage with a copper dot, and Settings + operator card at the base. Below 900px it becomes an overlay drawer with a scrim.
- **Topbar**: 60px sticky, blurred console bar with a mono breadcrumb (`home / group / page`), a 34px search well with a `⌘K` cap, Create as the copper primary, bell and avatar. The crumb shows page context the rail cannot.
- **Page headers**: eyebrow (mono, dot), display title, one-line subtitle, then actions aligned to the baseline; a hairline closes the header. `.page-head`, `.sys-page-head`, `.tts-page-head` and `.ops-head` share this.
- **Buttons**: 36px tall, 5px radius, 12.5px/500. Primary = copper fill with dark ink; secondary = raised graphite + hairline; ghost = transparent + hairline; danger = rose-tinted well. `btn-sm` 30px, `btn-xs` 26px. Focus is a 2px copper ring with 2px offset.
- **Inputs/selects/textarea**: 38px, `--os-well` fill, hairline, 5px radius, 12.5px text. Focus turns the border copper with a 3px 12% halo. Invalid fields use the rose token and an inline message.
- **Tags/badges**: rectangular 3px tags at 10.5px with a hairline and a 5px LED for semantic states; no pills.
- **Segmented controls**: a well track with 3px padding and 28px segments; the selected segment is `--os-surface-3`, not a floating pill.
- **Dashboard console strip**: the six figures share one bordered strip divided by hairlines. The featured figure is marked by a copper-tinted cell, a copper number and an inset bottom copper keyline — never an inverted white card. Labels are mono above large display figures with a short caption.
- **Charts**: hairline grid, copper for the active series, `--os-line-strong` for totals, mono axes.
- **Tables**: 8.5px mono uppercase headers, 12–12.5px cells, hairline rows, hover tint, horizontal scroll contained inside `.table-wrap`.
- **Cards/panels**: `12px`, surface fill, hairline, inset top highlight. Hover changes the border only.
- **Modals**: 12px, `--os-raised`, overlay scrim with 5px blur above the rail, max height `100dvh − 32px` with internal scroll. Confirmations use the shared `ConfirmDialog`, never `window.confirm`.
- **Toasts**: 12px raised surface with a 3px semantic edge, title plus one line of context, aria-live region.
- **Empty/loading/error**: dashed empty regions with a named next action; channel loading uses three skeleton cards; errors state what failed, that nothing was changed, and offer "Tentar de novo".
- **Channels (`ch-*`)**: a search/filter toolbar, auto-fill card grid (300px min), 42px avatar tile with initials fallback, a three-fact definition strip, and actions at the foot (open, connect, edit, delete). Deletion is confirmed in a dialog.

## Themes

The Settings sheet still offers the four palettes (stored per device as `staghorn-theme`): **Ink & Copper** (default), **Cold Slate**, **Noir**, **Papel**. Each remaps only `--os-*`/`--sd-*` tokens; structure, type, spacing and motion are identical. Cutting Room's copper signal follows the palette token, so the copper-specific hard values are limited to semantic `rgba()` halos that read correctly in the dark palettes.

## Responsive rules

- **≥1181px**: full rail; console strip 6 columns.
- **≤1180px**: strip 3 × 2; channel grid min 280px.
- **≤900px**: rail becomes a drawer (`min(300px, 88vw)`), content loses its left margin, topbar 56px, workflow panel hidden, analytics KPIs stack as cards.
- **≤720px**: topbar keeps burger + search + Create + bell + avatar, breadcrumb hidden; strip 2 columns with correct divider resets; kanban stack; channel toolbar wraps; KPI grid 2 columns; modals scroll internally.
- **≤430px**: Create collapses to an icon, channel facts go one column, table actions and page actions go full width, toasts span the viewport.
- No horizontal page scroll at any width; tables scroll inside their own region.

## Accessibility

- Visible 2px copper focus on every interactive control (`:focus-visible`), never removed.
- Dialog semantics (`role="dialog"`, `aria-modal`, labelled title), overlay click to close, Escape where the component supports it.
- Status is never colour-only: text + LED, `aria-current` on the active stage and breadcrumb, `aria-selected`/`aria-controls` on tabs, `role="status"` for loading and toasts.
- Decorative SVGs are `aria-hidden`; icon-only buttons carry `aria-label`.
- Contrast: body text ≥ 7:1 on the canvas, muted metadata ≥ 4.5:1; disabled controls remain readable.
- `prefers-reduced-motion` disables entrance, sweep and marker animations.

## Implementation boundary

`app/layout.js` imports the layers in order: `globals.css` → `system.css` → `ops-ui.css` → `design-system.css` → `content-os.css` → **`studio-os.css`**. `content-os.css` still owns most component internals; `studio-os.css` overrides its tokens and primitives, so new work should extend the final layer rather than editing the 139KB base.

This document governs presentation only. It does not authorize changes to API behaviour, Prisma, route semantics, auth, workers or persisted data.
