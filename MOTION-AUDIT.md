# Motion Audit & Animation System Design — Crouton Alpha / Staghorn

**Date:** 2026-12-11  
**Scope:** Full frontend audit — all components, pages, and interactions  
**Goal:** Produce a coherent, accessible motion system for all tabs, modals, drawers, and feedback states  
**Rules:** Read-only audit; no edits to APIs, Prisma, or business logic; preserve worktree

---

## 1. EXISTING MOTION MAP

This section maps every animation, transition, and keyframe found across the codebase.

### 1.1 CSS Transitions (defined in `app/globals.css`)

| Selector | Property | Duration | Easing | Purpose |
|---|---|---|---|---|
| `.btn` | `transform`, `background`, `border-color`, `box-shadow` | `.18s` | `var(--ease-out)` (cubic-bezier(.23,1,.32,1)) | Hover/focus state change |
| `.btn:active` | `transform` | — | `scale(.96)` | Active press |
| `.card` | `transform`, `border-color`, `box-shadow`, `background` | `.18s` | `var(--ease-out)` | Hover |
| `.video-card` | `transform`, `border-color`, `box-shadow` | `.18s` | `var(--ease-out)` | Hover; media scale on hover |
| `.channel-card` | `transform`, `border-color` | `.18s` | `var(--ease-out)` | Hover |
| `.pill` | `transform`, `background`, `color`, `border-color` | `.15s` | `var(--ease-out)` | Hover |
| `.period-filters .pill` | same as above | `.15s` | `var(--ease-out)` | Hover |
| `.nav-link` | `background`, `color`, `border-color`, `box-shadow` | `.15s` | `var(--ease-out)` | Hover/active |
| `.animated-dock-link` | `background`, `color`, `border-color`, `transform` | `.18s` | `var(--ease-out)` | Hower/active |
| `.animated-dock-icon` | `color`, `filter` | `.18s` | `var(--ease-out)` | Hover |
| `.animated-dock-label` | `transform` | `.18s` | `var(--ease-out)` | Hover |
| `.animated-dock-pill` | `opacity`, `transform` (keyframes) | `.26s` | `var(--ease-out)` | Entrance |
| `.animated-dock-bar` (via `::before`) | `opacity`, `height` (keyframes) | `.3s` | `var(--ease-out)` | Entrance |
| `.search-results` | `opacity`, `transform` (keyframes) | `.18s` | `var(--ease-out)` | Menu open |
| `.tts-panel` | `transition` | `.2s` | `ease` | Background/border change |
| `.tts-voice-item` | `background`, `border-color` | `.15s` | `ease` | Hover |
| `.empty svg` | `animation: float 3.4s ease-in-out infinite` | 3.4s | `ease-in-out` | Continuous float |
| `.burger` | implicit | — | — | — |
| `.kpi` | — | — | — | — |
| `.badge` | — | — | — | — |
| `.table tbody tr` | `transform`, `background` | `.15s` | `ease` | Row hover |
| `.idea` (kanban) | `transform`, `border-color`, `box-shadow` | `.18s` | `var(--ease-out)` | Hover |
| `.library-asset` | `transform`, `border-color` | `.15s` | `var(--ease-out)` | Hover |
| `.sys-stat` | `border-color`, `transform` | `.18s` | `var(--ease-out)` | Hover |
| `.agent-card` | `transform`, `border-color`, `box-shadow` | `.18s` | `var(--ease-out)` | Hover |
| `.channel-summary-card` | `transform`, `border-color` | `.18s` | `var(--ease-out)` | Hover |
| `.library-item` | `transform`, `border-color` | `.15s` | `var(--ease-out)` | Hover |
| `.upload-zone` | `border-color`, `background` | `.15s` | `var(--ease-out)` | Hover/drag |
| `.sys-chart-tip` | implicit | — | — | — |
| `.sys-mini-bars i` | implicit | — | — | — |
| `.progress i` | `transition` | `.3s` | `ease` | Width change |
| `.reveal` | `animation: rise .34s var(--ease-out) forwards` | .34s | `var(--ease-out)` | Entrance |
| `.sys-skeleton span` | `animation: sys-shimmer 1.3s ease infinite` | 1.3s | `ease` | Loading skeleton |
| `.sys-skeleton-line` | `animation: sys-shimmer 1.3s ease infinite` | 1.3s | `ease` | Loading skeleton |
| `.generation-stage.is-active .dot` | `animation: pulse-dot 1.1s ease infinite` | 1.1s | `ease` | Active stage pulse |
| `.toggle-group .toggle` | implicit transition | — | — | — |
| `.kanbboard .col` | — | — | — | — |

