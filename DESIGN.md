---
name: Container Sleep
description: Visual system for Container Sleep, built on the @monos/ui kit with the gruvbox theme in light and dark modes.
colors:
  canvas: "#282828"
  surface: "#3c3836"
  ink: "#ebdbb2"
  ink-soft: "#b1a491"
  line: "#504945"
  accent: "#83a598"
  danger: "#fb4934"
typography:
  body:
    fontFamily: "\"Medeo Mono\", ui-monospace, SFMono-Regular, monospace"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  title:
    fontFamily: "\"Medeo Mono\", ui-monospace, SFMono-Regular, monospace"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
rounded:
  md: "8px"
spacing:
  sm: "8px"
  md: "16px"
---

# Design system: Container Sleep

## Overview

**Creative North Star: "A nightstand for containers"**

Container Sleep is a control-plane workbench built entirely from the owner's `@monos/ui` kit, in the gruvbox theme, dark by default with a persisted light mode, exactly like its sibling projects. The metaphor is domestic and literal: containers are lamps with timers. Running ones burn their idle budget visibly, sleeping ones sit dimmed with their savings counted, and a request is a hand on the switch. Chrome stays quiet monospace; the only saturated signals are status badges and the idle burn-down bars, because they are the state being managed.

Key characteristics:

- Built from kit components: Button, Badge, SelectField, TextField and Toaster.
- Bordered `bg-surface` panels on the `bg-canvas` ground; fleet rows sit in canvas wells like labeled evidence bags.
- Status is always a word (Running, Starting, Sleeping, Suspended) plus a tone, never color alone.
- Flat chrome: no shadows. Depth is panel contrast plus the warning-orange idle bar filling as sleep approaches.

## Colors

The kit's gruvbox tokens carry the values (frontmatter shows the dark set; light mode swaps to the warm paper ramp).

### Semantic tokens

- **Canvas** (`#282828` dark): the page ground and the fleet-row wells.
- **Surface** (`#3c3836` dark): panels.
- **Ink scale** (`#ebdbb2`, `#b1a491` dark): text, soft text, faint meta text (durations, request counts, timestamps).
- **Line** (`#504945` dark): every 1px border.
- **Warning** (`#fe8019` dark): the idle burn-down fill. It fills toward sleep, which is the one deliberate alarm-colored element, because approaching sleep is the event the operator watches.
- **Status tones** (kit tokens): success for Running, warning for Starting, accent for Sleeping/Suspended. Badges always carry the word.

### Named rules

**The kit rule.** If a control exists in `@monos/ui`, Container Sleep uses it instead of hand-rolling a lookalike. Custom markup stays for fleet rows, burn-down bars and the clock panel, which are product-shaped reads.

**The ground rule.** Fleet rows and log lines sit on `bg-canvas` wells inside their panels; a sleeping row dims instead of disappearing, because the tape of what is asleep is the point.

## Typography

**Display Font:** Medeo Mono (the kit's monospace), bold for the wordmark and container names
**Body Font:** Medeo Mono, ui-monospace fallback stack from the kit preset

Hierarchy, real values:

- **Wordmark:** 16-18px semibold — `container-sleep` plus a faint descriptor.
- **Panel heading:** 12px semibold uppercase, tracked — Register container, Fleet, Activity, Simulated clock.
- **Container name:** 12px bold in its row; environment, mode and request counts in 11px faint tabular under it.
- **Meta figures:** tabular numbers everywhere (durations, counts, savings), because these columns are compared by scanning.

## Layout

Two columns on wide screens: a 380px working column (register form, simulated clock) and the flexible fleet column (fleet list, activity log, policies). Below the large breakpoint everything stacks: register, fleet, clock, log, policies order follows the grid. Each fleet row is a compact card: identity and actions on the first line, idle bar and remaining-time text on the second. The log scrolls internally at 224px max height so long nights of transitions do not push the fleet off screen.

## Elevation & Depth

Flat, per the kit. No shadows anywhere. Separation is border plus surface contrast; a sleeping row dims to 55% opacity rather than flattening further, keeping its savings line readable. The burn-down bar is the only filled track besides kit controls.

## Shapes

One radius strategy, the kit's: `rounded-ui` (8px) on panels, buttons and fields. Fleet rows share the panel radius. Bars are full-radius tracks. No other shapes are introduced; the sleep/wake icons come from the kit's icon set.

## Components

### Buttons

Kit `Button`, `size="sm"`: primary for Add container and per-row Request (the wake verb), secondary for Sleep now/Wake toggle and clock shifts, danger icon-only for remove. Clock actions form an equal-halves row (+1 hour, +1 day) with reset full width under, the composition the sibling projects converged on.

### Fleet rows

Each container is a bordered row: name and environment/mode/requests on the left, status badge and actions on the right, idle burn-down bar with remaining-time words underneath. Sleeping rows swap the bar for banked savings text. Production rows replace the bar with the never-sleeps statement, so the exemption is visible at the row that carries it.

### Panels

Registration is boxed kit fields (TextField, three SelectFields) over a full-width primary button. The policies panel is a plain bulleted list in soft ink: the three rules that keep scale-to-zero safe, stated where the fleet they govern is visible.

## Do's and Don'ts

### Do:

- **Do** reach for a kit component first; hand-rolled controls need a reason the kit cannot cover.
- **Do** keep remaining idle time in words next to every bar; bars are decoration on top of numbers.
- **Do** keep sleeping rows visible and dimmed; an invisible sleeper is a forgotten cost center.

### Don't:

- **Don't** color-code status without the word; badges always carry Running, Starting, Sleeping or Suspended.
- **Don't** add shadows, gradients or sleep-animation flourishes; a container falling asleep is a log line, not a ceremony.
- **Don't** hide the production exemption in a tooltip; it is printed on the row and in the policies panel.
- **Don't** let the fleet list grow the page unbounded; it scrolls the log, not the eye, away from the fleet.
