# Lilypad

A Herdr layout drawn after the Kero terminal app: a warm desk, a sidebar where each space is a project heading over its tabs as session rows, and every pane a rounded card with its own header. Serendipity Morning in light mode, Serendipity Sunset in dark mode, following the system.

![Lilypad](preview.png)

## What you see

Left to right, top to bottom. The desk behind everything is the theme's `chrome`.

- **Themes:** `{"light": "serendipity-morning-warm", "dark": "serendipity-sunset"}`. Light: desk `#f6f2ec`, cards `#fffaf3`, text `#575279`, muted `#9692a5`, dim `#b4b0bc`, border `#e4e0d9`, selected row `#fffdf9`, needs-you amber `#b87e2f`. Dark: desk `#1c1e2b`, cards `#202231`, text `#dee0ef`, muted `#9698a6`, dim `#747684`, border `#363846`, selected row `#33333f`, amber `#e2b55e`. Both themes set `colors.foreground`, so panel text matches the terminal's. The layout sets no fonts: the person's Herdr settings decide them.
- **Sidebar column, 336px** (220–480), no card, straight on the desk:
  - **Top, 52px** (window drag): the macOS window buttons at `[18, 22]`; on the right the sidebar toggle and + (new tab), 28px buttons, 17px icons in `muted`.
  - **List** (scrolls): for each space a heading row, 25px: its name (13 semibold `muted`, "Home" for `~`), a machine badge for a remote space (amber text on amber 15%), the number of tabs (`dim`), and on the right "N need you" in amber when tabs are blocked. 20px between groups, 4px under the heading. After the spaces, each other machine with no space yet gets a 28px row: its badge, "No spaces yet" in `dim` and a `+`; clicking it starts a space in that machine's home. While the machine connects or can't be reached the row says so and does nothing.
  - **Session rows**, one per tab, 49px, radius 8, padding 12 / 10, gap 9: an icon (the agent's at 17px, else an 18px square terminal glyph, stroke 1.4, in `dim`); the name (13.5, semibold when the tab is blocked or done) with "2 ›" when the tab has several panes; on the right its age ("now", "3m", "4h"; "刚刚", "3分钟", "4小时" on a Chinese system) in `dim` and its state: a spinner (working), an amber target (needs you) or a check (idle; `foreground` when done and unseen). The second line, 12px: what the agent says (its terminal title, in `muted`), else the git branch with "N files +a −d" when there are changes, else the folder (`~`-shortened), in `dim`.
  - **Helpers**, the live terminals an agent started (`hc run`) that no pane shows, nest under the session row of the tab whose pane started them, as deep as they go: 30px rows hanging from a branch line (1.5px `border`, rounded elbows) that comes down from the session's icon, each with the helper's icon at 15px, its name (12.5 `muted`), what it says (its title, `dim`), its age and its state. A click peeks at it in a rounded dialog (80% of the window) filled with the terminal's color: a 40px bar (icon, name, folder, what it says, state, keep as a tab or go to its pane, close) and the terminal, both 6px inside the frame so the terminal's square corners stay clear of the round ones. The session row shows a fold chip (a small tree glyph and the count); folded, the chip shows a spinner while one works or turns amber when one needs you, and a helper that needs you still shows. Folds are kept per tab. A helper kept as a tab of its own (one pane, its agent shown in another tab) drags back onto its agent's session row: while dragging, its row fades, the agent's row takes an `accent` border and says "Drop to tuck it in", and the drop runs `terminal.park`, so the helper nests and peeks again. Its pane header has the same as a button ("Tuck back under <agent>"). The session's state mark, the heading's "N need you" and the footer counts take the most urgent of the tab and its helpers (a helper's "done" counts as idle).
  - **Footer, 40px:** open, search (palette) and settings on the left, 18px icons. With no other machine, open is the folder picker (a space here); with some, it opens a menu above the button: "Folder on this computer…" and, per machine, "New space in <machine>'s home" (greyed while that machine connects or can't be reached). on the right the counts of tabs that need you (amber target) and that are working (spinner). Clicking a count shows the first such tab.
- **Work column:**
  - **Top strip, 8px** of desk (window drag). With the sidebar hidden it grows to 52px and holds the toggle and + beside the window buttons, and an 8px left margin appears.
  - **Panes:** each pane is a card: `background` fill, 1px `border` (focus keeps the same line), corners 12 against `chrome`, 8px apart and 8px from the window's right and bottom edges. Unfocused panes are veiled 0.4. Terminal padding [16, 6].
  - **Pane header, 44px**, inside the card: alone, the session's name (14 semibold) and the folder (13.5 `dim`); beside other panes, a state icon (spinner, amber target, else the program's icon at 17px or the 18px terminal glyph), the program's name (`foreground` when focused, else `muted`), the folder and the branch. What an agent says shows as a pill (`hover` fill, 13 `muted`). The focused pane and the one under the pointer show split right, split down and close, plus zoom beside other panes; a zoomed pane shows one button to show all again. The right-panel toggle ends the header of a lone or focused pane while the panel is closed.
  - **Right panel** (hidden at first, 340px, 260–900), on the desk, no card: a 44px head with "Changes" and "Files" pills (the shown one is the selected look) and the toggle that closes it; under it Herdr's `changes` and `files` mods, bare.

## How it behaves

- **Selected look:** `selected` fill, 1px `border` (dark: `#4a4c59`) and the softest shadow, for the shown tab's row and the shown panel pill. Other rows keep a clear 1px border and get a light hover (white 50% in light, white 4% in dark).
- **Names:** a named tab shows its name. An unnamed one is called after what runs in it: an agent or a program by its name (Claude Code, Vim), a shell by its folder ("~" at home). Beside other panes, a pane header shows its program's name, shells included (zsh, sh).
- **Clicks:** a row shows its tab (and its space); double-click renames the tab; right-click opens Herdr's tab menu. A heading's right-click opens the space menu; double-click renames the space. "2 ›" folds a tab's panes open under its row (28px rows, indented 40, with each pane's state); a pane row focuses that pane. Open rows are kept in the mod's `localStorage`.
- **Language:** once at start the sidebar asks the system for the person's first language and stores `"zh"` or `"en"` in shared `lilypad.lang`: macOS `defaults read -g AppleLanguages`; Windows `powershell.exe (Get-UICulture).Name`, else the Linux way (Herdr may run commands in WSL); Linux `$LANGUAGE`, `$LC_ALL`, `$LC_MESSAGES` or `$LANG`. It waits up to 5 s for `window()` to name the platform (null early after a restart). No answer stores nothing and the words stay English. Every word the three mods show follows it: ages, "need you", "files", the panel pills, the machine rows and menu, and every button's tooltip. Space and program names, paths and branches show as they are.
- **Other machines:** a space on another machine gets a badge with the machine's name beside its heading (amber; grey with a "not reachable" tooltip while `machines()` says `unavailable`). Its git facts run there (`exec` with `on`), and its paths are shortened against that machine's home, asked once with `sh -c 'printf "%s" "$HOME"'` and kept in shared `lilypad.homes` for the pane header too (a remote pane's id starts with `machine/`). Until the home is known the full path shows.
- **Ages** re-render every 30 seconds while the window is visible. A row's age counts from the tab's last change, else its agent's, else when the sidebar first saw it.
- **Git:** for each folder the rows show, `git status --porcelain=v1 -b` and `git diff --numstat HEAD`, run where the space lives. Local repositories are watched (`watchFolder` on the top level, 400 ms settle); every folder is looked at again after 30 s at most.
- **Sidebar toggle** (top or strip): hides or shows `sidebar`, shows or hides `work-left`, and resizes `work-top` to 52 or 8.
- **Keys:** the layout needs none of its own; Herdr's defaults apply.

## Built from

- **Layout** `layouts/lilypad.json`, cloned from Herdr's `main`: root row on `chrome`, `titlebar: none` → `sidebar` column [`sidebar-top` (`lilypad-side`, part `top`, 52) / `sidebar-list` (`lilypad-side`, part `list`) / `sidebar-foot` (`lilypad-side`, part `foot`, 40)] | `work` column [`work-top` (`lilypad-side`, part `bar`, 8) / `work-body` row, gap 8 [`work-left` (0, hidden) | `main` tab block on `chrome` (pane gap 8, corners 12, header `lilypad-pane` 44 with `program_background`, `lone`, `focus_lone: false`, veil 0.4) | `panel` column (hidden, 340) [`panel-head` (`lilypad-panel`, 44) / `panel-body` stack of shipped `changes` and `files`, bare] | `work-right` (0)] / `work-bottom` 8]. Preview: `layouts/lilypad.svg`.
- **Mods:** `lilypad-side` (top, list, foot, bar, the open menu as a popup, and the peek dialog's bar, by `props.part`; `git.js` for the git facts; `places.js` for the language and each machine's home; `icons/` holds every icon the three mods draw), `lilypad-pane` (pane header), `lilypad-panel` (panel head). Shipped mods used: `changes`, `files`, `menu`.
- **herdr functions:** `spaces()`, `panes()`, `agents()`, `terminals()`, `machines()`, `window()`, `layout()`, `theme()`, `settings()`, `props()`, `shared()` / `setShared()`, `exec()`, `watchFolder()`, `pickFolder()`, `openOverlay()` / `closeOverlay()`, `run()`.
- **Commands it runs:** `space.select`, `tab.select`, `tab.new`, `tab.rename`, `space.new`, `space.rename`, `pane.focus`, `terminal.keep`, `terminal.park`, `overlay.close`, `pane.split`, `pane.zoom`, `pane.close`, `layout.show` / `hide` / `resize` / `select`, `app.palette`, `app.settings`. Programs: `git`, `sh` (a machine's home; the language on Linux), `defaults` (macOS), `powershell.exe` (Windows). Nothing reaches the network.

## Watch out

- Pane corners need an opaque solid desk: no image backdrop and no `window_blur`.
- After `layout.show`, a node's `hidden` field is gone rather than `false`: test with `Boolean(node?.hidden)`.
- A program that paints the terminal's own background still reports `program_background`; the pane header keeps the theme's ink when that color is the theme's `background`.
- Herdr has no status message for agents: the second line uses the terminal title, and ignores one that is just the terminal's address (`t6d`).
- A theme picked from the theme menu is saved per layout and overrides the file's theme.
- Theme files load on restart (or when `app.theme` names them again).

## Done when

- `herdr-app check` passes for `lilypad-side`, `lilypad-pane` and `lilypad-panel`, and `layout.switch {"name": "lilypad"}` shows "Lilypad" with no errors in `herdr-app status`.
- Light mode shows the warm desk `#f6f2ec` with `#fffaf3` cards; dark mode `#1c1e2b` with `#202231` cards.
- Each space is a heading over its tabs; the shown tab's row is the raised card; a blocked tab is semibold with an amber target and its space says how many need you.
- Splitting a tab gives each pane its own rounded card and header; the focused one carries split, zoom and close.
- The right panel opens from a pane header and closes from its own head.