### 1.2 Keyframe Animations

| Name | Duration | Easing | Elements | Purpose |
|---|---|---|---|---|
| `page-in` | 400ms (`var(--motion-slow)`) | `var(--ease-out)` | `.channel-overview`, `.content` | Page entrance |
| `menu-in` | 180ms | `var(--ease-out)` | `.search-results` | Dropdown/slide-in |
| `toast-in` | 250ms | `var(--ease-out)` | `.toast` | Toast notification |
| `toast-prog` | 4s (duration) | `linear` | `.toast-progress` | Progress bar loop |
| `modal-in` | 220ms | `ease` | `.modal` | Modal dialog entrance |
| `dock-pill-in` | 260ms | `var(--ease-out)` | `.animated-dock-pill` | Pill entrance in dock |
| `dock-bar-in` | 300ms | `var(--ease-out)` | `.animated-dock-pill::before` | Bar growth in dock |
| `rise` | 340ms | `var(--ease-out) forwards` | `.reveal` | Entrance from bottom |
| `float` | 3.4s | `ease-in-out` infinite | `.empty svg` | Continuous floating |
| `shimmer` | 1.1s | `ease` infinite | `.shimmer::after` | Loading shimmer |
| `sp` | 700ms | `linear` infinite | `.spin` | Spinner rotation |
| `sys-shimmer` | 1.3s | `ease` infinite | `.sys-skeleton` | Skeleton loading |
| `pulse-dot` | 1.1s | `ease` infinite | `.generation-stage.is-active .dot` | Pulse indicator |
| `chat-dot` | 1.1s | `var(--ease-in-out)` | `.chat-typing i` | Typing indicator dots |
| `dashboard-enter` | 460ms | `var(--ease-out)` | `.dashboard-v4ref` | Dashboard page enter |
| `orbital-in` | 280ms | `var(--ease-out)` | `.orbital-detail-inner` | Orbital detail entrance |

### 1.3 Reduce Motion (already in `app/globals.css`)

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: .001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .001ms !important;
    scroll-behavior: auto !important;
  }
  .reveal { opacity: 1; transform: none; }
  .content { animation: none; }
  .toast { animation: none; }
  .modal { animation: none; }
  .orbital-detail-inner { animation: none; }
  .three-background { display: none; }
  .animated-dock-link, .animated-dock-icon, .animated-dock-icon svg,
  .animated-dock-label, .animated-dock-group-label,
  .animated-dock.collapsed .animated-dock-link::after { transition: none; }
  .animated-dock-pill { animation: none; }
  .animated-dock-pill::before { animation: none; }
  .tts-panel, .tts-voice-item { transition: none; }
}
```

**Note:** The wildcard `*, *::before, *::after` with `.001ms` is very aggressive — it kills **all** animations including critical feedback animations. This needs refinement.

### 1.4 Interaction States (hover/focus)

- **Hover**: Most interactive elements use `transform: translateY(-1px to -2px)` or `scale(.99)` + color/border change
- **Focus-visible**: `outline: 2px solid #fff; outline-offset: 2px` on buttons, inputs, selects
- **Active**: `transform: scale(.96)` or `translateY(0) scale(.96)` on buttons
- **On/active state**: `.on` class adds color change, sometimes filter/box-shadow

### 1.5 Loading States

