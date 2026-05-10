# PAPUP — Application Design

## Design Philosophy

PAPUP's design is built around three guiding principles:

1. **Calm & Reflective** — the UI should feel like a safe, cosy space that encourages introspection, not urgency.
2. **Intelligent but Approachable** — AI power is always present but never intimidating; Ria is a companion, not a tool.
3. **Gamified Progress** — credits, streaks, and match-progress motivate consistent journaling without feeling transactional.

---

## Visual Language

### Colour Palette

| Role | Colours Used |
|---|---|
| Primary gradient | `blue-600` → `purple-600` (`#2563EB` → `#9333EA`) |
| Secondary gradient | `emerald-600` → `teal-600` (Papup action button) |
| Accent / warning | `yellow-500` → `yellow-700` (hover state on Papup) |
| Surface (cards) | `white/70–90` with `backdrop-blur` — frosted glass effect |
| Sidebar background | `slate-900` → `slate-800` dark gradient |
| Text primary | `slate-700` / `white` |
| Text secondary | `slate-400` / `slate-500` |
| Success / online | `green-500` |
| Danger / destructive | `red-500` (used sparingly) |

The blue-to-purple gradient is the signature brand colour and appears on the logo, primary buttons, AI elements, and stat numbers.

### Typography

| Element | Style |
|---|---|
| App name (PAPUP) | Bold, `bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text` — gradient text |
| Page headings | `text-3xl font-bold`, gradient or `text-slate-800` |
| Body text | `text-sm` / `text-base`, `text-slate-600` |
| Labels / metadata | `text-xs`, `text-slate-400–500` |
| Stat numbers | `text-lg font-bold`, coloured by category (blue, purple, emerald) |

### Iconography
Inline SVG icons throughout — sourced from **Lucide React** and hand-crafted SVG paths. Icons are small (`w-3 h-3` to `w-5 h-5`) and monochromatic, matching the surrounding text colour.

---

## Layout & Composition

### Global Shell
The application uses a **sidebar + main content** layout:

```
┌─────────────────────────────────────────────────────┐
│ Sidebar (fixed, 256px, dark)   │  Main content area │
│  Logo · Nav links · Quick act. │  Page-specific     │
│  User profile · Logout         │  content           │
└────────────────────────────────┴────────────────────┘
```

- The sidebar is fixed (`position: fixed`) and always visible on desktop.
- The main area scrolls independently.
- On mobile, sidebar behaviour is managed via Tailwind responsive utilities.

### Padding
The root `<div>` in `App.tsx` applies `px-4 md:px-8`, giving consistent horizontal breathing room across all pages.

### Card Style
Cards and panels share a consistent frosted-glass aesthetic:
```
bg-white/80–90  backdrop-blur-lg  rounded-2xl–3xl
shadow-xl–2xl   border border-white/20–30
```

---

## Key Screen Designs

### 1. Dashboard

**Layout**: Vertically stacked — AI Avatar card at top, conversation feed in the middle, pinned chat input at the bottom.

**AI Avatar card**:
- Circular avatar with animated pulse ring (blue-to-purple gradient).
- `papbunny.svg` image centred inside.
- "Ria Online" indicator (green dot + label).
- Three stats at a glance: Entries, Days (streak), Mood %.
- Two CTA buttons: "Start Writing" (ghost) and "View History" (primary gradient).
- `MatchProgressBar` underneath the headline — shows progress toward the next match unlock.

**Conversation feed**:
- User messages: right-aligned, `bg-blue-100` bubbles.
- Ria messages: left-aligned, `bg-purple-100` bubbles.
- Loading indicator centred when awaiting AI response.

**Chat input bar** (pinned bottom):
- `VoiceDock` microphone strip above the text area.
- Expandable `<textarea>` (min 48px, max 160px height).
- **Send** button (blue-purple gradient).
- **Papup** button (emerald-teal gradient, heart icon + "Papup" label).
- Quick suggestion pill buttons below the input.

---

### 2. Sidebar Navigation

