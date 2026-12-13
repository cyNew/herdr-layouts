// Lilypad's sidebar, drawn after Kero's: each space is a project heading, each of its
// tabs a session row (what runs there, what it says or where it is, how long ago,
// its state), with the helpers its agents started (hc run) nested under it; a helper
// kept as a tab of its own drags back onto its agent's row to nest again. After them,
// a row for each other machine that has no space yet.
// Parts by props().part: "top" (window buttons, sidebar toggle, new tab), "list",
// "foot" (open, search, settings, counts), "bar" (the strip over the panes, which
// takes the toggle when the sidebar is hidden), "open" (the open button's menu,
// a popup: a folder here or on another machine), "browse" (the dialog that picks a folder
// on another machine) and "peek" (the bar over a helper's terminal in the peek dialog).
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, ScrollHandle } from "gpui-base";
import { agents, checking, closeOverlay, exec, hc, layout, machines, openOverlay, panes, pickFolder, props, run, settings, setShared, shared, spaces, terminals, theme, window } from "herdr";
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
  folderHere: () => zh() ? "本机上的文件夹…" : "Folder on this computer…",
  folderOn: m => zh() ? `${m} 上的文件夹…` : `Folder on ${m}…`,
  spaceOn: m => zh() ? `在 ${m} 的家目录新建空间` : `New space in ${m}'s home`,
  browseTitle: m => zh() ? `打开 ${m} 上的文件夹` : `Open a folder on ${m}`,
  typePath: () => zh() ? "输入路径，如 ~/code" : "Type a path, like ~/code",
  up: () => zh() ? "上一级" : "Up one level",
  reading: () => zh() ? "读取中…" : "Reading…",
  noFolders: () => zh() ? "这里没有子文件夹" : "No folders in here",
  noMatch: () => zh() ? "没有匹配的文件夹" : "No folder matches",
  missing: () => zh() ? "找不到这个文件夹" : "No such folder",
  cancel: () => zh() ? "取消" : "Cancel",
  hint: mod => zh() ? `↑↓ 选择 · ↩ 进入 · ${mod}↩ 打开` : `↑↓ select · ↩ go in · ${mod}↩ open`,
  search: () => zh() ? "搜索" : "Search",
  settings: () => zh() ? "设置" : "Settings",
  noSpaces: () => zh() ? "还没有空间" : "No spaces yet",
  connecting: () => zh() ? "连接中…" : "Connecting…",
  away: () => zh() ? "无法连接" : "Not reachable",
  showHelpers: () => zh() ? "展开子 agent" : "Show helpers",
  keep: () => zh() ? "保留为标签页" : "Keep as a tab",
  tuckHere: () => zh() ? "松开放回这里" : "Drop to tuck it in",
  moveHere: () => zh() ? "松开移到这里" : "Drop to move here",
  goTo: () => zh() ? "前往它的窗格" : "Go to its pane",
  close: () => zh() ? "关闭" : "Close",
  hideHelpers: () => zh() ? "收起子 agent" : "Hide helpers",
  collapse: () => zh() ? "收起" : "Collapse",
  expand: () => zh() ? "展开" : "Expand",
  newTabIn: n => zh() ? `在 ${n} 新建标签页` : `New tab in ${n}`,
  reopen: n => zh() ? `在 ${n} 新建标签页` : `New tab in ${n}`,
  reopenKept: () => zh() ? "重新打开" : "Open again",
  forget: () => zh() ? "从列表移除" : "Remove from the list",
  closeTab: () => zh() ? "关闭标签页" : "Close tab",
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

// A folder on another machine: the system's picker sees only this one, so a dialog of our own
// asks that machine. Its field holds a path; the list, the folders in the part before the last
// "/", those starting with what follows it first (hidden ones once that starts with ".").
function browseOn(machine) {
  openOverlay({ mod: "lilypad-side", kind: "dialog", width: 560, height: 460, props: { part: "browse", machine } });
}

// Lists a folder, "~" and "~/…" meaning that machine's home: its full path, the home, then
// "g name" (a git checkout) or "d name" for each folder in it. Exits 3 when it isn't one.
const LIST = [
  'case $1 in "~") d=$HOME ;; "~/"*) d=$HOME/${1#"~/"} ;; *) d=$1 ;; esac',
  'cd -- "$d" 2>/dev/null || exit 3',
  'pwd; printf "%s\\n" "$HOME"',
  'for f in * .[!.]* ..?*; do [ -d "$f" ] || continue',
  '  if [ -e "$f/.git" ]; then printf "g %s\\n" "$f"; else printf "d %s\\n" "$f"; fi; done',
].join("\n");

const parentOf = path => path.replace(/\/[^/]*$/, "") || "/";
const childOf = (path, name) => (path === "/" ? "" : path) + "/" + name;

// Closing a tab ends its terminals, but herdr-core keeps each one's record ("finished") until
// `hc rm`. Two ways the list clears them, for tabs Herdr showed and that are gone now:
// - As it happens: it notes which tab every live terminal belongs to (its own herdr.tab label, or
//   the nearest ancestor's for a helper), and once one has ended with its tab gone, removes it.
// - Now and then (20 s after start, then every 5 minutes): the finished records whose herdr.tab
//   names a Herdr tab ("tb" and 32 hex) that no space has, catching tabs closed while Herdr was
//   away. Other apps on the same core label their own ids ("hb-…", kero.*): those are never touched.
// A terminal that ends in a tab still open (an exited shell, a finished helper whose result an
// agent may still read) stays, and so does everything on a machine whose line isn't ready.
// `hc rm` refuses a terminal still running, so a mistaken guess removes nothing.
// Panes that are only shells at their prompt (a mod pane runs nothing), with no helper running.
const idleShells = (mine, helpers) => helpers.length === 0 && mine.every(p => !p.terminal || p.program?.shell);