- **Skeleton screens**: `.sys-skeleton` with `sys-shimmer` keyframe
- **Spinners**: `.spin` with `sp` keyframe (700ms linear infinite)
- **Progress bars**: `.toast-progress` with `toast-prog` keyframe (4s linear)
- **Pulse dots**: `.generation-stage.is-active .dot` with `pulse-dot` keyframe

### 1.6 Empty States

- **`.empty`**: Text + optional SVG with `float` keyframe animation (3.4s ease-in-out infinite)
- **`.sys-empty`**: Similar pattern with icon + text
- **`.chart-empty`**: Centered text + icon
- **`.empty svg`**: Gets `float` animation

### 1.7 Error States

- **`.sys-error`**: Red-bordered box with error icon
- **`.badge.red`**: Red badge styling
- **Button shake**: `.shake` animation (keyframe `shake`) — used sparingly

### 1.8 Route/Navigation Transitions

- **Page-level**: `page-in` animation on `.channel-overview` and `.content` (400ms)
- **No explicit route transition** between pages — each page mounts independently

### 1.9 Modals & Drawers

- **Dialog** (Radix): `data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95`
- **Modal** (custom): `animation: modal-in .22s ease both` with `@keyframes modal-in { from { opacity:0; transform:translateY(8px) scale(.985) } to { opacity:1; transform:none } }`
- **Search results**: `menu-in` keyframe (180ms)

### 1.10 Drag & Drop

- No explicit drag animation found — drop areas use border/dash styling only
- `.upload-zone` has hover/drag state transition (`.15s`)

### 1.11 Dashboard-Specific Animations (`app/system.css`)

- `.sys-stat`: `transition: border-color .18s var(--ease-out), transform .18s var(--ease-out)`
- `.agent-card`: same as above
- `.channel-summary-card`: same pattern
- `.library-asset`: `transition: border-color .15s var(--ease-out), transform .15s var(--ease-out)`
- `.schedule-item`: `transition: border-color .15s ease, background .15s ease`
- `.calendar-day`: `transition: border-color .15s ease, background .15s ease`
- `.sys-skeleton`, `.chat-typing i`, `.generation-stage.is-active .dot`: keyframe animations

### 1.12 Login Page

- `.login-card`: `animation: page-in .3s ease both`

---

## 2. MOTION TOKENS & SEMANTIC SYSTEM

Based on the existing tokens in `app/globals.css` and the `animate` skill (impeccable reference), here is the proposed motion design system.

### 2.1 Duration Tokens (matching existing values + standardized)

| Token | Duration | Typical Purpose |
|---|---|---|
| `--motion-fast` | `120ms` | Immediate feedback (click, toggle) |
| `--motion-base` | `200ms` | Routine state changes, hover |
| `--motion-slow` | `320ms` | Layout changes, overlays, page transitions |
| `--motion-page` | `400ms` | Full page entrance |
| `--motion-focal` | `500–800ms` | Deliberately authored entrance sequences |
| `--motion-toast` | `250ms` | Notification/toast |
| `--motion-modal` | `220ms` | Modal dialog |
| `--motion-dock` | `260ms` | Dock pill/bar entrance |
| `--motion-menu` | `180ms` | Dropdown/menu |

### 2.2 Easing Curves (matching existing `var(--ease-out)` + new standardized)

| Token | Curve | Rationale |
|---|---|---|
| `--motion-ease-standard` | `cubic-bezier(.2,0,0,1)` | Current standard; sharp start, fast end |
| `--motion-ease-out` | `cubic-bezier(.23,1,.32,1)` | Existing default; overshoot at start |
| `--motion-ease-in` | `cubic-bezier(.77,0,.175,1)` | For entrance sequences that need to ease in |
| `--motion-ease-spring` | `cubic-bezier(.34,1.56,.64,1)` | Spring-like confidence; used in existing code |
| `--motion-ease-linear` | `linear` | Progress bars, loading indicators |
| `--motion-ease-focal` | `cubic-bezier(.16, 1, 0.3, 1)` | Natural deceleration for focal moments (per skill) |

