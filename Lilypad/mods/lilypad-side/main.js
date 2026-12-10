// Lilypad's sidebar, drawn after Kero's: each space is a project heading, each of its
// tabs a session row (what runs there, what it says or where it is, how long ago,
// its state), with the helpers its agents started (hc run) nested under it; a helper
// kept as a tab of its own drags back onto its agent's row to nest again. After them,
// a row for each other machine that has no space yet.
// Parts by props().part: "top" (window buttons, sidebar toggle, new tab), "list",
// "foot" (open, search, settings, counts), "bar" (the strip over the panes, which
// takes the toggle when the sidebar is hidden), "open" (the open button's menu,
// a popup: a folder here, or a space on another machine) and "peek" (the bar over a
// helper's terminal in the peek dialog).
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, checking, closeOverlay, layout, machines, openOverlay, panes, pickFolder, props, run, settings, setShared, shared, spaces, terminals, theme, window } from "herdr";
import { Git } from "./git.js";
import { base, learnHomes, learnLanguage, tilde, zh } from "./places.js";

const ICON = name => `mods/lilypad-side/icons/${name}.svg`;
// Words follow the system's language, as Kero's do: Chinese or English (places.js).
const say = {
  ago: ms => {
    const m = Math.floor(Math.max(0, ms) / 60000);
    if (m < 1) return zh() ? "刚刚" : "now";
    if (m < 60) return zh() ? `${m}分钟` : `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return zh() ? `${h}小时` : `${h}h`;
    const d = Math.floor(h / 24);
    return zh() ? `${d}天` : `${d}d`;
  },
  needs: n => zh() ? `${n} 个需要你` : `${n} need${n === 1 ? "s" : ""} you`,
  files: n => zh() ? `${n} 个文件` : `${n} file${n === 1 ? "" : "s"}`,
  home: "Home",
  hideSidebar: () => zh() ? "隐藏侧栏" : "Hide sidebar",
  showSidebar: () => zh() ? "显示侧栏" : "Show sidebar",
  newTab: () => zh() ? "新建标签页" : "New tab",
  open: () => zh() ? "打开" : "Open",
  openFolder: () => zh() ? "打开文件夹" : "Open folder",
  folderHere: () => zh() ? "本机文件夹…" : "Folder on this computer…",
  spaceOn: m => zh() ? `在 ${m} 的家目录新建空间` : `New space in ${m}'s home`,
  search: () => zh() ? "搜索" : "Search",
  settings: () => zh() ? "设置" : "Settings",
  noSpaces: () => zh() ? "还没有空间" : "No spaces yet",
  connecting: () => zh() ? "连接中…" : "Connecting…",
  away: () => zh() ? "连不上" : "Not reachable",
  showHelpers: () => zh() ? "展开子 agent" : "Show helpers",
  keep: () => zh() ? "保留为标签页" : "Keep as a tab",
  tuckHere: () => zh() ? "松开放回这里" : "Drop to tuck it in",
  goTo: () => zh() ? "前往它的窗格" : "Go to its pane",
  close: () => zh() ? "关闭" : "Close",
  hideHelpers: () => zh() ? "收起子 agent" : "Hide helpers",
};

// Another machine's name, the state of its line, and whether a space can start there.
const others = () => machines().filter(m => m.name);
const ready = m => m.layout === "ready";

// A folder on this computer, as a space here even when the shown space is elsewhere. The
// footer asks: the open menu is a popup, gone before the picker answers, so it leaves the
// asking to the footer through shared "lilypad.pick".
async function openFolder() {
  const folder = await pickFolder({ prompt: say.open() });
  if (folder) run("space.new", { folder, machine: "" });
}

const findNode = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
};

export function toggleSidebar() {
  // Without the sidebar the panes get a left margin, and the strip over them grows
  // to hold the toggle beside the window buttons.
  const hidden = Boolean(findNode(layout(), "sidebar")?.hidden);
  run(hidden ? "layout.show" : "layout.hide", { id: "sidebar" });
  run(hidden ? "layout.hide" : "layout.show", { id: "work-left" });
  run("layout.resize", { id: "work-top", px: hidden ? 8 : 52 });
}