- **Dark gradient** background (`slate-900` → `slate-800`).
- Logo block with gradient "PAPUP" text and a rounded icon.
- Navigation items as full-width buttons with icon + label.  
  Each icon box changes colour on hover (blue, emerald, purple, indigo, emerald, yellow per section).
- Quick Actions divider with a "New Entry" gradient button.
- Footer: user avatar + name + email + Logout button (subtle blue ghost style).
- Custom scrollbar: thin, translucent (rgba white) thumb — consistent across Firefox and WebKit.

---

### 3. Mood Modal

A dialog that appears after clicking **Papup**:
- Displays the AI-generated summary of the conversation.
- Presents a grid of mood emoji/options.
- User selects one and confirms — entry is saved.

---

### 4. Credits Overlay

An animated overlay that appears after a journal is saved:
- Displays credits earned and the AI quality score (0–1 scale).
- Auto-dismisses or can be closed manually.
- Encourages continued journaling.

---

### 5. Paps Page

- Grid / list of match cards.
- Each card: avatar, name, match percentage badge (colour-coded), mutual interests tags, bio snippet, Chat button.
- `MatchProgressBar` component reused to show individual match scores visually.

---

### 6. PapWallet Page

- Balance display (large prominent number).
- Transaction history list: earn (green) vs. spend (red) colour coding, source label, date, balance after.

---

### 7. Public Forum Page

- Feed of public journal excerpts.
- Community poll cards with vote buttons and live result bars.

---

## Component Design Patterns

### ProtectedRoute
Wraps all authenticated pages. Checks for `papup_token` in `localStorage`; redirects to `/login` if absent. Keeps auth logic out of individual pages.

### DashboardLayout
Shell component rendering `Sidebar` + `main` content slot. All authenticated pages are wrapped in this layout.

### MatchProgressBar
A progress bar that reads the current user's `matchProgress` virtual field and renders a colour-coded bar with a percentage label. Reused across Dashboard and Paps page.

### VoiceDock
Handles browser `SpeechRecognition` API:
- Displays a microphone button.
- On activation, streams recognised speech text.
- Submits finalised transcript to the parent (`onSend` callback).
- Speaks AI replies using `SpeechSynthesis`.

### MoodModal
A controlled modal (`open` / `onClose` / `onSelect` props) that presents mood options after conversation summarisation.

### CreditsOverlay
A temporary overlay with animation, showing earned credits and quality score after saving a journal.

### NotificationBar
Top-of-screen bar for system notifications and alerts.

---

## Responsive Design

- Tailwind CSS utility classes drive responsiveness.
- Key breakpoints: `sm` (640px), `md` (768px), `lg` (1024px).
- The sidebar occupies a fixed 256px column; the main content takes the remaining width.
- Typography and spacing scale down on smaller viewports via responsive prefixes (`md:px-8`).

---

## Animation & Motion

- `animate-pulse` on the Ria avatar ring and online status dot — conveys "alive" AI.
- `hover:scale-105` / `transform hover:scale-105` on cards and primary buttons — subtle lift feedback.
- `transition-all duration-200–300` on interactive elements — smooth, not jarring.
- `backdrop-blur-lg` on cards — depth through layered blur.

---

## Accessibility Considerations

- `aria-label` on the chat textarea for screen readers.
- Focus management via `scrollIntoView` when starting a journal session.
- Semantic `<nav>` element wrapping sidebar navigation buttons.
- Color contrast: white text on dark sidebar, dark text on light cards — meets WCAG AA contrast in most areas.

---

## Brand Identity

| Element | Value |
|---|---|
| App Name | PAPUP |
| AI Companion | Ria |
| Mascot | Papbunny (`papbunny.svg`) |
| Interest Atoms | Papcorns 🌽 |
| Social Connections | Paps |
| In-app Currency | PapCredits / PapWallet |
| Version Format | NV 0.0.0.XX |

The name "PAPUP" and the "Papbunny" mascot create a friendly, playful identity that contrasts with the sophisticated AI technology underneath, making the platform feel welcoming to users who may be new to reflective journaling.