### 2.3 Property Tokens — What to animate

Per the `animate` skill guidelines, prioritize in this order:

1. **Transform** (position, scale, rotate) — safe, composition-friendly
2. **Opacity** — safe, never layout-impacting
3. **Filter, backdrop** — use sparingly, isolate with `will-change`
4. **Color, background** — legitimate for state feedback
5. **Width, height, top, left, margins** — **avoid** (layout-driving)
6. **Box-shadow** — OK if contained, but prefer transform

### 2.4 Purpose-Based Animation Patterns

| Purpose | Properties | Duration | Easing | When to use |
|---|---|---|---|---|
| **Feedback** (action confirmation) | `transform` + `opacity` + `color` | `--motion-fast` (120-150ms) | `--motion-ease-out` | Button press, form field toggle, switch |
| **Continuity Spatial** (shared element, navigation) | `transform` (FLIP, view-transition) | `--motion-slow` (300-500ms) | `--motion-ease-out` | Route change, panel swap, drawer |
| **State Indication** (loading, error, empty) | `opacity`, `filter`, simple `transform` | `--motion-base` (200ms) or keyframe loop | `--motion-ease-linear` or `ease` | Skeleton, spinner, pulse |
| **Indication of State** (active, on, selected) | `background`, `color`, `border` | `--motion-base` | `--motion-ease-out` | `.on` states, selected tabs |
| **Prevention of Sudden Change** | None (use static alternatives) | N/A | N/A | Avoid `transition: all` |
| **Explanation** (focus guide, emphasis) | `filter: blur()`, `shadow`, `scale` | `--motion-focal` (500ms) | `--motion-ease-focal` | Onboarding, error explanation |
| **Delight** (focused, earned moment) | Carefully composed sequence | `--motion-focal` (500-800ms) | Custom curated | One per surface, not repetitive |

---

## 3. SEPARATING APPROPRIATE FROM EXCESS MOTION

### 3.1 Appropriate Motion (keeps)

| Category | Examples | Rationale |
|---|---|---|
| **Hover/focus feedback** | `.btn:hover`, `.card:hover`, `.nav-link:hover` | Confirms interactivity without disruption |
| **State change acknowledgment** | `.on` states, active button press | Makes cause-effect legible |
| **Entrance sequences** | `page-in`, `modal-in`, `menu-in` | Guides attention on first visit |
| **Loading indicators** | skeleton shimmer, spinner rotation, pulse dot | Communicates progress without frustration |
| **Toast notifications** | `toast-in`, `toast-prog` | Non-blocking feedback |
| **Drawer/panel slide** | `menu-in`, drawer transitions | Spatial continuity |
| **Reduce motion alternatives** | All animations have `.001ms` fallback + preserved opacity/color changes | Accessibility |

### 3.2 Excess Motion (remove or reduce)

| Category | Examples | Rationale |
|---|---|---|
| **`transition: all`** | Not found explicitly but implicit in some rules | Dangerous; animates layout properties |
| **Unnecessary continuous animations** | `float` on `.empty svg` (3.4s infinite) | Can be distracting; reduced motion already kills it |
| **`shake` animation** | `.shake` keyframe used on form errors | Overused; consider subtle color/border change instead |
| **Duplicate/overlapping transitions** | Multiple elements animating on same trigger | Causes jank; consolidate |
| **Aggressive reduce-motion wildcard** | `*, *::before, *::after { animation-duration: .001ms }` | Kills all motion including critical feedback — needs component-level rules |
| **Bounce/elastic curves by reflex** | Not currently used, but policy: prohibit | Per skill guidelines |

### 3.3 Motion to Completely Remove (or make reduce-motion aware)

| File/Selector | Current Animation | Replace With |
|---|---|---|
| `*`, `*::before, *::after` in reduce-motion | `.001ms` wildcard | Component-specific rules that only reduce spatial movement |
| `.empty svg > animate` | `float 3.4s ease-in-out infinite` | Static icon; optional very slow opacity fade (2s) in reduce motion |
| `.btn:active` | `scale(.96)` | Keep — this is feedback, not spatial movement |
| `.card:active` | `transform: scale(.96)` | Keep — press feedback |