// The machine a space id belongs to: "macmini/sp…" is macmini's, a bare id this computer's.
const spaceMachine = id => id.includes("/") ? id.split("/")[0] : null;
const machineOf = address => address.includes("/") ? address.split("/")[0] : null;
const tabOwners = new Map(); // address -> { tab, goneAt }
const HERDR_TAB = /^tb[0-9a-f]{32}$/;
let scanAt = Date.now() + 20000;

const qualify = (machine, id) => machine ? `${machine}/${id}` : id;
const shownTabs = () => new Set(spaces().flatMap(s => (s.tabs ?? []).map(c => c.id)));
// This computer's line too: while its core restarts, its spaces and terminals vanish together.
const lineUp = m => {
  const line = machines().find(x => (x.name ?? null) === m);
  return line ? line.layout === "ready" : !m;
};

async function remove(address, cx) {
  for (let i = 0; i < 3; i++) {
    const r = await hc(["rm", address]).catch(() => null);
    if (r?.code === 0 || /not.?found|no such/i.test(r?.stdout + r?.stderr)) return;
    await cx.sleep(2000);
  }
}

function sweep(cx) {
  const live = new Map(terminals().filter(k => k.state === "live").map(k => [k.address, k]));
  const tabs = shownTabs();
  const tabOf = k => {
    for (let x = k, hops = 0; x && hops < 64; x = live.get(x.parent), hops++) {
      const label = x.labels?.["herdr.tab"];
      if (label) return qualify(machineOf(x.address), label);
    }
    return null;
  };
  for (const k of live.values()) {
    const tab = tabOf(k);
    if (tab && tabs.has(tab)) tabOwners.set(k.address, { tab, goneAt: 0 }); // only tabs Herdr shows
  }
  const now = Date.now();
  for (const [address, owner] of tabOwners) {
    if (live.has(address) || !lineUp(machineOf(address))) continue;
    owner.goneAt ||= now;
    if (!tabs.has(owner.tab)) {
      tabOwners.delete(address);
      cx.spawn(cx => remove(address, cx));
    } else if (now - owner.goneAt > 15000) tabOwners.delete(address); // ended in a tab still open
  }
  if (now >= scanAt) {
    scanAt = now + 300000;
    cx.spawn(async cx => {
      const r = await hc(["ls", "--all", "--json"]).catch(() => null);
      if (r?.code !== 0) { scanAt = Date.now() + 30000; return; }
      let done = [];
      try { done = (JSON.parse(r.stdout).terminals ?? []).filter(k => k.state === "finished"); } catch { return; }
      for (const k of done) {
        const machine = machineOf(k.address);
        if (!lineUp(machine)) continue;
        const g = await hc(["get", k.address, "--json"]).catch(() => null);
        if (g?.code !== 0) continue;
        let labels = {};
        try { labels = JSON.parse(g.stdout).labels ?? {}; } catch { continue; }
        const label = labels["herdr.tab"];
        if (!HERDR_TAB.test(label ?? "") || Object.keys(labels).some(key => key.startsWith("kero."))) continue;
        if (!lineUp(machine) || shownTabs().has(qualify(machine, label))) continue;
        await remove(k.address, cx);
      }
    });
  }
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

// The popups' rows and height (two 5px edges, one 9px line), as Herdr's own context menu.
const MENU_ROW = 31;
const MENU_HEIGHT = rows => 10 + MENU_ROW * rows + 9;

const startKept = k => run("space.new", { name: k.name, ...(k.folder ? { folder: k.folder } : {}), machine: k.machine ?? "" });

const tabState = (tab, helpers) =>
  mostUrgent([tab.status, ...helpers.map(h => h.status === "done" ? "idle" : h.status)]);

export default class LilypadSide extends View {
  init(_p, cx) {
    this.part = props()?.part ?? "list";
    this.git = new Git();
    this.firstSeen = new Map(); // tab -> when this window first showed it
    this.lastFocus = new Map(); // tab -> the pane last focused in it
    this.doing = new Map(); // agent terminal -> the last thing it said it was doing
    this.open = new Set(JSON.parse(localStorage.getItem("open") ?? "[]")); // tabs showing their panes
    this.folded = new Set(JSON.parse(localStorage.getItem("helpers.folded") ?? "[]")); // tabs hiding their helpers
    this.collapsed = new Set(JSON.parse(localStorage.getItem("spaces.collapsed") ?? "[]")); // spaces hiding their tabs
    this.overSpace = null; // the space heading under the pointer
    // Spaces whose last tab closed: Herdr closes a space with its last tab, so the list keeps the
    // project itself ({ id, name, folder, machine }) until a + opens it again or × drops it.
    this.kept = JSON.parse(localStorage.getItem("spaces.kept") ?? "[]");
    this.known = new Map(); // id -> the space as last seen: { name, folder, machine, tabs }
    // The list's own order of projects, live and kept, whatever machine they are on: Herdr keeps
    // each machine's spaces in that machine's core, so it can only order them within it.
    this.order = JSON.parse(localStorage.getItem("spaces.order") ?? "[]");
    this.reopening = null; // a kept project being opened again: { folder, machine, index, at }
    this.picked = shared("lilypad.pick"); // the last folder request the footer took (shared is kept)
    this.keptAsk = shared("lilypad.kept"); // the last ask of a kept project's menu the list took
    if (this.part === "browse" && !checking()) this.initBrowse(cx);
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
    const height = MENU_HEIGHT(n + 1);
    const e = this.anchor;
    const at = e?.local_position
      ? { x: e.position.x - e.local_position.x, y: Math.max(8, e.position.y - e.local_position.y - height - 6) }
      : "pointer";
    openOverlay({ mod: "lilypad-side", kind: "popup", width: 264, height, at, props: { part: "open" } });
  }

  menu(t) {
    const overlay = props()?.overlay;
    const item = this.menuItem(t, overlay);
    return this.menuBox(t)
      .child(item("lilypad-open-here", "folder", say.folderHere(), () => setShared("lilypad.pick", Date.now()), false))
      .child(this.menuLine(t))
      .children(others().map(m => item(`lilypad-open-${m.name}`, "server",
        ready(m) ? say.folderOn(m.name) : `${m.name} · ${m.layout === "loading" ? say.connecting() : say.away()}`,
        () => browseOn(m.name), !ready(m))));
  }

  // A kept project's right-click menu. It asks the list through shared state, which owns them.
  keptMenu(t) {
    const { overlay, kept: k, go } = props() ?? {};
    const item = this.menuItem(t, overlay);
    const ask = action => () => setShared("lilypad.kept", { action, id: k?.id, at: Date.now() });
    return this.menuBox(t)
      .child(item("lilypad-kept-open", "plus", say.reopenKept(), () => { startKept(k); ask("open")(); }, !go))
      .child(this.menuLine(t))
      .child(item("lilypad-kept-forget", "close", say.forget(), ask("forget"), false));
  }

  // The popups' items, drawn as Herdr's own context menu draws them. The action runs before the
  // popup closes: closing it ends this copy of the mod.
  menuItem(t, overlay) {
    return (id, icon, label, action, off) => h_flex().id(id).h(MENU_ROW).flex_none().px(8).gap(9).items_center()
      .rounded(7).text_color(off ? t.dim : t.foreground)
      .when(!off, el => el.cursor_pointer().hover(s => s.bg(t.hover))
        .on_click(() => { action(); closeOverlay(overlay); }))
      .child(svg(ICON(icon)).size(14).flex_none().text_color(off ? t.dim : t.muted))
      .child(div().flex_1().min_w(0).truncate().child(label));
  }

  menuBox(t) {
    return v_flex().size_full().p(5).bg(t.popover).text_size(12.8);
  }

  menuLine(t) {
    return div().h(1).flex_none().mx(7).my(4).bg(t.border);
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
    // The row speaks for the pane chosen in its tab (the last one focused there, remembered
    // while the tab is in the background); with none known, the most urgent.
    const focused = mine.find(p => p.focused);
    if (focused) this.lastFocus.set(tab.id, focused.pane);
    const lead = mine.find(p => p.pane === this.lastFocus.get(tab.id))
      ?? [...mine].sort((a, b) => (rank[b.status] ?? 0) - (rank[a.status] ?? 0))[0];
    const agent = lead && byPane.get(lead.pane);
    const program = lead?.program;
    const cwd = lead?.cwd ?? space.folder ?? null;
    // An agent's title is its session's (Claude Code: what the conversation is about), and
    // names the row; its latest report says what it is doing now.
    const words = agent ? said(agent.title) : "";
    const title = words && words !== program?.name ? words : "";
    let name = tab.name;
    if (!tab.named) {
      if (lead?.name) name = lead.name;
      else if (title) name = title;
      else if (program && !program.shell) name = program.name;
      else if (cwd) name = base(cwd, space.machine);
    }
    const report = lead?.terminal ? terminals().find(k => k.address === lead.terminal)?.report : null;
    // Between reports (thinking, some tools) msg is empty: the last one stays until it is idle.
    let doing = typeof report?.msg === "string" ? report.msg.trim() : "";
    if (lead?.terminal) {
      if (!agent || lead.status === "idle") this.doing.delete(lead.terminal);
      else if (doing) this.doing.set(lead.terminal, doing);
      else doing = this.doing.get(lead.terminal) ?? "";
    }
    let sub = null, subTone = "dim";
    if (agent && lead.status !== "idle" && doing && doing !== name) {
      sub = doing; subTone = "muted";
    } else if (agent && lead.status !== "idle" && title && title !== name) {
      sub = title; subTone = "muted";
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

  // A pane row's icon, 15px: the program's own (an agent's, or any the program table has),
  // else the terminal glyph.
  paneIcon(t, program) {
    if (program?.icon) {
      return program.tint ? svg(program.icon).size(15).flex_none().text_color(t.muted)
        : image(program.icon).size(15).flex_none();
    }
    return svg(ICON("term")).size(15).flex_none().text_color(t.dim);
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
    const dragged = drag?.kind === "tab" && drag.tab === tab.id;
    // A row a dragged tab can land on: its agent's row (tuck back in), lit from the start, or
    // another tab of its space (take its place), lit while the pointer is on it.
    const tuck = drag?.kind === "tab" && drag.parentTab === tab.id;
    const place = drag?.kind === "tab" && drag.over === tab.id && drag.mode === "move";
    const target = tuck || place;
    const over = drag?.kind === "tab" && drag.over === tab.id;
    const closing = this.overTab === tab.id && !drag;
    const head = h_flex().w_full().min_w(0).h(20).gap(8).items_center()
      .child(div().id(`lilypad-name-${tab.id}`).min_w(0).flex_shrink(1).truncate().text_size(13.5).text_color(t.foreground)
        .when(attention, el => el.font_semibold()).tooltip(s.name).child(s.name))
      .when(s.mine.length > 1, el => el.child(h_flex().id(`lilypad-panes-${tab.id}`).flex_none().h(18).px(3).gap(2).items_center().rounded(4)
        .text_size(12.5).text_color(t.dim).cursor_pointer().hover(st => st.text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { cx.stop_propagation(); this.toggleOpen(tab.id, cx); })
        .child(String(s.mine.length))
        .child(svg(ICON(open ? "chevron-down" : "chevron-right")).size(11))))
      .when(s.helpers.length > 0, el => el.child(this.helperChip(t, tab.id, s.helpers, folded)))
      .child(div().flex_1())
      .when(target, el => el.child(div().flex_none().text_size(12.5).font_semibold().text_color(t.accent).child(tuck ? say.tuckHere() : say.moveHere())))
      .when(!target, el => el.child(div().flex_none().text_size(12.5).text_color(t.dim).child(say.ago(now - s.since))))
      // Under the pointer the state gives way to × (close the tab).
      .child(h_flex().w(18).flex_none().justify_center()
        .when(!closing, el => el.child(this.mark(t, s.state, attention)))
        .when(closing, el => el.child(this.small(t, `lilypad-close-${tab.id}`, "close", 13, say.closeTab(),
          // On a row that keeps its own hover fill: a fill that stands out on it.
          // A tab that only holds shells at their prompt (no program, no helper running) closes
          // without asking, its project's last tab too.
          () => run("tab.close", { id: tab.id, ...(idleShells(s.mine, s.helpers) ? { confirmed: true } : {}) }),
          20, dark ? "#ffffff24" : "#00000012"))));
    const card = h_flex().id(`lilypad-tab-${tab.id}`).w_full().h(49).flex_none().pl(12).pr(10).gap(9).items_center()
      .rounded(8).border_1()
      .on_hover((hovered, cx) => {
        if (hovered) this.overTab = tab.id;
        else if (this.overTab === tab.id) this.overTab = null;
        cx.notify();
      })
      .border_color(target ? t.accent + (over ? "" : "80") : shown ? (dark ? "#4a4c59" : t.border) : "#00000000")
      .when(shown, el => el.bg(t.selected).shadow_xs())
      .when(over, el => el.bg(t.accent + "1f"))
      .when(!shown && !target, el => el.hover(st => st.bg(dark ? "#ffffff0a" : "#ffffff80")))
      .when(dragged, el => el.opacity(0.5))
      .cursor_pointer()
      // Dragged onto another tab of its space, a tab moves before or after it; a kept helper
      // (s.park) dragged onto its agent's row tucks back under it instead.
      .on_mouse_down("left", e => {
        this.drag = { ...(s.park ?? {}), kind: "tab", tab: tab.id, space: space.id, x: e.position.x, y: e.position.y, moving: false, over: null };
      })
      .on_mouse_move((e, cx) => {
        const d = this.drag;
        if (!d) return;
        if (!d.moving && Math.hypot(e.position.x - d.x, e.position.y - d.y) > 4) { d.moving = true; cx.notify(); }
        let over = null, mode = null;
        if (d.moving && d.kind === "tab" && tab.id !== d.tab) {
          if (tab.id === d.parentTab) { over = tab.id; mode = "tuck"; }
          else if (d.space === space.id) { over = tab.id; mode = "move"; }
        }
        if (d.over !== over || d.mode !== mode) { d.over = over; d.mode = mode; cx.notify(); }
      })
      .on_mouse_up("left", (_e, cx) => {
        const d = this.drag;
        this.drag = null;
        if (!d?.moving) return;
        this.dropped = Date.now(); // the click that ends a drag selects nothing
        if (d.kind === "tab" && d.over === tab.id) {
          if (d.mode === "tuck") run("terminal.park", { terminal: d.terminal });
          else if (d.mode === "move") this.moveTab(d.tab, space.id, tab.id);
        }
        cx.notify();
      })
      .on_click((e, _cx) => {
        if (this.drag?.moving || Date.now() - (this.dropped ?? 0) < 400) return;
        if (e.click_count === 2) run("tab.rename", { id: tab.id }); else select();
      })
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "lilypad-menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: tab.id, space: space.id } } });
      })
      .child(this.rowIcon(t, s.program))
      .child(v_flex().flex_1().min_w(0).gap(0)
        .child(head)
        .child(div().h(18).min_w(0).truncate().text_size(12).text_color(t[s.subTone]).child(s.sub || " ")));
    // Folded, a helper that needs you still shows.
    const helpers = folded ? s.helpers.filter(h => h.status === "blocked") : s.helpers;
    return [card, ...helpers.map(h => this.helperRow(t, h, now)),
      ...(open ? s.mine.map(p => this.paneRow(t, dark, p, select, space.machine, shown && p.pane === s.lead?.pane)) : [])];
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

  // A pane of a tab with several, under its row; the one shown (the pane the row speaks for, in
  // the shown tab) is lit as the shown tab's row is.
  paneRow(t, dark, p, select, machine, chosen) {
    const words = p.program?.agent ? said(p.title) : "";
    const name = p.name || (words && words !== p.program?.name ? words : "") || p.program?.name || base(p.cwd, machine) || p.title;
    return h_flex().id(`lilypad-pane-${p.pane}`).w_full().h(28).flex_none().mt(3).pl(40).pr(10).gap(8).items_center().rounded(6)
      .border_1().border_color(chosen ? (dark ? "#4a4c59" : t.border) : "#00000000")
      .when(chosen, el => el.bg(t.selected).shadow_xs())
      .text_size(12.5).text_color(chosen ? t.foreground : t.muted).cursor_pointer()
      .when(!chosen, el => el.hover(st => st.bg(t.hover)))
      .on_click(() => { select(); run("pane.focus", { pane: p.pane }); })
      .child(this.paneIcon(t, p.program))
      .child(div().id(`lilypad-pane-name-${p.pane}`).flex_1().min_w(0).truncate().tooltip(name).child(name))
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

  toggleSpace(id, cx) {
    if (this.collapsed.has(id)) this.collapsed.delete(id); else this.collapsed.add(id);
    // Spaces gone since stay out of the list kept.
    const ids = new Set(spaces().map(s => s.id));
    for (const x of this.collapsed) if (!ids.has(x)) this.collapsed.delete(x);
    if (!checking()) localStorage.setItem("spaces.collapsed", JSON.stringify([...this.collapsed]));
    cx.notify();
  }

  // A row's small button. Under the pointer it alone is filled: the row's own fill steps aside
  // (this.overButton names it).
  small(t, id, icon, size, label, action, box = 22, fill = t.hover) {
    return h_flex().id(id).size(box).flex_none().items_center().justify_center()
      .rounded(6).text_color(t.dim).cursor_pointer().hover(st => st.bg(fill).text_color(t.foreground))
      .on_hover((hovered, cx) => {
        if (hovered) this.overButton = id;
        else if (this.overButton === id) this.overButton = null;
        cx.notify();
      })
      .tooltip(label).accessibility_label(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((e, cx) => { cx.stop_propagation(); action(cx); })
      .child(svg(ICON(icon)).size(size));
  }

  // Notes how each space looks, and when one whose last tab was its only one goes (its last tab
  // closed, not the whole space), keeps it as a project in the list. A space.close of a space
  // with one tab looks the same: × drops it. Nothing is concluded while its machine's line is down.
  keepClosed(sp) {
    let changed = false;
    const ids = new Set(sp.map(s => s.id));
    for (const s of sp) this.known.set(s.id, { name: s.name, folder: s.folder ?? null, machine: s.machine ?? null, tabs: (s.tabs ?? []).length });
    for (const [id, was] of this.known) {
      if (ids.has(id) || !lineUp(was.machine)) continue;
      this.known.delete(id);
      if (was.tabs !== 1 || this.kept.some(k => k.id === id)) continue;
      this.kept.push({ id, name: was.name, folder: was.folder, machine: was.machine });
      changed = true;
    }
    // A project opened again goes back to its place once its space shows up.
    const r = this.reopening;
    if (r) {
      const fresh = sp.findIndex(s => (s.machine ?? null) === r.machine && (s.folder ?? null) === r.folder && !r.before.has(s.id));
      if (fresh >= 0) {
        // It takes the kept project's place in the list, and Herdr's order follows.
        const at = this.order.indexOf(r.kept);
        if (at >= 0) { this.order.splice(at, 1, sp[fresh].id); this.saveOrder(); this.syncOrder(sp); }
        this.reopening = null;
      } else if (Date.now() - r.at > 15000) this.reopening = null;
    }
    if (changed && !checking()) localStorage.setItem("spaces.kept", JSON.stringify(this.kept));
  }

  saveOrder() {
    if (!checking()) localStorage.setItem("spaces.order", JSON.stringify(this.order));
  }

  // The list's order brought up to date: projects gone for good leave it (not those of a machine
  // out of reach, which come back), a new space goes after the one Herdr puts before it, and a
  // newly kept project stays where its space was.
  arrange(sp) {
    const live = sp.map(s => s.id);
    const kept = new Set(this.kept.map(k => k.id));
    const here = new Set([...live, ...kept]);
    let order = this.order.filter(id => here.has(id) || !lineUp(spaceMachine(id)));
    order = [...new Set(order)];
    live.forEach((id, i) => {
      if (order.includes(id)) return;
      const before = live.slice(0, i).reverse().find(x => order.includes(x));
      order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
    });
    for (const id of kept) if (!order.includes(id)) order.push(id);
    if (order.join() !== this.order.join()) { this.order = order; this.saveOrder(); }
    return order;
  }

  // A dropped project takes the place of the one it was dropped on (that one moves a step toward
  // where the dragged one was), on any machine.
  placeSpace(id, onto) {
    const from = this.order.indexOf(id), to = this.order.indexOf(onto);
    if (from < 0 || to < 0) return;
    this.order.splice(from, 1);
    this.order.splice(to, 0, id);
    this.saveOrder();
    this.syncOrder(spaces());
  }

  // Herdr's own order (the one space.next and the palette follow) kept to the list's, within each
  // machine. space.move takes the final place over every space, from 1.
  syncOrder(sp) {
    const now = sp.map(s => s.id);
    for (const machine of new Set(sp.map(s => s.machine ?? null))) {
      const block = now.filter(id => spaceMachine(id) === machine);
      const start = now.indexOf(block[0]);
      const want = this.order.filter(id => block.includes(id));
      want.forEach((id, j) => {
        if (now[start + j] === id) return;
        run("space.move", { id, index: start + j + 1 });
        now.splice(now.indexOf(id), 1);
        now.splice(start + j, 0, id);
      });
    }
  }

  // A dropped tab takes the place of the one it was dropped on, in its project. tab.move takes
  // the final place, from 1.

  moveTab(id, spaceId, onto) {
    const at = (spaces().find(s => s.id === spaceId)?.tabs ?? []).findIndex(c => c.id === onto);
    if (at >= 0) run("tab.move", { id, index: at + 1 });
  }

  dropKept(id, cx) {
    this.kept = this.kept.filter(k => k.id !== id);
    if (!checking()) localStorage.setItem("spaces.kept", JSON.stringify(this.kept));
    cx?.notify();
  }

  // Open a kept project again; the list moves it back to its place once it shows up. The
  // command runs from a click: the menu runs it itself, and asks the list (launch false) for the rest.
  reopen(k, cx, launch = true) {
    this.reopening = { kept: k.id, folder: k.folder, machine: k.machine, at: Date.now(), before: new Set(spaces().map(s => s.id)) };
    this.dropKept(k.id, cx);
    if (launch) startKept(k);
  }

  // What a kept project's menu asked: open it again, or drop it from the list.
  takeKeptAsk(cx) {
    const ask = shared("lilypad.kept");
    if (!ask || ask.at === this.keptAsk?.at || checking()) return;
    this.keptAsk = ask;
    const k = this.kept.find(x => x.id === ask.id);
    if (!k) return;
    if (ask.action === "open") this.reopen(k, cx, false); else this.dropKept(k.id, cx);
  }

  // A kept project: its heading as a space's, "0" tabs, and a + that opens it again; a right
  // click gives a menu to open it again or drop it.
  keptHeading(t, k, first) {
    const name = k.name === "~" ? say.home : k.name;
    const over = this.overSpace === k.id;
    const go = lineUp(k.machine) && (!k.machine || machines().some(m => m.name === k.machine && ready(m)));
    const drag = this.drag?.moving ? this.drag : null;
    const target = drag?.kind === "space" && drag.over === k.id;
    return [
      h_flex().id(`lilypad-kept-${k.id}`).h(25).flex_none().pl(12).pr(4).mt(first ? 0 : 20).mb(4).gap(8).items_center()
        .rounded(6).border_1().border_color(target ? t.accent : "#00000000").text_size(13).cursor_default()
        .when(over && !this.overButton && !drag, el => el.bg(t.hover))
        .when(target, el => el.bg(t.accent + "1f"))
        .when(drag?.kind === "space" && drag.space === k.id, el => el.opacity(0.5))
        .map(el => this.dragSpace(el, k.id))
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          openOverlay({ mod: "lilypad-side", kind: "popup", width: 200, height: MENU_HEIGHT(2), props: { part: "kept", kept: k, go } });
        })
        .on_hover((hovered, cx) => {
          if (hovered) this.overSpace = k.id;
          else if (this.overSpace === k.id) this.overSpace = null;
          cx.notify();
        })
        .child(div().min_w(0).truncate().font_semibold().text_color(t.muted).child(name))
        .when(Boolean(k.machine), el => el.child(this.badge(t, k.machine, `kept-${k.id}`)))
        .child(div().flex_none().text_color(t.dim).child("0"))
        .child(div().flex_1())
        .when(target, el => el.child(div().flex_none().text_size(12.5).font_semibold().text_color(t.accent).child(say.moveHere())))
        .when(over && go, el => el.child(this.small(t, `lilypad-kept-add-${k.id}`, "plus", 15, say.reopen(name), cx => this.reopen(k, cx)))),
    ];
  }

  // A project heading, live or kept, dragged onto another takes its place in the list.
  dragSpace(el, id) {
    return el
      .on_mouse_down("left", e => {
        this.drag = { kind: "space", space: id, x: e.position.x, y: e.position.y, moving: false, over: null };
      })
      .on_mouse_move((e, cx) => {
        const d = this.drag;
        if (!d) return;
        if (!d.moving && Math.hypot(e.position.x - d.x, e.position.y - d.y) > 4) { d.moving = true; cx.notify(); }
        const over = d.moving && d.kind === "space" && d.space !== id ? id : null;
        if (d.over !== over) { d.over = over; cx.notify(); }
      })
      .on_mouse_up("left", (_e, cx) => {
        const d = this.drag;
        this.drag = null;
        if (!d?.moving) return;
        this.dropped = Date.now();
        if (d.kind === "space" && d.over === id) this.placeSpace(d.space, id);
        cx.notify();
      });
  }

  // A space's heading: its name, machine, tab count and "need you". A click folds its tabs away or
  // shows them; under the pointer it shows a chevron for that (which stays while they are folded)
  // and a + for a new tab in it.
  heading(t, space, sessions, first) {
    const name = space.name === "~" ? say.home : space.name;
    const rows = sessions.length;
    const waiting = sessions.filter(s => s.state === "blocked").length;
    const over = this.overSpace === space.id;
    const folded = this.collapsed.has(space.id);
    const small = (id, icon, size, label, action) => this.small(t, id, icon, size, label, action);
    const drag = this.drag?.moving ? this.drag : null;
    const target = drag?.kind === "space" && drag.over === space.id;
    return h_flex().id(`lilypad-space-${space.id}`).h(25).flex_none().pl(12).pr(4).mt(first ? 0 : 20).mb(4).gap(8).items_center()
      .rounded(6).border_1().border_color(target ? t.accent : "#00000000").text_size(13).cursor_pointer()
      .when(over && !this.overButton && !drag, el => el.bg(t.hover))
      .when(target, el => el.bg(t.accent + "1f"))
      .when(drag?.kind === "space" && drag.space === space.id, el => el.opacity(0.5))
      .map(el => this.dragSpace(el, space.id))
      .on_hover((hovered, cx) => {
        if (hovered) this.overSpace = space.id;
        else if (this.overSpace === space.id) this.overSpace = null;
        cx.notify();
      })
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "lilypad-menu", kind: "popup", width: 200, props: { tab: "space", target: { id: space.id } } });
      })
      // A click anywhere on it folds or shows its tabs; a double click renames it (its second
      // click puts the fold back first).
      .on_click((e, cx) => {
        if (this.drag?.moving || Date.now() - (this.dropped ?? 0) < 400) return; // the click that ends a drag
        this.toggleSpace(space.id, cx);
        if (e.click_count === 2) run("space.rename", { id: space.id });
      })
      .child(div().min_w(0).truncate().font_semibold().text_color(t.muted).child(name))
      .when(Boolean(space.machine), el => el.child(this.badge(t, space.machine, space.id)))
      .child(div().flex_none().text_color(t.dim).child(String(rows)))
      .when(over || folded, el => el.child(div().ml(-6).child(small(`lilypad-fold-${space.id}`, folded ? "chevron-right" : "chevron-down", 12,
        folded ? say.expand() : say.collapse(), cx => this.toggleSpace(space.id, cx)))))
      .child(div().flex_1())
      .when(target, el => el.child(div().flex_none().text_size(12.5).font_semibold().text_color(t.accent).child(say.moveHere())))
      .when(waiting > 0 && !target, el => el.child(div().flex_none().font_semibold().text_color(t.blocked).child(say.needs(waiting))))
      .when(over && !drag, el => el.child(small(`lilypad-add-${space.id}`, "plus", 15, say.newTabIn(name), () => run("tab.new", { space: space.id }))));
  }

  list(t, cx) {
    if (!checking()) sweep(cx);
    const dark = Boolean(settings()?.dark);
    const sp = spaces();
    const ps = panes();
    const byPane = new Map(agents().map(a => [a.pane, a]));
    const helpersOf = helpersByTab(ps);
    const now = Date.now();
    const children = [];
    const places = [];
    if (!checking()) this.keepClosed(sp);
    this.takeKeptAsk(cx);
    // Live spaces and kept projects in the list's own order.
    const byId = new Map([...sp.map(space => [space.id, { space }]), ...this.kept.map(k => [k.id, { kept: k }])]);
    const items = this.arrange(sp).map(id => byId.get(id)).filter(Boolean);
    items.forEach((item, i) => {
      if (item.kept) return children.push(...this.keptHeading(t, item.kept, i === 0));
      const space = item.space;
      const tabs = (space.tabs ?? []).filter(c => !c.settled || c.active);
      const sessions = tabs.map(tab => this.session(space, tab, ps, byPane, helpersOf, now));
      for (const s of sessions) places.push({ machine: space.machine, cwd: s.cwd });
      children.push(this.heading(t, space, sessions, i === 0));
      if (!this.collapsed.has(space.id)) for (const s of sessions) children.push(...this.row(t, dark, s, now));
    });
    const used = new Set([...sp.map(s => s.machine), ...this.kept.map(k => k.machine)]);
    others().filter(m => !used.has(m.name))
      .forEach((m, i) => children.push(this.spare(t, m, items.length === 0 && i === 0)));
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

  // The remote folder dialog: what the field says, asked of the machine as it changes.
  initBrowse(cx) {
    this.machine = props()?.machine;
    this.handle = cx.focus_handle();
    this.scroller = ScrollHandle.new();
    this.input = InputState.new({ placeholder: say.typePath(), value: "~/" });
    this.asked = null; // the folder (as typed) last asked for
    this.dir = null; // its answer: { asked, path, home, entries } or { asked, missing }
    this.at = -1; // the selected row, -1: none (Enter opens the folder the field names)
    this.input.on("change", (_e, cx) => this.browse(cx));
    this.input.on("submit", (e, cx) => this.enter(Boolean(e?.secondary), cx));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    this.browse(cx);
  }

  // The field as { dir, rest }: the folder to list (as typed, "/"-ended) and the start of a name.
  field() {
    const v = this.input.value();
    if (v === "~") return { dir: "~/", rest: "" };
    const cut = v.lastIndexOf("/");
    return cut < 0 ? { dir: "~/", rest: v } : { dir: v.slice(0, cut + 1), rest: v.slice(cut + 1) };
  }

  browse(cx) {
    const { dir, rest } = this.field();
    this.at = rest ? 0 : -1;
    this.scroller.scroll_to_item(0);
    if (dir !== this.asked) {
      const ask = this.asked = dir;
      cx.spawn(async cx => {
        const r = await exec("sh", ["-c", LIST, "sh", ask], { on: this.machine, timeout: 10000 }).catch(() => null);
        if (ask !== this.asked) return;
        if (r?.code === 0) {
          const [path, home, ...lines] = r.stdout.split("\n");
          const entries = lines.filter(l => l.length > 2)
            .map(l => ({ name: l.slice(2), git: l[0] === "g" }))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
          this.dir = { asked: ask, path, home, entries };
        } else this.dir = { asked: ask, missing: true };
        cx.notify();
      });
    }
    cx.notify();
  }

  // What the list shows: up a level (with nothing typed), then the folders that fit.
  browseRows() {
    const d = this.dir;
    if (!d || d.missing || d.asked !== this.asked) return [];
    const q = this.field().rest.toLowerCase();
    const shown = d.entries.filter(e => q.startsWith(".") || !e.name.startsWith("."));
    const starts = shown.filter(e => e.name.toLowerCase().startsWith(q));
    const within = q ? shown.filter(e => !e.name.toLowerCase().startsWith(q) && e.name.toLowerCase().includes(q)) : [];
    return [...(q || d.path === "/" ? [] : [{ up: true }]), ...starts, ...within];
  }

  // The folder the field names, in full, when the machine said it is one.
  browseTarget() {
    const d = this.dir;
    if (!d || d.missing || d.asked !== this.asked) return null;
    const { rest } = this.field();
    if (!rest) return d.path;
    return d.entries.some(e => e.name === rest) ? childOf(d.path, rest) : null;
  }

  // Into a row's folder: the field reads "~/…" under the home, as typed paths do.
  descend(row, cx) {
    const d = this.dir;
    if (!row || !d?.path) return;
    const path = row.up ? parentOf(d.path) : childOf(d.path, row.name);
    const short = path === d.home ? "~" : d.home && path.startsWith(d.home + "/") ? "~" + path.slice(d.home.length) : path;
    const v = short === "/" ? "/" : short + "/";
    this.input.set_value(v);
    this.input.set_selected_range({ start: v.length, end: v.length });
    this.input.focus();
    this.browse(cx); // set_value may not tell the field's change handler
  }

  enter(open, cx) {
    const rows = this.browseRows();
    if (!open && this.at >= 0 && rows[this.at]) return this.descend(rows[this.at], cx);
    const folder = this.browseTarget();
    if (!folder) return cx?.notify();
    closeOverlay(props()?.overlay);
    run("space.new", { folder, machine: this.machine });
  }

  browser(t) {
    const rows = this.browseRows();
    const d = this.dir;
    const waiting = !d || d.asked !== this.asked;
    const target = this.browseTarget();
    const close = () => closeOverlay(props()?.overlay);
    const mod = window()?.platform === "macos" ? "⌘" : "Ctrl+";
    const row = (r, i) => h_flex().id(`lilypad-browse-${i}`).h(30).flex_none().px(10).gap(10).items_center().rounded(6)
      .text_size(13).cursor_pointer().text_color(r.up ? t.muted : t.foreground)
      .when(i === this.at, el => el.bg(t.hover)).hover(s => s.bg(t.hover))
      .on_click((_e, cx) => this.descend(r, cx))
      .child(svg(ICON(r.up ? "up" : "folder")).size(16).flex_none().text_color(t.muted))
      .child(div().flex_1().min_w(0).truncate().child(r.up ? say.up() : r.name))
      .when(Boolean(r.git), el => el.child(svg(ICON("branch")).size(14).flex_none().text_color(t.dim)));
    const note = waiting ? say.reading() : d.missing ? say.missing() : this.field().rest ? say.noMatch() : say.noFolders();
    const button = (id, label, primary, action) => h_flex().id(id).h(30).flex_none().px(14).items_center().rounded(7)
      .text_size(13).font_semibold()
      .when(primary, el => el.bg(action ? t.accent : t.hover).text_color(action ? t.background : t.dim))
      .when(!primary, el => el.text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)))
      .when(Boolean(action), el => el.cursor_pointer().on_click(() => action()))
      .child(label);
    return v_flex().id("lilypad-browse").track_focus(this.handle).size_full().p(16).gap(12)
      .on_key_down((e, cx) => {
        const n = this.browseRows().length;
        if (e.key === "escape") return close();
        if (e.key === "down" && n) this.at = Math.min(this.at + 1, n - 1);
        else if (e.key === "up") this.at = Math.max(this.at - 1, -1);
        else if (e.key === "tab" && this.browseRows()[Math.max(this.at, 0)]) this.descend(this.browseRows()[Math.max(this.at, 0)], cx);
        else return;
        if (this.at >= 0) this.scroller.scroll_to_item(this.at);
        cx.stop_propagation();
        cx.notify();
      })
      .child(h_flex().gap(10).items_center()
        .child(svg(ICON("server")).size(17).flex_none().text_color(t.muted))
        .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().text_color(t.foreground).child(say.browseTitle(this.machine)))
        .child(div().id("lilypad-browse-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground)).on_click(close).child("Esc")))
      .child(h_flex().h(36).flex_none().px(10).gap(8).items_center().rounded(8).border_1().border_color(t.accent)
        .child(Input.new(this.input).flex_1().h_full().text_size(13).text_color(t.foreground)))
      .child(rows.length
        ? v_flex().id("lilypad-browse-list").flex_1().min_h(0).track_scroll(this.scroller)
          .overflow_y_scrollbar().mode?.("hover")
          .children(rows.map(row))
        : div().flex_1().min_h(0).px(10).pt(8).text_size(13).text_color(t.dim).child(note))
      .child(h_flex().flex_none().gap(8).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(say.hint(mod)))
        .child(button("lilypad-browse-cancel", say.cancel(), false, close))
        .child(button("lilypad-browse-open", say.open(), true, target ? () => this.enter(true, null) : null)));
  }

  render(cx) {
    const t = theme();
    switch (this.part) {
      case "top": return this.top(t);
      case "bar": return this.bar(t);
      case "foot": return this.foot(t);
      case "open": return this.menu(t);
      case "kept": return this.keptMenu(t);
      case "peek": return this.peekBar(t);
      case "browse": return this.browser(t);
      default: return this.list(t, cx);
    }
  }
}
