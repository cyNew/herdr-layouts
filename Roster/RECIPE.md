# Roster

A calm two-card workspace in One Dark / One Light that follows the system. On the left, a rounded sidebar card holds one tree, machine › space › agent, so you see every computer, every space and every agent's state at a glance; on the right, the terminal sheet is a matching rounded card. The tab bar, the sidebar rows and the Files / Changes buttons share one selected look: a small raised card. ⌘J jumps to the next agent that needs you.

![Roster](preview.png)

## What you see

Left to right, top to bottom. The desk behind everything is the theme's `chrome`.

- **Themes:** `one-dark` (terminal `#282c34`, chrome `#21252b`, border `#353b45`, text `#abb2bf`, accent `#61afef`, working `#56b6c2`, blocked `#e5c07b`, done `#98c379`, cursor `#abb2bf`) and `one-light` (terminal `#fafafa`, chrome `#eaeaeb`, border `#d3d3d6`, text `#383a42`, accent `#4078f2`, working `#0184bc`, blocked `#c18401`, done `#50a14f`, cursor `#5c5f6b`). Both have 16 One-family ANSI colors. The layout sets no fonts: the person's Herdr settings decide them.
- **Sidebar column, 288px** (drag 44–320):
  - **Top strip, 45px:** room for the window buttons and the sidebar toggle, on the desk.
  - **Sidebar card:** 8px from the window's left edge, 8px from the sheet; `background` fill, radius 8, 1px `border`. Inside, 8px padding on every side:
    - **Summary chips** (20px tall, radius 4, text 10.5 semibold): "N Needs you", "N Running", "N Done" in the status color on a 14% tint; "N agents · all idle" or "No agents reporting yet" when there is nothing to show.
    - **Machine headings** (28px): laptop icon (this computer) or server icon (others), the name in plain capitals 10.5 semibold (no spacers between letters: their width depends on the UI font), a connection dot (done color = ready, blocked color = connecting, hollow = offline, with "Offline" / "Connecting…"), a + (new space on that machine) and a fold chevron.
    - **Space rows** (30px, radius 6): a 7px status dot (hollow when idle), the name at 13px, then branch · tab counts ("N" + bot icon when every tab runs an agent, else "M" + terminal icon and "K" + bot icon), × on the shown or hovered space, and a fold chevron.
    - **Agent rows** (38px min): the program's 16px icon, the terminal title at 12.5px and "program · run time" at 10.5px dim; a spinner when working, a solid "Needs you" label when blocked, a tinted "Done" label when done, nothing when idle (icon at 60%).
    - **Helper rows** (26px): terminals an agent started with `hc run`, nested under it: icon, name, address, spinner or dot.
    - **Command rows:** plain shell tabs get a row only while a command runs in them (the selected one keeps "<command> · Finished · <folder>" until another tab is chosen).
    - **Guide lines:** 1px, `foreground` at 14% alpha. Each level hangs from ~3px under its parent's dot or icon, a 10px tick meets each child at its first row's centre and stops 3px before its icon, and the last child gets a rounded elbow (radius 5).
  - **Bottom strip, 25px**, on the desk, level with the status bar: ghost buttons "+ New space", "+ Machine" (22px, radius 6, muted text 11.5) and a gear.
- **Work column:**
  - **Tab bar, 46px:** tabs 29px tall, radius 6, 12.5px. The active tab is a small card: `background` fill, 1px `border`, the softest shadow, medium weight, text brightened (in dark mode the foreground mixed 60% toward white). Inactive tabs are muted text with no fill. Files and Changes sit on the right with the same two looks.
  - **Sheet:** a card with radius 8 corners (outside `chrome`), `background` fill, 8px margin on the right. Pane headers are 30px; unfocused split panes are veiled 25%; the focused pane has a 1px accent line when there are several.
  - **Panel** (hidden until Files or Changes is chosen, 400px): "Attention inbox & diff" on top (180px: files changed in the focused folder with +/− counts, and cards for blocked or finished agents; "Nothing needs you" when empty), then Herdr's own Files or Changes view.
  - **Status bar, 26px:** herdr-core version with a dot, agent count, running count; the branch on the right.

## How it behaves

- **Statuses:** working = cyan spinner; blocked = solid yellow "Needs you" label; done (finished, not seen) = tinted green "Done" label; idle = no label, dimmed icon. Space dots take their most urgent agent's color.
- **Selection:** only the deepest row shown is selected: the focused agent, helper or command tab. When the focused tab is a plain shell (or its space is folded), the space row is selected instead. Selected rows are a raised card (`raised` fill, 1px `border`, softest shadow) with brightened medium text; every other row has muted text and a faint hover tint. A selected row's tick stops at its border, and its children's guide line starts at its bottom border, so no line enters a card.
- **Clicks:** a space row shows that space (and unfolds it); clicking the shown space folds or unfolds it. × closes a space (Herdr asks first). An agent row focuses it; a helper row focuses its pane, or peeks it when it has none; a command row focuses its pane. Machine + opens a new space there; a machine heading folds (remembered). Summary chips for Needs you / Done jump like ⌘J. Bottom strip: new space, add a machine, settings.
- **Keys:** ⌘J focuses the next agent that needs you: blocked first, then done, oldest first, cycling; a toast says "Nothing needs you" otherwise. ⌘] follows the tree's order.
- **Narrow sidebar (< 160px):** the tree becomes a rail of status dots, one per agent; the bottom strip shows only +.
- **Appearance:** switching the system between light and dark switches the whole layout.