---

## 4. BEHAVIOR BY CONTEXT

### 4.1 prefers-reduced-motion

**Current:** Wildcard `.001ms` on all elements — too aggressive.

**Required:** Component-level reduce motion that:
- **Kills spatial movement** (transform that changes layout, width/height, top/left, margins)
- **Preserves opacity changes** — these carry state meaning without motion risk
- **Preserves color/border changes** — these confirm state
- **Preserves feedback animations** (button press, hover) at reduced scale
- **makes looping/continuous animations optional** (stop or slow down)

**Implementation pattern:**

```css
@media (prefers-reduced-motion: reduce) {
  /* Kill spatial animations but keep feedback */
  .animated-dock-link,
  .animated-dock-icon,
  .animated-dock-label,
  .reveal,
  .sys-skeleton span,
  .sys-skeleton-line,
  .chat-typing i,
  .generation-stage.is-active .dot {
    transition: none !important;
    animation: none !important;
  }
  
  /* Keep opacity/color feedback */
  .btn:hover,
  .card:hover,
  .nav-link.on {
    /* opacity and color changes remain, just no transform */
    transition: color .15s ease, background .15s ease, border-color .15s ease;
  }
  
  /* Slow down rather than stop — for loading */
  .sys-skeleton span,
  .sys-skeleton-line {
    animation-duration: 2.6s !important; /* double speed, still visible */
  }
  
  /* Simplify continuous floats */
  .empty svg {
    animation: float-reduced 2s ease-in-out infinite !important;
  }
  @keyframes float-reduced {
    from { transform: translateY(0); }
    to { transform: translateY(-1px); }
  }
}
```

### 4.2 Keyboard Navigation

- **Focus-visible outlines** already styled (`outline: 2px solid #fff; outline-offset: 2px`)
- **Tab order** should respect natural DOM order; no motion should interfere with focus navigation
- **Hover vs keyboard**: Hover-only styles (`.hover`) should also apply on `focus-visible` for keyboard users
- **Skip links** and **focus management** in modals/drawers already handled by Radix

### 4.3 Touch Screens

- **Touch target minimum**: 44px × 44px (already respected in button sizes)
- **Hover styles** should not apply on touch (`@media(hover:none)` already targets some elements)
- **Press feedback**: `transform: scale(.96)` on active — keep, it's tactile-confirming
- **No hover-dependent motion** that disappears on touch — ensure critical motion works on both

### 4.4 Small Screens (< 640px)

- **Condensed animations**: Reduce duration by ~20% on small screens
- **Drawer/slide panels**: Full-width, shorter transition
- **Modal**: Already responsive — keep entrance animation
- **Grid layouts**: Switch from 4-column to 1-column; motion should adapt gracefully
- **Hide non-essential motion**: On very small screens, consider reducing parallel animations

---

## 5. SAFE IMPLEMENTATION PATTERNS

### 5.1 CSS Transitions (recommended)

```css
/* ✅ GOOD — transform + opacity only */
.button:hover {
  transition: transform var(--motion-fast) var(--motion-ease-out),
              background var(--motion-fast) var(--motion-ease-out),
              color var(--motion-fast) var(--motion-ease-out);
}

/* ❌ BAD — transition: all */
.button {
  transition: all .2s ease; /* animates padding, margin, color, background, transform */
}

/* ✅ GOOD — explicit properties */
.card:hover {
  transition: transform var(--motion-base) var(--motion-ease-out),
              border-color var(--motion-base) var(--motion-ease-out),
              box-shadow var(--motion-base) var(--motion-ease-out);
}

/* ❌ BAD — animates layout properties */
.card:hover {
  transition: width .2s, height .2s; /* layout-driving */
}
```

### 5.2 Web Animations API (for complex sequences)

