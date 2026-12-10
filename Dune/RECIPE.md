# Dune

A soft, Rex-inspired Herdr layout: warm sand chrome in light mode and charcoal Atom One Dark in dark mode, following the system. Everything is the same rounded 8px shape: free-standing tabs, a sidebar of lettered spaces above a list of agents, and a rounded terminal sheet. Selected things look like small raised cards.

![Dune](preview.png)

## What you see

Left to right, top to bottom. The desk behind everything is the theme's `chrome`.

- **Themes:** light `serendipity-morning-warm` (terminal `#fffaf3`, text `#575279`, warm chrome `#f6ede6`) and dark `atom-one-dark` (terminal `#21252b`, text `#abb2bf`). The layout sets no fonts: the person's Herdr settings decide them.
- **Sidebar column, 232px** (44–480):
  - **Top, 46px:** a search box ("Search or run", translucent `background`, no border, ⇧⌘P hint) and the sidebar toggle, centred on the tab row.
  - **Spaces** (weight 1, min 120): a "SPACES" heading in plain capitals (10.5 semibold dim) with +; one row per space with a 20px radius-6 letter mark (or a dot or color, per the layout's Space marks option) and the name; the branch and ahead/behind show only where unusual.
  - **Agents** (weight 3, min 90): an "AGENTS n" heading with a sort button (clock: by urgency and time; layers: grouped by status, "Working", "Needs you", "Done", "Idle"; pinned agents stay on top); each row an app tile, the space name and the terminal title, its age and a status mark.
  - **Footer, 32px:** the machine switcher ("This computer") and settings. No border.
  - The divider between Spaces and Agents is transparent (accent on hover), still draggable.
- **Work column:**
  - **Tab bar, 46px:** on the left a Rex-style title: the space name over its machine ("This Mac" locally) with a monitor or server icon; click it for the palette. Then free-standing tabs (no rail) 30px tall, radius 8: inactive ones are translucent `background`; the active one is the selected card. Files and Changes are icon-only 30px squares on the right (names as tooltips).
  - **Sheet:** rounded 11px corners cut against `chrome`, `background` fill, 8px margins on the right and bottom. Pane headers are 32px, 12px text: the name is medium only when focused, the path dimmer, buttons on hover. Terminal padding [14, 12]. Unfocused split panes are veiled 30%.
  - **Panel** (hidden until Files or Changes): Herdr's Files and Changes, 368px.

## How it behaves

- **Selected look, everywhere:** `background` fill + 1px `border` + the softest shadow, for the active tab, the shown space, the focused agent and an open Files / Changes. Unselected rows carry a transparent 1px border so icons line up.
- **App tiles:** a 20px radius-6 square in the program's color (alpha 2e, 1f on hover) with its 12px icon: claude orange `#d97757`, codex green `#10a37f`, gemini blue `#4285f4`, cursor grey, amp red, opencode indigo, pi violet, vim / nvim green; shells get a terminal glyph; other programs hash to an ANSI color.
- **Statuses:** working, needs you (blocked), done (finished, not seen) and idle group the agents list and color their marks; the tab shows a spinner while working and a dot when blocked or done.
- **Clicks:** a space row shows it; an agent row focuses it; a sub-agent row opens an 80% peek dialog with a 34px Dune bar over the terminal (rounded, so no corner pokes out). Right-click a space for Color, Rename and Close; right-click a tab for its menu; double-click a tab to rename it. "Pin to the top" / "Unpin" keeps an agent first.
- **Options** (Settings › Look): Pane gaps (off, 4, 8, 12: gaps make each pane a rounded card), Sidebar button (fold to rail or hide), Space marks (letter, dot, color), Helpers (show or folded).
- **Keys:** the layout needs none of its own; Herdr's defaults apply.

## Built from

- **Layout** `layouts/dune.json`, cloned from Herdr's `main`: root row on `chrome` → `sidebar` column [`sidebar-top` (`dune-side`, part `top`, 46) / `sidebar-lists` column [`spaces` (`dune-side`, part `spaces`) / `agents` (`dune-side`, part `agents`)] / `sidebar-footer` (`dune-side`, part `foot`, 32)] | `work` column [`tabs` (`dune-tabs`, 46) / `work-body` row [`sheet` row (corners 11, outside `chrome`) → `main` tab block (pane header `dune-pane`, 32) + hidden `panel` column (`panel-body` stack of shipped `files` and `changes`) | 8px margin] / `work-bottom` 8px]. Theme `{"light": "serendipity-morning-warm", "dark": "atom-one-dark"}`. Preview: Herdr's `mods/sheet-tabs/preview.svg`.
- **Mods** (clones of shipped ones): `dune-side` (from `sheet-side`: top, spaces, agents, foot by `props.part`), `dune-tabs` (from `sheet-tabs`: title, tabs, Files / Changes), `dune-pane` (from `sheet-pane`), `dune-peek` (from `peek`: the bar on a sub-agent peek). Shipped mods used: `files`, `changes`, `menu`, `new-menu`, `picker`, `machine-add`, `worktree`, `workspace-chrome`, `pane`.
- **herdr functions:** `spaces()`, `agents()`, `terminals()`, `panes()`, `machines()`, `focused()`, `theme()`, `layout()`, `layoutOptions()`, `props()`, `shared()` / `setShared()` (space colors, sidebar width), `watchFolder()`, `openOverlay()`.
- **Programs it runs:** `git` in each space's folder (top level, common dir, branch, ahead/behind) while watching the repository; `hc machine ls --json`; `hc label <terminal> herdr.pinned=…` for pins. Nothing reaches the network.
- **Helpers:** `veil(c, a)` appends alpha to a theme color; `caps()` upper-cases section titles (gpui has no letter spacing, and hair spaces between letters looked far too wide with CJK UI fonts); `TILE_COLORS` lives in both `dune-tabs` and `dune-side` and must stay in step.

## Watch out

- Herdr gradients take only hex colors; a theme name inside a gradient makes Herdr reject the layout. The desk is solid `chrome` for that reason.
- Rounded panes need an opaque solid color around them: over an image backdrop the main block's chrome shows as a square plate, and `window_blur` breaks the corners too.
- Herdr's own peek rounds its border but leaves its bar and terminal square, so sub-agent rows use the Dune peek instead; Ctrl/Cmd-clicking an address in text still opens the built-in one.
- A sidebar width dragged by hand is saved per layout and wins over the file's 232; `layout.resize {"id": "sidebar", "px": 232}` resets it.
- A theme picked from the theme menu is saved per layout and overrides the file's pair.

## Done when

- `herdr-app check` passes for `dune-side`, `dune-tabs`, `dune-pane` and `dune-peek`, and `layout.switch {"name": "dune"}` shows "Dune" with no errors in `herdr-app status`.
- Light mode shows the warm chrome and dark mode the charcoal One Dark, following the system.
- The active tab, shown space and focused agent all share the raised-card look; inactive tabs stay translucent.
- Clicking a sub-agent row opens the rounded Dune peek with its 34px bar.
