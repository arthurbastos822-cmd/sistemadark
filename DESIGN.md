---
name: Staghorn Cinematic Field
world: cinematic-field
mode: operate
---

# Staghorn visual system

The system is a dark content-operations instrument. Its visual world is a cinematic field: deep ink surfaces, a continuous cyan signal that connects stages of work, and warm amber/red states reserved for attention and failure.

## Foundations

- Ground: `--cf-void` and `--cf-ink`; surfaces are layered by elevation, not by a wall of equal cards.
- Signal: `--cf-cyan` / `--cf-cyan-bright` identify active progress, primary action, focus and connected stages.
- Attention: `--cf-amber` is for needs-attention states; `--cf-red` is for destructive or failed states.
- Type: compact operational labels and high-contrast headings; supporting copy stays muted but readable.
- Shape: small controls use tight radii; content surfaces use 16px; avoid excessive pill-shaped containers.
- Motion: fast state feedback, medium spatial continuity, slow page entrance only when it helps orientation; reduced motion preserves state without movement.

## Surface rules

Use hierarchy through spacing, border contrast, and grouping. A page may use cards for bounded work areas, but not every text block should be boxed. Focus rings must remain visible. Inputs need explicit hover/focus states. Empty, loading, error, and disabled states keep their meaning and contrast.

## Responsive rules

The shell collapses at the existing mobile breakpoint. Content must remain readable at 390px, controls must remain touchable, and data-heavy areas may scroll within their own region rather than causing page-level horizontal overflow.

## Implementation boundary

This document governs the shared UI foundation. It does not authorize changes to API behavior, Prisma, route semantics, or persisted data.