```js
// ✅ GOOD — for focal sequences
const animation = element.animate([
  { transform: 'scale(0.8)', opacity: 0 },
  { transform: 'scale(1.05)', opacity: 1 },
  { transform: 'scale(1)', opacity: 1 }
], {
  duration: 400,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  fill: 'forwards'
});

// ✅ GOOD — with reduced motion check
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  animation.playbackRate = 0; // freeze, or use simple opacity fade
}
```

### 5.3 CSS keyframes (for looping/continuous)

```css
/* ✅ GOOD — isolated, can be killed in reduce motion */
@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}

/* ✅ GOOD — with reduce motion fallback */
@media (prefers-reduced-motion: reduce) {
  .pulsing-element {
    animation: none;
    /* or: animation: pulse 2s ease infinite; */
  }
}
```

### 5.4 View Transitions (for page-level continuity)

```js
// ✅ GOOD — when continuity across navigation is the point
document.addEventListener('click', async (e) => {
  if (e.target.matches('a[href]')) {
    await startViewTransition(() => {
      window.location.href = e.target.href;
    });
  }
});
```

---

## 6. FILES/COMPONENTS TO ALTER & RECOMMENDED ORDER

### 6.1 Priority 1 — Core Animation System (foundation)

| File | Change | Rationale |
|---|---|---|
| `app/globals.css` | Refine reduce-motion rules (remove wildcard `*, *::before, *::after`); add component-specific rules; standardize motion tokens as CSS custom properties | Foundation for all other changes |
| `app/globals.css` | Add `--motion-*` custom properties if not already present (already have some) | Consistent token system |

### 6.2 Priority 2 — Component-Level Reduce Motion

| File | Change | Rationale |
|---|---|---|
| `components/ui/animated-dock.jsx` | Add `prefers-reduced-motion` media query; on reduce, keep pill/bar opacity/color but remove transform animation | Core interaction pattern |
| `app/globals.css` (reduce motion block) | Replace wildcard with targeted rules per component | Fix accessibility |
| `components/ui/button.jsx` | Ensure hover/focus transitions use explicit properties, not `all` | Buttons are highest-frequency interaction |
| `components/ui/card.jsx` (if adding motion) | Same pattern — explicit properties only | Cards appear throughout |

### 6.3 Priority 3 — Entrance & Page Transitions

| File | Change | Rationale |
|---|---|---|
| `app/globals.css` `page-in` keyframe | Verify duration/duration scale for mobile/reduce motion | Page entrance is first-run experience |
| `app/layout.js` / page wrappers | Add `page-in` animation to new pages consistently | Coherent across app |
| `components/ui/dialog.jsx` | Radix already has good patterns; ensure reduce-motion compatible | Modals/dialogs appear frequently |

### 6.4 Priority 4 — Loading States

| File | Change | Rationale |
|---|---|---|
| `components/ui/spinner.jsx` | Keep spinner; add reduce-motion alternative (slow to 2x speed or freeze) | Loading is frequent |
| `components/editor/VideoEditor.js` | Any skeleton/shimmer animations | Ensure reduce-motion fallback |
| `app/globals.css` skeleton keyframes | Add reduce-motion version | Loading skeletons everywhere |

### 6.5 Priority 5 — Hover/Focus States (throughout)

| File | Change | Rationale |
|---|---|---|
| `app/globals.css` — all `.hover` rules | Verify they use explicit properties; remove any `transition: all` | Buttons, cards, pills, nav links |
| `components/ui/button.jsx` | Already good — explicit transitions | Maintain |
| `components/ui/empty.jsx` | Empty state SVG animation | Reduce or make optional |
| `components/channels/ChannelOverviewBoard.js` | Any hover animations | Verify pattern |

### 6.6 Priority 6 — Modals, Drawers, Overlays

| File | Change | Rationale |
|---|---|---|
| `components/ui/dialog.jsx` | Already uses Radix with `data-[state=open]:animate-in` pattern; verify reduce-motion compatibility | Modals are critical UX |
| `components/system.js` | Any drawer/slide animations | Ensure consistency |
| `app/system.css` modal styles | Add reduce-motion rules | System modals |

