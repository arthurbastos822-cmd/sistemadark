# Staghorn / sistema dark — Product truth

## What this product is

Staghorn is a dark-mode content operations system for an operator who manages an AI-assisted video and channel workflow. It brings ideation, agents, channels, video production, audio/voice, scheduling, publishing, and analytics into one workspace.

## Who it serves

The primary user is a creator/operator who needs to move content from an idea to a published result while monitoring the state of the work and the connected channels. The interface should support frequent operational use, fast scanning, and deliberate intervention when a process needs attention.

## Core job

Help the operator understand what is happening now, decide what needs attention next, and move work through the content pipeline without losing context between ideas, agents, media, channels, publication, and performance.

## Product areas in scope

- Command center / dashboard and pipeline overview
- Ideas and content planning
- AI agents and agent detail
- Channels and channel overview
- Video creation, editing, scheduling, and posting
- Text-to-speech and audio workflows
- Niches and analysis views
- Analytics and performance
- Authentication / entry surface

## Experience principles

- Preserve dark mode as the product foundation.
- Make operational state, ownership, progress, and next actions easy to scan.
- Make the content journey feel continuous across routes instead of like unrelated screens.
- Keep data, labels, workflows, and native browser affordances truthful; visual change must not change product behavior.
- Support keyboard, touch, reduced motion, and narrow screens as first-class use cases.

## Redesign brief

The user requested a radical visual identity change across the entire system, extending the existing Dashboard direction known as “Cinematic Field” to every route. The redesign should include a coherent visual system, purposeful motion, performance improvements, and responsive behavior while preserving the current product capabilities and existing worktree changes.

## Explicit constraints

- Do not change APIs, Prisma schema, database behavior, or route semantics as part of the visual redesign.
- Do not discard existing user worktree changes.
- Prefer the existing component and token foundations where they are sound; consolidate visually instead of layering unrelated patterns.
- Any optimization must preserve loading, error, empty, and interaction states.