## Built from

- **Layout** `layouts/roster.json`: root row on `chrome` → `sidebar` column [`sidebar-top` block (`md-side`, part `top`, 45) / `sidebar-body` row [8px gap | `sidebar-card` column (`background`, radius 8, 1px `border`) → `roster` block | 7px gap] / `sidebar-foot` block (`roster`, part `foot`, 25)] | `work` column [`tabs` block (`roster-tabs`, 46) / `work-body` row [`sheet` row (corners 8, outside `chrome`) → `main` tab block (pane header `md-pane`, 30) + hidden `panel` column (`inbox` block `md-inbox` 180 / `panel-body` stack of shipped `files` and `changes`) | 8px margin] / `statusbar` block (`md-status`, 26)]. Theme `{"light": "one-light", "dark": "one-dark"}`, preview `layouts/roster.svg`.
- **Mods:** `roster` (the tree, summary chips, rail, and the bottom strip via `props.part = "foot"`), `roster-tabs` (tab bar, Files / Changes buttons), `md-side` (only its `top` part here), `md-pane` (pane header), `md-status` (status bar), `md-inbox` (inbox above the panel), `jump` (⌘J). Shipped mods used: `files`, `changes`, `menu`, `machine-add`, `workspace-chrome` (spinner), `pane` (icons).
- **herdr functions:** `machines()`, `spaces()`, `agents()`, `terminals()` (`parent` for helpers), `panes()`, `focused()`, `theme()`, `settings()` (`dark`), `layout()`, `props()`, `setAgentOrder()`, `notify()`, `openOverlay()` / `closeOverlay()`.
- **Commands:** `space.new`, `space.select`, `space.close`, `agent.focus`, `pane.focus`, `terminal.peek`, `tab.select`, `tab.close`, `tab.rename`, `tab.move`, `layout.select`, `layout.show` / `layout.hide`, `layout.resize`, `mod.open` (`machine-add`, `jump`), `app.settings`.
- **Programs it runs:** `git` in the shown folders (`md-inbox`: `git diff --numstat HEAD` every 8 s while shown; `md-side`: branch and ahead/behind, and it watches the repository folder), `hc machine ls --json`, `hc label <terminal> herdr.pinned=…`. Nothing reaches the network.
- **Art:** `mods/roster/icons/*.svg`, Nerd Font glyphs exported to SVG (codicons terminal, plus, close, chevrons, gear, server; Material Design Icons robot-outline, laptop and source-branch U+F062C), all on one viewBox so they centre by outline. `icons/glyph2svg.py` makes more from a Nerd Font with fontTools.
- **Keys** (`keys.json`): `"global": { "cmd-j": "mod.open:jump" }`.

## Watch out

- The `sidebar` column puts a 1px divider between each of its children. That is why the top strip is 45 and the bottom strip 25: with the dividers they match the tab bar (46) and status bar (26), so the card's edges line up with the sheet's. Change them together.
- The sidebar card uses `radius` + `border`, not `corners`: with corners and an inner fill the outline broke at the curves. The `roster` block has no background of its own; a square fill would poke out of the curve.
- Never write white overlays (`#ffffffXX`) or fixed accent colors in the mods: light mode breaks. Use `foreground` or `accent` plus alpha.
- Don't set `font`, `ui_font`, `font_size` or `terminal_line_height` on the root: a layout's look beats the person's settings.
- A theme picked from Herdr's theme menu is saved per layout and overrides the file's pair; `app.theme {name}` puts a half back.
- Plain shell tabs only get a row while their program isn't the shell, and Herdr reports that a few seconds late.
- gpui has no letter spacing. Hair spaces between capitals were tried for section titles and looked far too wide with CJK UI fonts, so titles are plain capitals.
- The status bar and bottom strip assume 26px; a full-screen program's footer may look tight next to them.

## Done when

- `herdr-app check` passes for `roster`, `roster-tabs`, `md-side`, `md-pane`, `md-status`, `md-inbox` and `jump`, and `layout.switch {"name": "roster"}` shows the layout with no errors in `herdr-app status`.
- Switching the system (or settings `"appearance"`) between light and dark swaps One Light and One Dark everywhere, with every line and hover still visible in light mode.
- `herdr-app shot` shows the sidebar card's top and bottom edges on the same pixel rows as the sheet's, and its bottom strip on the status bar's row.
- With an agent focused, only its row is a card; focusing a plain shell tab moves the card to its space row; no guide line enters a card.
- ⌘J focuses a blocked agent before a done one, and shows "Nothing needs you" when there is none.