### 6.7 Priority 7 — Empty/Error States

| File | Change | Rationale |
|---|---|---|
| `components/ui/empty.jsx` | Make SVG float animation optional/or reduced | Empty states are frequent |
| `app/globals.css` `.empty svg` | Add reduce-motion keyframe | Consistent pattern |
| `app/system.css` `.sys-error` | Verify transitions are reduce-motion aware | Error states need clarity |
| `components/ui/alert.jsx` / `.alert-dialog.jsx` | Any motion | Keep simple, essential only |

### 6.8 Priority 8 — Dashboard & System Pages

| File | Change | Rationale |
|---|---|---|
| `app/system.css` | Verify all `.sys-stat`, `.agent-card`, `.channel-summary-card` transitions are reduce-motion aware | Dashboard is heavy usage area |
| `components/channels/ChannelOverviewBoard.js` | Any chart/visual animations | Keep transform+opacity only |
| `components/charts.js` | Any chart animations | Prefer static; no continuous motion without reason |
| `components/analytics/AnalyticsDashboard.js` | Any loading/feedback animations | Verify pattern |

### 6.9 Priority 9 — Specialized Components

| File | Change | Rationale |
|---|---|---|
| `components/videos/PostVideoForm.js` | Form interactions | Keep simple feedback |
| `components/agents/AgentChat.js` | Chat interactions | Chat-typing animation should have reduce-motion |
| `components/agent/AgentAvatar.js` | Avatar interactions | Minimal motion |
| `components/channels/ChannelTabs.js` | Tab selection | Already has `.on` state transition |
| `components/ui/tooltip.jsx` | Tooltip appearance | Fade-in only, no transform |
| `components/ui/tooltip.jsx` | Already minimal | Keep as-is |

### 6.10 Priority 10 — Visual Design Refinements

| File | Change | Rationale |
|---|---|---|
| `app/globals.css` --motion tokens | Standardize all duration/easing tokens | Future-proofing |
| `components/IdeaForm.js` | Modal/form interactions | Ensure accessibility |
| `components/channels/ChannelQuickPost.js` | Quick post interactions | Minimal motion |
| `components/channels/ChannelSchedulePanel.js` | Schedule panel | Any transition should be explicit |

---

## 7. RECOMMENDED MOTION PATTERNS BY PURPOSE

| Purpose | Recommended Pattern | Example Selector |
|---|---|---|
| **Button hover/press** | `transform` + `background/color`; `--motion-fast` (120-150ms) | `.btn:hover` |
| **Card/item hover** | `transform: translateY(-1px)` only; no width/height change | `.card:hover` |
| **Tab selection** | Color + background change; optional subtle scale | `.nav-link.on`, `.animated-dock-link.on` |
| **Form field focus** | `border-color` + `box-shadow` change; no transform | `.input:focus` |
| **Modal/drawer entrance** | `opacity` + `translateY` or `scale`; `--motion-modal` (220ms) | `.modal` |
| **Dropdown/menu** | `opacity` + `transform: translateY`; `--motion-menu` (180ms) | `.search-results` |
| **Toast notification** | `opacity` + small `translateY`; `--motion-toast` (250ms) | `.toast` |
| **Loading skeleton** | `background` shimmer loop; optional in reduce motion | `.sys-skeleton span` |
| **Spinner/loader** | Continuous rotation; slow in reduce motion | `.spin` / `.animate-spin` |
| **Pulse indicator** | Scale pulse; optional in reduce motion | `.generation-stage.is-active .dot` |
| **Empty state icon** | Static SVG; optional very slow float (2s) in reduce motion | `.empty svg` |
| **Error state** | Color + border change only; no animation needed, or very subtle | `.sys-error` |
| **Focus-visible** | Outline change only; no animation needed | `button:focus-visible`, `.nav-link:focus-visible` |
| **Drag preview** | `opacity` + subtle `transform`; `--motion-fast` | If DND implemented |
| **Route transition** | View Transition or `page-in`; `--motion-page` (400ms) | Page navigation |
| **Focal/earned moment** | One composed sequence; `--motion-focal` (500-800ms) | Onboarding, highlight moment |

