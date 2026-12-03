# StrideApp Design System

> **Direction: "Mulberry Scholar" — plud's gentle grammar, with its own identity.**
> Warm ivory surfaces, deep mulberry ink, honey and sage accents, rounded Fredoka headings,
> and quiet Onest body text. Built for long study sessions, not dopamine loops.
>
> **Deliberately not teal.** plud.app owns `#2D746E`, and teal is the default color of edtech.
> A mulberry primary gives StrideApp a warmer, more scholarly signature while keeping the
> softness, roundness, and calm rhythm that make plud feel friendly.

---

## 1. Design research: plud.app

We inspected the live plud.app landing page (computed styles and copy) to ground the direction
instead of guessing:

| Token | plud.app value |
| --- | --- |
| Display / heading font | **Fredoka** (500) |
| Body / UI font | **Onest** (400–500) |
| Primary | **`#2D746E`** deep teal |
| Ink | `#10201E` / `#3B3B3B` |
| Muted text | `#626D70` |
| Soft surface | `#E7E9E4` sage |
| Tints | `#E3F0EE` mint, `#FFE6EC` pink, `#D7F28C` lime, `#FFF1CB` butter, `#E8EBFF` lavender |
| Shape | Fully rounded pill buttons, large rounded cards, airy spacing |

plud.app feels friendly because it pairs a **rounded geometric display face** with a **neutral,
high-legibility body face**, uses **one saturated brand color**, and lets **pastel tints** do the
emotional work. We keep that grammar but shift the mood from "exam sprint" to "daily stride".

### Three directions considered

1. **Mulberry Scholar (chosen)** — warm ivory `#FAF7F2`, deep mulberry `#6A4C6E`, honey
   `#F2C14E`, sage, and terracotta tints. Reads as a trusted notebook, not a SaaS dashboard.
   Warm enough for late-night study, distinct from plud's teal, and still gentle.
2. **Soft Focus** — lavender/periwinkle `#6C63FF` on cool white. Playful, but feels more
   "productivity app" and less "study companion"; lavender tints lose contrast quickly.
3. **Forest Notebook** — dark pine and cream, editorial serif. Beautiful, but heavier and less
   approachable for daily streaks; dark UI raises the cost of long reading sessions.

**Why Mulberry Scholar wins:** it keeps plud's rounded, low-pressure rhythm while establishing
a separate identity. The palette has clear semantics (mulberry = action, honey = progress,
terracotta = weak area, sage = success), passes AA contrast, and feels like *your* notes rather
than a clone of another study app.

---

## 2. Color

All values are exposed as CSS variables in `apps/web/src/app/globals.css` and mapped in
`tailwind.config.ts`. Never hard-code hex values in components.

| Role | Hex | Usage |
| --- | --- | --- |
| `background` | `#FAF7F2` | App canvas, warm ivory |
| `foreground` | `#241C26` | Primary ink |
| `card` | `#FFFFFF` | Cards, sheets |
| `primary` | `#6A4C6E` | Primary actions, active nav, focus ring |
| `primary-soft` | `#F4EAF3` | Selected states, grounded badges |
| `secondary` | `#EDE7DE` | Secondary buttons, neutral chips |
| `accent` | `#F2C14E` | Progress fills, streak highlights |
| `accent-soft` | `#FDF3D6` | XP / streak surfaces |
| `coral` | `#E07A5F` | Weak-area accents (decorative only) |
| `coral-soft` | `#FBE7DF` | Weak-topic cards |
| `butter` | `#FCEFC7` | Warnings, streak freeze |
| `lavender` | `#E9E4F7` | "Ask" surfaces |
| `muted` | `#F2EDE6` | Subtle fills |
| `muted-foreground` | `#6E6670` | Secondary text |
| `border` | `#E6DFD7` | Hairlines |
| `success` | `#3F6B3A` | Correct answers |
| `destructive` | `#A33A4E` | Errors, destructive actions |

**Contrast rules**