// What an agent says in its title, without the spinner glyphs some put in front;
// a bare terminal address ("t6d") says nothing.
const said = s => {
  const words = (s ?? "").replace(/^(?:[^\p{L}\p{N}\p{Ps}\p{Pi}]|\p{Emoji_Presentation})+/u, "").trim();
  return /^(?:[\w.-]+\/)?t[0-9a-z]+$/i.test(words) ? "" : words;
};
const rank = { blocked: 4, done: 3, working: 2, idle: 1 };

// Helpers: live terminals an agent started (hc run) that no pane shows, nested under the
// tab whose pane started them, as deep as they go. A helper's "done" is no news for its
// tab, which takes the most urgent state of itself and its helpers.
const urgency = { blocked: 4, working: 3, done: 2, idle: 1 };
const plain = status => status === "error" ? "blocked" : status;
const mostUrgent = states => states.reduce((a, b) => (urgency[b] ?? 0) > (urgency[a] ?? 0) ? b : a, null);
function helpersByTab(ps) {
  const inPane = new Set(ps.map(p => p.terminal).filter(Boolean));
  const families = new Map();
  for (const k of terminals()) {
    if (!k.parent || k.state !== "live" || inPane.has(k.address)) continue;
    if (!families.has(k.parent)) families.set(k.parent, []);
    families.get(k.parent).push(k);
  }
  const tree = (parent, lead) => (families.get(parent) ?? []).flatMap((k, i, all) => {
    const last = i === all.length - 1;
    return [{ k, status: plain(k.status), lines: [...lead, last ? "└" : "├"] },
      ...tree(k.address, [...lead, last ? " " : "│"])];
  });
  return tab => ps.filter(p => p.tab === tab && p.terminal).flatMap(p => tree(p.terminal, []));
}
// Peek at a helper in a rounded dialog of the terminal's color: the bar and the terminal sit
// 6px inside the frame, so the terminal's square corners stay clear of the round ones.
function peek(terminal) {
  openOverlay({ kind: "dialog", width: 0.8, height: 0.8, layout: {
    type: "column", padding: 6, background: "background",
    children: [
      { type: "block", size: { px: 40 }, content: { mod: "lilypad-side", props: { part: "peek", terminal } } },
      { type: "block", content: { terminal } },
    ],
  } });
}

// Where a kept helper goes: a space on its machine (terminal.keep refuses another's), the shown
// one if it is there, else its nearest ancestor's, else the first.
function keepSpace(terminal, parent) {
  const machine = terminal?.includes("/") ? terminal.split("/")[0] : null;
  const all = spaces();
  const shown = all.find(s => s.active) ?? all[0];
  if ((shown?.machine ?? null) === machine) return shown;
  const there = all.filter(s => (s.machine ?? null) === machine);
  if (there.length < 2) return there[0];
  const ps = panes(), ks = terminals(), seen = new Set();
  while (parent && !seen.has(parent)) {
    seen.add(parent);
    const tab = ps.find(p => p.terminal === parent)?.tab;
    const space = there.find(s => (s.tabs ?? []).some(c => c.id === tab));
    if (space) return space;
    parent = ks.find(k => k.address === parent)?.parent;
  }
  return there[0];
}

const tabState = (tab, helpers) =>
  mostUrgent([tab.status, ...helpers.map(h => h.status === "done" ? "idle" : h.status)]);

export default class LilypadSide extends View {
  init(_p, cx) {
    this.part = props()?.part ?? "list";
    this.git = new Git();
    this.firstSeen = new Map(); // tab -> when this window first showed it
    this.open = new Set(JSON.parse(localStorage.getItem("open") ?? "[]")); // tabs showing their panes
    this.folded = new Set(JSON.parse(localStorage.getItem("helpers.folded") ?? "[]")); // tabs hiding their helpers
    this.picked = shared("lilypad.pick"); // the last folder request the footer took (shared is kept)
    if (checking() || this.part !== "list") return;
    learnLanguage(cx);
    // The ages read in minutes: a look each half minute keeps them honest.
    cx.timer.every(30000, cx => { if (window()?.visible) cx.notify(); });
  }