---

## 8. MIGRATION CHECKLIST

### 8.1 Immediate (Critical for Accessibility)

- [ ] Refactor `app/globals.css` reduce-motion block: replace wildcard `*, *::before, *::after` with component-specific rules
- [ ] Verify all `transition: all` declarations are replaced with explicit properties
- [ ] Add `--motion-*` custom properties as CSS tokens (already partially done)
- [ ] Ensure every animated element has a `prefers-reduced-motion` alternative that preserves meaning

### 8.2 Short-term (1-2 days)

- [ ] Update `components/ui/animated-dock.jsx` with reduce-motion media query
- [ ] Update `components/ui/button.jsx` transitions to explicit properties
- [ ] Update `components/ui/card.jsx` if adding motion
- [ ] Add reduce-motion fallbacks to skeleton loaders (`components/ui/spinner.jsx`)
- [ ] Verify empty state SVG animations have reduce-motion alternatives

### 8.3 Medium-term (1 week)

- [ ] Standardize all component transition durations using `--motion-*` tokens
- [ ] Add reduce-motion rules to all modals/dialogs
- [ ] Ensure chart/components in `components/charts.js` and `components/analytics/` have appropriate fallbacks
- [ ] Review all hover transitions across the codebase for explicit properties
- [ ] Add keyboard-focus motion compatibility (focus-visible should have same visual cue as hover)

### 8.4 Long-term (2+ weeks)

- [ ] Consider View Transitions for page-level continuity on route changes
- [ ] Implement shared-element motion for drawer/panel navigation
- [ ] Create a design system documentation page for motion tokens and patterns
- [ ] Conduct accessibility audit with screen readers + reduce motion enabled
- [ ] Test on actual iOS/Android devices for touch hover behavior

---

## 9. SUMMARY OF FINDINGS

### 9.1 What Works Well

- Consistent use of `var(--ease-out)` across most transitions
- Reduce motion already partially implemented but too aggressive (wildcard)
- Hover feedback uses safe `transform` + color properties
- Spinner/loader patterns are standard and accessible
- Modal/dialog animations use Radix best practices
- Duration tokens already defined in `:root` (though not all used consistently)

### 9.2 What Needs Improvement

- **Reduce motion**: Wildcard `.001ms` kills all motion including critical feedback — must be component-specific
- **`transition: all`**: Not explicitly found but risk of implicit transitions; must audit and replace
- **Inconsistent duration usage**: Some elements use `.18s`, others `.15s`, others `.2s` — standardize via tokens
- **Layout-driving properties**: Some hover effects may animate width/height implicitly; verify
- **Continuous animations**: `float`, `shimmer`, `pulse-dot` — should all have reduce-motion alternatives
- **No standardized token system**: Durations and easings are scattered; create cohesive system

### 9.3 Key Recommendations

1. **Fix reduce-motion first** — it's the most critical accessibility issue
2. **Standardize motion tokens** in `app/globals.css` — durations and easings
3. **Replace all `transition: all`** with explicit property lists
4. **Make all continuous/looping animations reduce-motion aware**
5. **Use transform + opacity** as the primary animation palette
6. **Document the motion system** for future developers

### 9.4 Files Modified (in this read-only audit — would be changes in implementation)

- `app/globals.css` — critical: refine reduce-motion, add tokens
- `components/ui/animated-dock.jsx` — add reduce-motion media query
- `components/ui/button.jsx` — verify explicit transitions
- `components/ui/dialog.jsx` — verify reduce-motion compatibility
- `components/ui/empty.jsx` — add reduce-motion fallback for SVG
- `app/system.css` — add reduce-motion rules for system components
- All other component files — verify and update as needed

---

**End of Motion Audit**  
**Next steps**: Implementation according to the priority checklist above, following the motion tokens and patterns defined in this report.