- Body text is `foreground` or `muted-foreground`; never light gray below `#6E6670` on paper.
- White text only on `primary` and `destructive` (both pass AA at 16px+).
- Terracotta (`coral`) is a *surface* color; use `destructive` for text on `coral-soft`.
- Honey is never used for small text on white; it is a fill and a highlight.

**Tint rotation:** tint cards in order mint → butter → lavender → coral-soft so adjacent cards
never repeat. Keep tints under ~15% of the viewport.

---

## 3. Typography

| Role | Family | Weight | Size / line-height |
| --- | --- | --- | --- |
| Display / H1 | Fredoka | 500–600 | 40–56 / 1.05 |
| H2 | Fredoka | 500 | 28–34 / 1.15 |
| H3 / card title | Fredoka | 500 | 20–24 / 1.25 |
| Body | Onest | 400 | 15–17 / 1.6 |
| UI label / button | Fredoka | 400–500 | 14–16 / 1 |
| Caption / meta | Onest | 400–500 | 12–13 / 1.4 |
| Numeric stat | Fredoka | 500 | 28–40, tabular |

Both fonts are loaded through `next/font/google` with `display: swap`. Fredoka is used for
headings, buttons, nav, and numbers; Onest for paragraphs, inputs, and dense metadata.
Letter-spacing: `-0.02em` on display, `0` on body.

---

## 4. Shape, spacing, elevation

- **Radius:** cards `24px` (`rounded-3xl`), inner panels `16px`, inputs `14px`, buttons and
  chips fully rounded (`rounded-full`).
- **Spacing:** 4px base; section gap 24–32px; page padding 16px mobile / 32–40px desktop.
- **Max width:** app content `1200px`; reading column `720px`; ask conversation `760px`.
- **Elevation:** soft, never harsh.
  `0 1px 2px rgba(20,32,30,.04), 0 12px 32px -16px rgba(20,32,30,.16)`.
  Hover lifts cards by 1–2px only.
- **Borders:** 1px `border` on every card; shadows are secondary.

---

## 5. Component grammar

- **Buttons:** pill, Fredoka, 44px min height. Primary = teal fill; secondary = sage fill;
  ghost = transparent with sage hover. Icon buttons are 40px circles.
- **Cards:** white, 1px border, 24px radius, 20–24px padding. Tint variants for emphasis.
- **Badges:** pill, 12px Onest 500, tinted background, icon optional. Status colors:
  ready = mint/teal, indexing = butter, error = coral-soft/destructive.
- **Progress:** 8–10px track, `muted` track, `primary` or `accent` fill, rounded.
  Mastery uses a 3-stop scale: `<45%` terracotta, `45–75%` butter, `>75%` mulberry/sage.
- **Inputs:** white, 1px border, 14px radius, 44px min height; focus ring 2px teal at 25%.
- **Navigation:** desktop left rail (248px) with soft active pill; mobile bottom bar with 5 items
  and a raised center "Ask" action.
- **Empty states:** one friendly illustration/mark, one sentence, one action. Never a dead end.

---

## 6. Motion

- Duration `160–240ms`, ease `cubic-bezier(.2,.8,.2,1)`.
- Page content fades up 4px on mount; lists stagger by 30ms (CSS only, max 6 items).
- Progress bars animate width once on mount.
- Streak flame pulses subtly only on the active day; no infinite bouncing.
- Respect `prefers-reduced-motion`: disable transforms and pulses, keep opacity.

---

## 7. Voice & microcopy

Warm, specific, never scolding.

- ✅ "Pick up where you left off." ❌ "You failed 3 topics."
- ✅ "Your notes don't cover that yet." ❌ "No results."
- ✅ "2 days to a 7-day streak." ❌ "Don't lose your streak!"
- Notifications are gentle accountability: one per day, actionable, easy to dismiss.

---

## 8. Accessibility

- All interactive elements keyboard reachable; visible `focus-visible` ring.
- Minimum 44×44px touch targets.
- Do not encode meaning in color alone: pair mastery colors with labels and numbers.
- `aria-live` for answer results, quiz feedback, and toasts.
- Dialogs use Radix focus trapping and restore focus.
- Test at 320px width; the shell collapses to a single column.