  button(t, id, icon, label, action, size = 16) {
    return h_flex().id(id).size(28).flex_none().items_center().justify_center().rounded(7)
      .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
      .tooltip(label).accessibility_label(label)
      .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.anchor = e; })
      .on_click((_e, cx) => { cx.stop_propagation(); action(); })
      .child(svg(ICON(icon)).size(size));
  }

  top(t) {
    return h_flex().size_full().pl(84).pr(12).gap(2).items_center().justify_end()
      .child(this.button(t, "lilypad-sidebar", "sidebar-left", say.hideSidebar(), toggleSidebar, 17))
      .child(this.button(t, "lilypad-new", "plus", say.newTab(), () => run("tab.new"), 17));
  }

  // The strip over the panes: 8px of desk, or, with the sidebar hidden, the buttons
  // the sidebar's top row had.
  bar(t) {
    if (!findNode(layout(), "sidebar")?.hidden) return div().size_full();
    return h_flex().size_full().pl(84).pt(16).gap(2).items_start()
      .child(this.button(t, "lilypad-sidebar", "sidebar-left", say.showSidebar(), toggleSidebar, 17))
      .child(this.button(t, "lilypad-new", "plus", say.newTab(), () => run("tab.new"), 17));
  }

  // The open button: with no other machine, the folder picker at once; else a menu.
  openMenu() {
    const n = others().length;
    if (!n) return openFolder();
    // Over the button, which sits at the window's foot: the pointer's place would run off it.
    const height = 8 + 32 * (n + 1) + 9;
    const e = this.anchor;
    const at = e?.local_position
      ? { x: e.position.x - e.local_position.x, y: Math.max(8, e.position.y - e.local_position.y - height - 6) }
      : "pointer";
    openOverlay({ mod: "lilypad-side", kind: "popup", width: 264, height, at, props: { part: "open" } });
  }

  menu(t) {
    const overlay = props()?.overlay;
    const item = (id, icon, label, action, off) => h_flex().id(id).h(32).flex_none().px(10).gap(10).items_center()
      .rounded(6).text_size(13).text_color(off ? t.dim : t.foreground)
      .when(!off, el => el.cursor_pointer().hover(s => s.bg(t.hover))
        .on_click(() => { closeOverlay(overlay); action(); }))
      .child(svg(ICON(icon)).size(16).flex_none().text_color(off ? t.dim : t.muted))
      .child(div().flex_1().min_w(0).truncate().child(label));
    return v_flex().size_full().p(4)
      .child(item("lilypad-open-here", "folder", say.folderHere(), () => setShared("lilypad.pick", Date.now()), false))
      .child(div().h(1).flex_none().mx(6).my(4).bg(t.border))
      .children(others().map(m => item(`lilypad-open-${m.name}`, "server",
        ready(m) ? say.spaceOn(m.name) : `${m.name} · ${m.layout === "loading" ? say.connecting() : say.away()}`,
        () => run("space.new", { machine: m.name }), !ready(m))));
  }

  foot(t) {
    const pick = shared("lilypad.pick");
    if (pick && pick !== this.picked && !checking()) { this.picked = pick; openFolder(); }
    const helpersOf = helpersByTab(panes());
    const stateOf = c => tabState(c, helpersOf(c.id));
    const all = spaces().flatMap(s => s.tabs ?? []);
    const waiting = all.filter(c => stateOf(c) === "blocked").length;
    const working = all.filter(c => stateOf(c) === "working").length;
    const jump = status => {
      for (const s of spaces()) for (const c of s.tabs ?? []) if (stateOf(c) === status) {
        run("space.select", { id: s.id }); run("tab.select", { id: c.id }); return;
      }
    };
    const count = (id, icon, n, color, spin, status) => h_flex().id(id).h(24).px(6).gap(6).items_center().rounded(6)
      .text_color(color).cursor_pointer().hover(s => s.bg(t.hover)).on_click(() => jump(status))
      .child(svg(ICON(icon)).size(15).when(spin, el => el.spin(1000)))
      .child(div().text_size(13).font_semibold().child(String(n)));
    return h_flex().size_full().pl(12).pr(14).items_center().justify_between()
      .child(h_flex().gap(2).items_center()
        .child(this.button(t, "lilypad-open", "folder", others().length ? say.open() : say.openFolder(), () => this.openMenu(), 18))
        .child(this.button(t, "lilypad-search", "search", say.search(), () => run("app.palette"), 18))
        .child(this.button(t, "lilypad-settings", "gear", say.settings(), () => run("app.settings"), 18)))
      .child(h_flex().gap(4).items_center()
        .when(waiting > 0, el => el.child(count("lilypad-waiting", "target", waiting, t.blocked, false, "blocked")))
        .when(working > 0, el => el.child(count("lilypad-working", "spinner", working, t.muted, true, "working"))));
  }

  // One session row's facts, from its panes and their agents.
  session(space, tab, ps, byPane, helpersOf, now) {
    const mine = ps.filter(p => p.tab === tab.id);
    const lead = [...mine].sort((a, b) => (rank[b.status] ?? 0) - (rank[a.status] ?? 0))[0];
    const agent = lead && byPane.get(lead.pane);
    const program = lead?.program;
    const cwd = lead?.cwd ?? space.folder ?? null;
    let name = tab.name;
    if (!tab.named) {
      if (lead?.name) name = lead.name;
      else if (program && !program.shell) name = program.name;
      else if (cwd) name = base(cwd, space.machine);
    }
    let sub = null, subTone = "dim";
    const words = agent ? said(agent.title) : "";
    if (agent && lead.status !== "idle" && words && words !== name && words !== program?.name) {
      sub = words; subTone = "muted";
    } else {
      const g = this.git.get(space.machine, cwd);
      if (g) sub = g.files ? `${g.branch} · ${say.files(g.files)} +${g.added} −${g.removed}` : g.branch;
      else sub = tilde(cwd, space.machine);
    }
    if (!this.firstSeen.has(tab.id)) this.firstSeen.set(tab.id, now);
    const since = tab.changed_at ?? agent?.since ?? this.firstSeen.get(tab.id);
    const helpers = helpersOf(tab.id);
    // A helper kept as a tab of its own (one pane, its terminal started by an agent shown in
    // another tab) can go back under that agent.
    const own = mine.length === 1 && mine[0].terminal ? terminals().find(k => k.address === mine[0].terminal) : null;
    const parentTab = own?.parent ? ps.find(p => p.terminal === own.parent)?.tab : null;
    const park = parentTab && parentTab !== tab.id ? { terminal: own.address, parentTab } : null;
    return { tab, space, mine, lead, program, cwd, name, sub, subTone, since, helpers, state: tabState(tab, helpers), park };
  }

  mark(t, status, attention) {
    if (status === "working") return svg(ICON("spinner")).size(16).flex_none().text_color(t.working).spin(1000);
    if (status === "blocked") return svg(ICON("target")).size(16).flex_none().text_color(t.blocked);
    return svg(ICON("check")).size(15).flex_none().text_color(attention ? t.foreground : t.dim);
  }

  rowIcon(t, program) {
    if (program?.agent && program.icon) {
      return program.tint ? svg(program.icon).size(17).flex_none().text_color(t.muted)
        : image(program.icon).size(17).flex_none();
    }
    return svg(ICON("term")).size(18).flex_none().text_color(t.dim);
  }

  toggleOpen(id, cx) {
    if (this.open.has(id)) this.open.delete(id); else this.open.add(id);
    if (!checking()) localStorage.setItem("open", JSON.stringify([...this.open]));
    cx.notify();
  }

  toggleHelpers(id, cx) {
    if (this.folded.has(id)) this.folded.delete(id); else this.folded.add(id);
    if (!checking()) localStorage.setItem("helpers.folded", JSON.stringify([...this.folded]));
    cx.notify();
  }

  row(t, dark, s, now) {
    const { tab, space } = s;
    const shown = space.active && tab.active;
    const attention = s.state === "blocked" || s.state === "done";
    const select = () => {
      if (!space.active) run("space.select", { id: space.id });
      run("tab.select", { id: tab.id });
    };
    const open = this.open.has(tab.id) && s.mine.length > 1;
    const folded = this.folded.has(tab.id);
    const drag = this.drag?.moving ? this.drag : null;
    const dragged = drag?.tab === tab.id;
    const target = drag?.parentTab === tab.id;
    const over = target && drag.over === tab.id;
    const head = h_flex().w_full().min_w(0).h(20).gap(8).items_center()
      .child(div().min_w(0).flex_shrink(1).truncate().text_size(13.5).text_color(t.foreground)
        .when(attention, el => el.font_semibold()).child(s.name))
      .when(s.mine.length > 1, el => el.child(h_flex().id(`lilypad-panes-${tab.id}`).flex_none().h(18).px(3).gap(2).items_center().rounded(4)
        .text_size(12.5).text_color(t.dim).cursor_pointer().hover(st => st.text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { cx.stop_propagation(); this.toggleOpen(tab.id, cx); })
        .child(String(s.mine.length))
        .child(svg(ICON(open ? "chevron-down" : "chevron-right")).size(11))))
      .when(s.helpers.length > 0, el => el.child(this.helperChip(t, tab.id, s.helpers, folded)))
      .child(div().flex_1())
      .when(target, el => el.child(div().flex_none().text_size(12.5).font_semibold().text_color(t.accent).child(say.tuckHere())))
      .when(!target, el => el.child(div().flex_none().text_size(12.5).text_color(t.dim).child(say.ago(now - s.since))))
      .child(h_flex().w(18).flex_none().justify_center().child(this.mark(t, s.state, attention)));
    const card = h_flex().id(`lilypad-tab-${tab.id}`).w_full().h(49).flex_none().pl(12).pr(10).gap(9).items_center()
      .rounded(8).border_1()
      .border_color(target ? t.accent + (over ? "" : "80") : shown ? (dark ? "#4a4c59" : t.border) : "#00000000")
      .when(shown, el => el.bg(t.selected).shadow_xs())
      .when(over, el => el.bg(t.accent + "1f"))
      .when(!shown && !target, el => el.hover(st => st.bg(dark ? "#ffffff0a" : "#ffffff80")))
      .when(dragged, el => el.opacity(0.5))
      .cursor_pointer()
      .when(Boolean(s.park), el => el
        .on_mouse_down("left", e => { this.drag = { ...s.park, tab: tab.id, x: e.position.x, y: e.position.y, moving: false, over: null }; }))
      .on_mouse_move((e, cx) => {
        const d = this.drag;
        if (!d) return;
        if (!d.moving && Math.hypot(e.position.x - d.x, e.position.y - d.y) > 4) { d.moving = true; cx.notify(); }
        const now_over = d.moving && tab.id === d.parentTab ? tab.id : null;
        if (d.over !== now_over) { d.over = now_over; cx.notify(); }
      })
      .on_mouse_up("left", (_e, cx) => {
        const d = this.drag;
        this.drag = null;
        if (!d?.moving) return;
        this.dropped = Date.now(); // the click that ends a drag selects nothing
        if (d.over === tab.id) run("terminal.park", { terminal: d.terminal });
        cx.notify();
      })
      .on_click((e, _cx) => {
        if (Date.now() - (this.dropped ?? 0) < 400) return;
        if (e.click_count === 2) run("tab.rename", { id: tab.id }); else select();
      })
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: tab.id, space: space.id } } });
      })
      .child(this.rowIcon(t, s.program))
      .child(v_flex().flex_1().min_w(0).gap(0)
        .child(head)
        .child(div().h(18).min_w(0).truncate().text_size(12).text_color(t[s.subTone]).child(s.sub || " ")));
    // Folded, a helper that needs you still shows.
    const helpers = folded ? s.helpers.filter(h => h.status === "blocked") : s.helpers;
    return [card, ...helpers.map(h => this.helperRow(t, h, now)),
      ...(open ? s.mine.map(p => this.paneRow(t, p, select, space.machine)) : [])];
  }

  // The helpers' count on the session row: their glyph and number, tinted by the most urgent
  // while folded. A click folds or unfolds them.
  helperChip(t, id, helpers, folded) {
    const top = mostUrgent(helpers.map(h => h.status));
    const ink = folded && top === "blocked" ? t.blocked : t.dim;
    return h_flex().id(`lilypad-helpers-${id}`).flex_none().h(18).px(3).gap(3).items_center().rounded(4)
      .text_size(12.5).text_color(ink).cursor_pointer().hover(st => st.text_color(t.foreground))
      .tooltip(folded ? say.showHelpers() : say.hideHelpers())
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); this.toggleHelpers(id, cx); })
      .when(folded && top === "working", el => el.child(svg(ICON("spinner")).size(11).spin(1000)))
      .when(!(folded && top === "working"), el => el.child(svg(ICON("helpers")).size(12)))
      .child(String(helpers.length));
  }

  // A helper under its session: a branch line from the agent's icon, the helper's own icon,
  // its name, what it says, how long since its state changed, and its state. A click peeks
  // at it over the shown tab.
  helperRow(t, { k, status, lines }, now) {
    const name = k.name || k.template || k.program?.name || k.address;
    const words = said(k.title);
    const since = k.status_ms ?? k.created_ms ?? now;
    const icon = k.program?.icon
      ? (k.program.tint ? svg(k.program.icon).size(15).flex_none().text_color(t.muted) : image(k.program.icon).size(15).flex_none())
      : svg(ICON("term")).size(15).flex_none().text_color(t.dim);
    // Each level: a column whose left edge carries the line, under the icon above it.
    // The line comes down from the row above (8px into it); "├" carries it on to the next row.
    const guide = (line, i) => {
      if (i < lines.length - 1) return div().self_start().flex_none().w(26).mt(-8).h(38)
        .when(line === "│", el => el.border_l(1.5).border_color(t.border));
      return v_flex().self_start().flex_none().w(13).mt(-8).h(38)
        .child(div().h(23).flex_none().border_l(1.5).border_b(1.5).rounded_bl(7).border_color(t.border))
        .when(line === "├", el => el.child(div().flex_1().border_l(1.5).border_color(t.border)));
    };
    return h_flex().id(`lilypad-helper-${k.address}`).w_full().h(30).flex_none().pl(20).pr(10).items_center().rounded(7)
      .cursor_pointer().hover(st => st.bg(t.hover)).tooltip(k.address)
      .on_click(() => peek(k.address))
      .children(lines.map(guide))
      .child(div().w(6).flex_none())
      .child(icon)
      .child(div().ml(8).flex_none().max_w(150).truncate().text_size(12.5).text_color(t.muted).child(name))
      .child(div().ml(8).flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(words && words !== name ? words : ""))
      .child(div().ml(8).flex_none().text_size(12).text_color(t.dim).child(say.ago(now - since)))
      .child(h_flex().w(18).ml(9).flex_none().justify_center().child(this.mark(t, status, status === "done")));
  }

  paneRow(t, p, select, machine) {
    const name = p.name || p.program?.name || base(p.cwd, machine) || p.title;
    return h_flex().id(`lilypad-pane-${p.pane}`).w_full().h(28).flex_none().pl(40).pr(10).gap(8).items_center().rounded(6)
      .text_size(12.5).text_color(p.focused ? t.foreground : t.muted).cursor_pointer().hover(st => st.bg(t.hover))
      .on_click(() => { select(); run("pane.focus", { pane: p.pane }); })
      .child(div().flex_1().min_w(0).truncate().child(name))
      .child(h_flex().w(18).flex_none().justify_center().child(this.mark(t, p.status, false)));
  }

  // The bar over a peeked helper: its icon, name and folder, what it says, its state, then
  // keep (a tab of its own; go to its pane if it has one) and close.
  peekBar(t) {
    const { terminal, overlay } = props() ?? {};
    // The dialog's id, when Herdr passes it to the bar; else the top dialog, which this one is.
    const close = () => overlay ? closeOverlay(overlay) : run("overlay.close");
    const k = terminals().find(x => x.address === terminal);
    const machine = terminal?.includes("/") ? terminal.split("/")[0] : null;
    const home = panes().some(p => p.terminal === terminal);
    const status = plain(k?.status);
    const name = k ? k.name || k.template || k.program?.name || k.address : terminal;
    const words = said(k?.title);
    const icon = k?.program?.icon
      ? (k.program.tint ? svg(k.program.icon).size(17).flex_none().text_color(t.muted) : image(k.program.icon).size(17).flex_none())
      : svg(ICON("term")).size(18).flex_none().text_color(t.dim);
    const keep = () => {
      const space = home ? null : keepSpace(terminal, k?.parent);
      if (space && !space.active) run("space.select", { id: space.id });
      run(home ? "pane.focus" : "terminal.keep", { terminal });
      close();
    };
    return h_flex().size_full().pl(10).pr(2).gap(10).items_center()
      .child(icon)
      .child(div().flex_none().max_w(260).truncate().text_size(14).font_semibold().text_color(t.foreground).child(name))
      .child(div().min_w(0).flex_shrink(1).truncate().text_size(13.5).text_color(t.dim).child(tilde(k?.cwd, machine)))
      .when(Boolean(words) && words !== name, el => el.child(div().flex_none().max_w(320).h(26).px(12).flex().items_center().rounded(13)
        .bg(t.hover).text_size(13).text_color(t.muted).child(div().truncate().child(words))))
      .child(div().flex_1())
      .child(h_flex().w(18).flex_none().justify_center().child(this.mark(t, status, status === "done")))
      .child(this.button(t, "lilypad-peek-keep", "keep", home ? say.goTo() : say.keep(), keep, 16))
      .child(this.button(t, "lilypad-peek-close", "close", say.close(), close, 16));
  }

  // A space on another machine carries its name, as Kero marks a host's projects;
  // grey while that machine can't be reached.
  badge(t, machine, key) {
    const away = machines().find(m => m.name === machine)?.layout === "unavailable";
    const ink = away ? t.dim : t.blocked;
    return div().id(`lilypad-machine-${key}`).flex_none().h(19).px(6).flex().items_center().rounded(5)
      .bg(ink + "26").text_size(12).font_semibold().text_color(ink)
      .tooltip(away ? `${machine}: ${say.away()}` : machine)
      .child(machine);
  }

  // Another machine with no space yet: its name, and a click starts one in its home.
  spare(t, m, first) {
    const go = ready(m);
    const note = go ? say.noSpaces() : m.layout === "loading" ? say.connecting() : say.away();
    return h_flex().id(`lilypad-spare-${m.name}`).h(28).flex_none().px(12).mt(first ? 0 : 18).gap(8).items_center()
      .rounded(7).text_size(13).cursor_default()
      .when(go, el => el.cursor_pointer().hover(s => s.bg(t.hover)).tooltip(say.spaceOn(m.name))
        .on_click(() => run("space.new", { machine: m.name })))
      .child(this.badge(t, m.name, `spare-${m.name}`))
      .child(div().min_w(0).truncate().text_color(t.dim).child(note))
      .child(div().flex_1())
      .when(go, el => el.child(svg(ICON("plus")).size(15).flex_none().text_color(t.dim)));
  }

  heading(t, space, sessions, first) {
    const name = space.name === "~" ? say.home : space.name;
    const rows = sessions.length;
    const waiting = sessions.filter(s => s.state === "blocked").length;
    return h_flex().id(`lilypad-space-${space.id}`).h(25).flex_none().px(12).mt(first ? 0 : 20).mb(4).gap(8).items_center()
      .text_size(13).cursor_default()
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "space", target: { id: space.id } } });
      })
      .on_click(e => { if (e.click_count === 2) run("space.rename", { id: space.id }); })
      .child(div().min_w(0).truncate().font_semibold().text_color(t.muted).child(name))
      .when(Boolean(space.machine), el => el.child(this.badge(t, space.machine, space.id)))
      .child(div().flex_none().text_color(t.dim).child(String(rows)))
      .child(div().flex_1())
      .when(waiting > 0, el => el.child(div().flex_none().font_semibold().text_color(t.blocked).child(say.needs(waiting))));
  }

  list(t, cx) {
    const dark = Boolean(settings()?.dark);
    const sp = spaces();
    const ps = panes();
    const byPane = new Map(agents().map(a => [a.pane, a]));
    const helpersOf = helpersByTab(ps);
    const now = Date.now();
    const children = [];
    const places = [];
    sp.forEach((space, i) => {
      const tabs = (space.tabs ?? []).filter(c => !c.settled || c.active);
      const sessions = tabs.map(tab => this.session(space, tab, ps, byPane, helpersOf, now));
      for (const s of sessions) places.push({ machine: space.machine, cwd: s.cwd });
      children.push(this.heading(t, space, sessions, i === 0));
      for (const s of sessions) children.push(...this.row(t, dark, s, now));
    });
    const used = new Set(sp.map(s => s.machine));
    others().filter(m => !used.has(m.name))
      .forEach((m, i) => children.push(this.spare(t, m, sp.length === 0 && i === 0)));
    if (!checking()) {
      this.git.want(places, cx);
      learnHomes([...new Set(sp.map(s => s.machine).filter(Boolean))], cx);
    }
    // A drag ends with the button: released off the rows, or outside the window.
    const endDrag = cx => {
      if (!this.drag) return;
      if (this.drag.moving) this.dropped = Date.now();
      this.drag = null;
      cx.notify();
    };
    return v_flex().id("lilypad-list").size_full().min_h(0).px(10).pt(12).pb(12)
      .on_mouse_up("left", (_e, cx) => endDrag(cx))
      .on_window_mouse_move((e, cx) => { if (this.drag && e.pressed_button !== "left") endDrag(cx); })
      .overflow_y_scrollbar().mode?.("hover")
      .children(children);
  }

  render(cx) {
    const t = theme();
    switch (this.part) {
      case "top": return this.top(t);
      case "bar": return this.bar(t);
      case "foot": return this.foot(t);
      case "open": return this.menu(t);
      case "peek": return this.peekBar(t);
      default: return this.list(t, cx);
    }
  }
}
