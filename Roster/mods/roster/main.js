// Roster: one sidebar tree, machine › space › agent, from live Herdr data only
// (machines(), spaces(), agents()).
// Cmd+J lives in the `jump` mod so it works in every layout; the summary chips open it too.
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, checking, focused, home, machines, panes, props, run, settings, setAgentOrder, spaces, terminals, theme, window } from "herdr";
const ink = (a) => theme().foreground + a, acc = (a = "") => theme().accent + a; // light/dark-safe overlays

const LINE = () => ink("0f"), LINE_HOVER = () => ink("1c"), FILL = () => ink("06");
// The one selected row (the deepest shown) looks like the active tab above the sheet: a raised card
// with a 1px border and the softest shadow. Rows carry a clear 1px border so nothing shifts.
const SELECT = el => el.bg(theme().raised).border_color(theme().border).shadow_xs();
const ROW_EDGE = el => el.border(1).border_color("#00000000");
// A tree child and whether it is the selected row (its tick then stops at its edge).
// Selected text: the theme's foreground, 60% nearer white in dark mode (as roster-tabs' active tab).
const mixHex = (a, b, w) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - w) + parseInt(b.slice(i, i + 2), 16) * w).toString(16).padStart(2, "0")).join("");
const hi = t => settings()?.dark ? mixHex(t.foreground, "#ffffff", 0.6) : t.foreground;
const pick = (el, sel) => ({ pick: true, el, sel: Boolean(sel) });
const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
const LABEL = { blocked: "Needs you", done: "Done", working: "Running", idle: "Idle" };

// Same title clean-up as the shipped agents list: drop leading status glyphs.
const clean = s => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]️?(?=\s)|(?!(?:\p{Emoji}️|[#*]⃣))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

function age(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// Icons: Nerd Font glyphs exported to SVG (mods/roster/icons, codicons + Material Design Icons),
// so they centre by their outline instead of sitting on a text baseline.
const ICON = name => `mods/roster/icons/${name}.svg`;

// Branch: the git_branch symbol starship uses by default (U+F062C), as icons/branch.svg.
function branchLabel(t, branch) {
  return h_flex().gap(4).items_center().min_w(0)
    .child(svg(ICON("branch")).size(12).flex_none().text_color(t.dim))
    .child(div().truncate().child(branch));
}

// Small caps: gpui has no letter-spacing, so hair spaces sit between the letters.
const caps = s => [...s.toUpperCase()].join("\u200a");

// Tab and bot marks: icons/tab.svg (codicons terminal) and icons/bot.svg (MDI robot-outline).
function countIcon(t, icon) {
  return svg(ICON(icon)).size(13).flex_none().text_color(t.dim);
}

const tint = (t, s) => ({ blocked: t.blocked, done: t.done, working: t.working })[s] ?? t.idle ?? t.dim;

function programMark(t, program, size) {
  if (program?.icon) return program.tint
    ? svg(program.icon).size(size).flex_none().text_color(t.foreground)
    : image(program.icon).size(size).flex_none();
  const letter = [...(program?.name ?? "?")][0].toUpperCase();
  return h_flex().size(size).flex_none().rounded(4).items_center().justify_center()
    .bg(program?.tile ?? program?.color ?? "#94a3b8").text_color("#0b0c10").text_size(size * 0.55).font_bold().child(letter);
}

export default class Roster extends View {
  init(_props, cx) {
    // part "foot": the buttons under the sidebar card, in the status bar's strip.
    this.part = props()?.part ?? "tree";
    if (this.part === "foot") return;
    try { this.folded = new Set(JSON.parse(localStorage.getItem("roster.folded") ?? "[]")); }
    catch { this.folded = new Set(); }
    if (checking()) return;
    // Ages tick once a minute while the window is visible.
    cx.timer.every(30000, cx => { if (window()?.visible) cx.notify(); });
  }


  toggle(key) {
    if (this.folded.has(key)) this.folded.delete(key); else this.folded.add(key);
    localStorage.setItem("roster.folded", JSON.stringify([...this.folded]));
  }

  // Trailing status: only states that ask for attention get a label; running gets a spinner.
  statusMark(t, a) {
    if (a.status === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900);
    if (a.status === "idle") return null;
    const c = tint(t, a.status);
    const el = h_flex().h(18).px(6).flex_none().items_center().rounded(4).text_size(10).font_semibold().child(LABEL[a.status]);
    return a.status === "blocked" ? el.bg(c).text_color("#1a1205") : el.bg(c + "24").text_color(c);
  }

  summary(t, list) {
    const n = s => list.filter(a => a.status === s).length;
    const chips = [["blocked", n("blocked")], ["working", n("working")], ["done", n("done")]].filter(([, k]) => k > 0);
    if (!chips.length) return h_flex().h(20).items_center().text_size(11).text_color(t.dim)
      .child(list.length ? `${list.length} agent${list.length === 1 ? "" : "s"} · all idle` : "No agents reporting yet");
    return h_flex().h(20).gap(6).items_center().children(chips.map(([s, k]) => {
      const c = tint(t, s);
      return h_flex().id(`roster-sum-${s}`).h(20).px(7).items_center().rounded(4).bg(c + "24").text_color(c)
        .text_size(10.5).font_semibold().child(`${k} ${LABEL[s]}`)
        .when(s === "blocked" || s === "done", el => el.cursor_pointer().tooltip("⌘J · next agent that needs you").on_click(() => run("mod.open", { name: "jump" })));
    }));
  }

  // A small square icon button (SVG, so it centres exactly).
  iconButton(t, id, name, tip, action, size = 20) {
    return h_flex().id(id).size(size).flex_none().items_center().justify_center().rounded(5)
      .text_color(t.dim).hover(s => s.bg(ink("14")).text_color(t.foreground)).tooltip(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); action(); })
      .child(svg(ICON(name)).size(12));
  }

  chevron(t, folded) {
    return h_flex().size(16).flex_none().items_center().justify_center()
      .child(svg(ICON(`chevron-${folded ? "right" : "down"}`)).size(12).text_color(t.dim));
  }

  // Level 1: a section title. Icon, small caps name, connection dot; count, +, fold.
  machineHeader(t, m, count, first) {
    const key = `m:${m.name ?? ""}`;
    const off = m.layout === "unavailable";
    const state = m.layout === "ready" ? t.done : off ? null : t.blocked;
    return h_flex().id(key).h(28).mt(first ? 2 : 14).px(8).gap(7).items_center().rounded(6).cursor_pointer()
      .hover(s => s.bg(FILL())).on_click((_e, cx) => { this.toggle(key); cx.notify(); })
      .text_size(10.5).font_semibold().text_color(off ? t.dim : t.muted)
      .child(svg(ICON(m.name === null ? "laptop" : "server")).size(14).flex_none().text_color(t.dim))
      .child(div().min_w(0).truncate().child(caps(m.name ?? "This computer")))
      .child(state ? div().size(6).flex_none().rounded_full().bg(state)
        : div().size(6).flex_none().rounded_full().border(1).border_color(t.dim))
      .child(div().flex_1())
      // No space count (less to read); only a connection problem gets words.
      .when(off || m.layout === "loading", el => el.child(div().flex_none().font_medium().text_color(t.dim)
        .child(off ? "Offline" : "Connecting…")))
      .when(!off, el => el.child(this.iconButton(t, `${key}:new`, "plus", `New space on ${m.name ?? "this computer"}`,
        () => run("space.new", { machine: m.name ?? "" }))))
      .child(this.chevron(t, this.folded.has(key)));
  }

  // Level 2: a space. Folding hides its agents and shows their status dots instead.
  spaceRow(t, s, crew, kids = crew.length, selected = s.active) {
    const key = `s:${s.id}`;
    const folded = this.folded.has(key);
    const c = s.status ? tint(t, s.status) : null;
    const dot = c && s.status !== "idle" ? div().size(7).rounded_full().flex_none().bg(c)
      : div().size(7).rounded_full().flex_none().border(1.5).border_color(t.dim);
    const hot = s.active || this.hoverSpace === s.id;
    return h_flex().id(key).h(30).px(8).gap(8).items_center().rounded(6).cursor_pointer()
      .when(true, ROW_EDGE).when(selected, SELECT)
      .when(!selected, el => el.hover(st => st.bg(ink("0d"))))
      // The whole row (× aside): another space is shown and unfolded; the shown one folds or unfolds.
      .on_click((_e, cx) => {
        if (!s.active) {
          run("space.select", { id: s.id });
          if (folded) { this.toggle(key); cx.notify(); }
        } else if (kids > 0) { this.toggle(key); cx.notify(); }
      })
      .on_hover((hovered, cx) => {
        const next = hovered ? s.id : this.hoverSpace === s.id ? null : this.hoverSpace;
        if (next !== this.hoverSpace) { this.hoverSpace = next; cx.notify(); }
      })
      .child(dot)
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(selected ? hi(t) : t.foreground)
        .when(s.active, el => el.font_semibold()).child(s.name))
      // Branch (truncates first) and tab count, both when there is a branch.
      .child(h_flex().flex_none().gap(5).items_center().text_size(11).text_color(t.dim)
        .when(Boolean(s.branch), el => el.child(div().max_w(80).child(branchLabel(t, s.branch))).child(div().child("·")))
        .child(this.tabCounts(t, s, crew)))
      // × on the shown or hovered space. No `confirmed`: Herdr asks first, since closing ends its terminals.
      .when(hot, el => el.child(this.iconButton(t, `${key}:close`, "close", "Close space",
        () => run("space.close", { id: s.id }), 18)))
      .when(kids > 0, el => el.child(this.chevron(t, folded)))
      // Same slot without agents, so the right-hand labels line up.
      .when(kids === 0, el => el.child(div().w(16).flex_none()));
  }

  // Tabs by kind: "N <bot>" when every tab runs an agent; else "M <tab>" for plain tabs and "K <bot>" for agent tabs.
  tabCounts(t, s, crew) {
    const withAgent = new Set(crew.map(a => a.tab));
    const bots = s.tabs.filter(tab => withAgent.has(tab.id)).length;
    const plain = s.tabs.length - bots;
    const count = (n, icon) => h_flex().flex_none().gap(5).items_center()
      .child(div().child(String(n))).child(countIcon(t, icon));
    return h_flex().id(`s:${s.id}:tabs`).flex_none().gap(7).items_center()
      .tooltip(`${plain} tab${plain === 1 ? "" : "s"} without an agent · ${bots} with an agent`)
      .when(plain > 0, el => el.child(count(plain, "tab")))
      .when(bots > 0, el => el.child(count(bots, "bot")));
  }

  // Level 3: an agent. What it's doing leads; the program and its time sit under it.
  agentRow(t, a, now) {
    const name = a.program?.name ?? a.app ?? "agent";
    const title = clean(a.pane_name ?? a.title);
    const main = title && title !== name ? title : (a.tab_name && !/^\d+$/.test(a.tab_name) ? a.tab_name : name);
    const timed = (a.status === "working" || a.status === "blocked") && a.since;
    const quiet = a.status === "idle";
    const sel = this.isFocused(a.address);
    return h_flex().id(`a:${a.address}`).min_h(38).px(8).py(4).gap(8).items_center().rounded(6).cursor_pointer()
      .when(true, ROW_EDGE).when(sel, SELECT)
      .when(!sel, el => el.hover(s => s.bg(ink("0d"))))
      .on_click(() => run("agent.focus", { terminal: a.address }))
      .tooltip(`${main} · ${a.space_name} › ${a.tab_name} · ${a.address}`)
      .child(div().flex_none().when(quiet, el => el.opacity(0.6)).child(programMark(t, a.program, 16)))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(12.5).text_color(sel ? hi(t) : t.muted).when(sel, el => el.font_medium()).child(main))
        .child(div().truncate().text_size(10.5).text_color(t.dim)
          .child(timed ? `${name} · ${age(now - a.since)}` : name)))
      .when(!quiet, el => el.child(this.statusMark(t, a)));
  }

  // Helpers: terminals an agent started with `hc run` (core `parent`), nested under it, depth first.
  helperTree(all, listed) {
    const families = new Map();
    for (const k of all) {
      if (!k.parent || k.state !== "live") continue;
      if (!families.has(k.parent)) families.set(k.parent, []);
      families.get(k.parent).push(k);
    }
    const tree = parent => (families.get(parent) ?? []).map(k => ({
      terminal: k,
      status: listed.get(k.address) ?? (k.status === "error" ? "blocked" : k.status === "done" ? "idle" : k.status ?? null),
      kids: tree(k.address),
    }));
    return tree;
  }

  helperRow(t, { terminal: k, status }, listed) {
    const name = k.name || k.template || k.program?.name || k.address;
    const mark = status === "working" ? svg("mods/workspace-chrome/spinner.svg").size(11).flex_none().text_color(t.working).spin(900)
      : status === "blocked" || status === "done" ? div().size(6).flex_none().rounded_full().bg(tint(t, status)) : null;
    const sel = this.isFocused(k.address);
    return h_flex().id(`h:${k.address}`).h(26).px(8).gap(7).items_center().rounded(6).cursor_pointer()
      .when(true, ROW_EDGE).when(sel, SELECT).when(!sel, el => el.hover(st => st.bg(ink("0d"))))
      .on_click(() => run(listed.has(k.address) ? "pane.focus" : "terminal.peek", { terminal: k.address }))
      .tooltip(`${name} · ${k.address}${status ? ` · ${LABEL[status] ?? status}` : ""}`)
      .child(div().flex_none().when(status === "idle" || !status, el => el.opacity(0.6)).child(programMark(t, k.program, 13)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(sel ? hi(t) : t.muted).when(sel, el => el.font_medium()).child(name))
      .child(div().flex_none().text_size(10).text_color(t.dim).child(k.address.split("/").at(-1)))
      .when(Boolean(mark), el => el.child(mark));
  }

  // An agent row with its helpers under it (each level under the parent's icon, px 8 + half of 16).
  // `sel`: the agent row is the selected card, so the helpers' line starts at its bottom edge.
  withHelpers(t, row, nodes, listed, sel = false) {
    if (!nodes.length) return row;
    const level = list => list.map(n => pick(n.kids.length
      ? v_flex().gap(1).child(this.helperRow(t, n, listed)).child(this.branch(13, level(n.kids), 13, this.isFocused(n.terminal.address) ? 1 : 5))
      : this.helperRow(t, n, listed), this.isFocused(n.terminal.address)));
    return v_flex().gap(1).child(row).child(this.branch(15, level(nodes), 13, sel ? 1 : 9));
  }

  // Shell tabs (no agent) worth a row: those running a command (the pane's program isn't the shell).
  // The selected tab keeps its row after the command ends, until another tab is selected.
  shellTabs(s, crew, all, shown, now) {
    const withAgent = new Set(crew.map(a => a.tab));
    const out = [];
    for (const tab of s.tabs) {
      if (withAgent.has(tab.id)) continue;
      const mine = all.filter(p => p.tab === tab.id && p.terminal);
      const busy = mine.find(p => p.program && !p.program.shell && !p.program.agent);
      const live = this.started ??= new Map();
      for (const p of mine) {
        if (p === busy) { if (!live.has(p.pane)) live.set(p.pane, now); }
        else live.delete(p.pane);
      }
      if (busy) (this.lastCmd ??= new Map()).set(tab.id, busy.program?.name);
      if (busy && tab.id === shown) this.keepTab = tab.id;
      if (busy || tab.id === this.keepTab) out.push({ tab, pane: busy ?? mine.find(p => p.focused) ?? mine[0], busy: Boolean(busy) });
    }
    return out.filter(r => r.pane);
  }

  shellRow(t, { tab, pane, busy }, now) {
    // Once finished, the row keeps the command's name rather than the shell's.
    const name = (busy ? pane.program?.name : this.lastCmd?.get(tab.id)) ?? pane.program?.name ?? "shell";
    // A title is telling unless it is the terminal's address, a path, or the program's own name.
    const raw = pane.name ?? pane.title ?? "";
    const title = clean(raw);
    const address = (pane.terminal ?? "").split("/").at(-1);
    const telling = title && title !== address && title !== name && !/^[~/]/.test(raw.replace(/^[^\p{L}\p{N}~/]+/u, ""));
    const main = pane.name ?? (telling ? title : busy ? name : tab.named ? tab.name : name);
    const cwd = (pane.cwd ?? "").replace(/\/+$/, "");
    const where = !cwd || cwd === home() || /^\/(Users|home)\/[^/]+$/.test(cwd) ? "~" : cwd.split("/").at(-1);
    const since = this.started?.get(pane.pane);
    const sel = this.focus?.pane === pane.pane;
    return h_flex().id(`t:${tab.id}`).min_h(38).px(8).py(4).gap(8).items_center().rounded(6).cursor_pointer()
      .when(true, ROW_EDGE).when(sel, SELECT)
      .when(!sel, el => el.hover(st => st.bg(ink("0d"))))
      .on_click(() => run("pane.focus", { pane: pane.pane }))
      .tooltip(`${main} · tab ${tab.name}`)
      .child(div().flex_none().when(!busy, el => el.opacity(0.6)).child(programMark(t, pane.program, 16)))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(12.5).text_color(sel ? hi(t) : t.muted).when(sel, el => el.font_medium()).child(main))
        .child(div().truncate().text_size(10.5).text_color(t.dim)
          .child(busy ? `${main === name ? where : name}${since ? ` · ${age(now - since)}` : ""}` : `Finished · ${where}`)))
      .when(busy, el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.muted).spin(1400)));
  }

  // Children of a tree level, indented under the parent's marker with a faint guide line.
  // `mid` is the first row's centre in each child (its tick's height): space 15, agent/shell 19, helper 13.
  // `up` lifts the line's start to ~3px under the parent's dot or icon, so it hangs from it; under a
  // selected parent (a card) it is 1, so the line starts at the card's bottom border instead.
  branch(indent, kids, mid, up = 0) {
    // The tick runs into the row's px 8 padding and stops 3px before its dot or icon, except on the
    // selected row: there it stops at the row's border and never enters the card.
    const c = ink("24"), TICK = 5;
    return v_flex().ml(indent).children(kids.map((item, i) => {
      const { el: kid, sel } = item?.pick ? item : { el: item, sel: false };
      const REACH = sel ? TICK : TICK + 5;
      const last = i === kids.length - 1;
      const lift = i === 0 ? up : 0;
      const join = last
        ? div().absolute().left(0).top(-lift).w(REACH).h(mid + lift + 0.5).border_l(1).border_b(1).border_color(c).rounded_bl(5)
        : div().absolute().left(0).top(-lift).bottom(0).w(1).bg(c);
      return div().relative().pl(TICK).when(!last, el => el.pb(1)).child(join)
        .when(!last, el => el.child(div().absolute().left(0).top(mid).w(REACH).h(1).bg(c)))
        .child(kid);
    }));
  }

  // The focused terminal (agent, helper) by address.
  isFocused(address) { return Boolean(this.focus?.terminal) && this.focus.terminal === address; }

  // Folded to a rail: one status dot per agent, grouped by space.
  rail(t, list) {
    return v_flex().size_full().items_center().pt(10).gap(6).children(list.map(a =>
      h_flex().id(`r:${a.address}`).size(26).items_center().justify_center().rounded(6).cursor_pointer()
        .hover(s => s.bg(FILL())).tooltip(`${a.program?.name ?? "agent"} · ${a.space_name} · ${LABEL[a.status]}`)
        .on_click(() => run("agent.focus", { terminal: a.address }))
        .child(div().size(8).rounded_full().bg(tint(t, a.status)))));
  }

  // Under the sidebar card, in one strip with the status bar (both 26px), so the card's bottom edge
  // meets the terminal sheet's. Hover backgrounds use radius 6, as the tree rows and the tabs do.
  footer(t) {
    const btn = (id, label, action) => h_flex().id(id).h(22).px(7).gap(5).flex_none().items_center().rounded(6)
      .text_size(11.5).text_color(t.muted).cursor_pointer()
      .hover(s => s.bg(ink("0d")).text_color(t.foreground)).on_click(action)
      .child(svg(ICON("plus")).size(11).flex_none()).when(Boolean(label), el => el.child(label));
    const gear = h_flex().id("roster-settings").size(22).flex_none().items_center().justify_center().rounded(6)
      .text_color(t.dim).hover(s => s.bg(ink("0d")).text_color(t.foreground)).cursor_pointer().tooltip("Settings")
      .on_click(() => run("app.settings")).child(svg(ICON("gear")).size(13));
    const row = h_flex().size_full().pl(8).pr(7).gap(2).items_center()
      .on_size_change((size, cx) => {
        const narrow = size.width < 160;
        if (narrow !== this.narrow) { this.narrow = narrow; cx.notify(); }
      });
    // A rail: only "new space", centred.
    if (this.narrow) return row.justify_center().child(btn("roster-new-space", null, () => run("space.new")).tooltip("New space"));
    return row
      .child(btn("roster-new-space", "New space", () => run("space.new")))
      .child(btn("roster-add-machine", "Machine", () => run("mod.open", { name: "machine-add" })))
      .child(div().flex_1())
      .child(gear);
  }

  render() {
    const t = theme();
    if (this.part === "foot") return this.footer(t);
    const all = spaces();
    const list = agents();
    const now = Date.now();

    // Machines in core order; any space whose machine isn't listed still gets a group.
    const ms = [...machines()];
    for (const s of all) if (!ms.some(m => m.name === s.machine)) ms.push({ name: s.machine, layout: "ready" });
    ms.sort((a, b) => (a.name === null ? -1 : b.name === null ? 1 : 0));

    const order = [];
    const rows = [];
    const allPanes = panes();
    const listed = new Map(list.map(a => [a.address, a.status]));
    const helpersOf = this.helperTree(terminals(), listed);
    const nested = new Set();
    const collect = nodes => { for (const n of nodes) { nested.add(n.terminal.address); collect(n.kids); } };
    for (const a of list) collect(helpersOf(a.address));
    this.focus = focused();
    const shown = this.focus?.tab ?? null;
    if (this.keepTab && this.keepTab !== shown) this.keepTab = null;
    for (const m of ms) {
      const mine = all.filter(s => s.machine === m.name);
      if (m.name === null && !mine.length) continue;
      rows.push(this.machineHeader(t, m, mine.length, rows.length === 0));
      if (this.folded.has(`m:${m.name ?? ""}`) || !mine.length) continue;
      const spaceRows = [];
      for (const s of mine) {
        const crew = list.filter(a => a.space === s.id);
        for (const a of crew) if (!nested.has(a.address)) order.push(a.address);
        const folded = this.folded.has(`s:${s.id}`);
        const shells = this.shellTabs(s, crew, allPanes, shown, now);
        const top = crew.filter(a => !nested.has(a.address));
        const kids = [...top.map(a => pick(this.withHelpers(t, this.agentRow(t, a, now), helpersOf(a.address), listed, this.isFocused(a.address)), this.isFocused(a.address))),
          ...shells.map(r => pick(this.shellRow(t, r, now), this.focus?.pane === r.pane.pane))];
        // Highlight the deepest row shown: the focused agent, helper or command tab; else (a plain
        // shell tab, or the space folded) the space itself.
        const f = this.focus;
        const inside = nodes => nodes.some(n => this.isFocused(n.terminal.address) || inside(n.kids));
        const deeper = !folded && s.id === f?.space && (
          top.some(a => this.isFocused(a.address) || inside(helpersOf(a.address)))
          || shells.some(r => r.pane.pane === f?.pane));
        const spaceSel = s.active && !deeper;
        spaceRows.push(pick(v_flex().gap(1).child(this.spaceRow(t, s, crew, kids.length, spaceSel))
          .when(kids.length > 0 && !folded, el => el.child(this.branch(11, kids, 19, spaceSel ? 1 : 9))), spaceSel));
      }
      // Guide under the machine icon (px 8 + half of 13); spaces' guide under their dot (px 8 + half of 7).
      rows.push(this.branch(14, spaceRows, 15, 6).mt(2));
    }
    if (!checking()) setAgentOrder(order);

    return v_flex().size_full().min_h(0).on_size_change((size, cx) => {
      const narrow = size.width < 160;
      if (narrow !== this.narrow) { this.narrow = narrow; cx.notify(); }
    }).when(this.narrow, el => el.child(this.rail(t, list)))
      .when(!this.narrow, el => el
        .child(div().flex_none().px(8).pt(8).pb(4).child(this.summary(t, list)))
        .child(v_flex().id("roster-tree").flex_1().min_h(0).px(8).pb(8).overflow_y_scrollbar().mode("hover").children(rows)));
  }
}
