// Lilypad's pane header, drawn after Kero's: what runs in the pane and where; with
// several panes, its state and branch; what its agent says; split and close on the
// focused pane and the one under the pointer (zoom too beside other panes); on a
// helper kept as a tab, a button that tucks it back under its agent. The right-panel
// toggle sits at the end.
import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, home, layout, panes, props, run, shared, spaces, terminals, theme } from "herdr";

const ICON = name => `mods/lilypad-side/icons/${name}.svg`;
// Words follow the language the sidebar learned (shared "lilypad.lang").
const zh = () => shared("lilypad.lang") === "zh";

// A pane on another machine has a "machine/" id; its home is the one the sidebar
// learned there (shared "lilypad.homes").
const machineOf = pane => pane?.includes("/") ? pane.split("/")[0] : null;
const homeOf = machine => machine ? shared("lilypad.homes")?.[machine] ?? null : home();
const tilde = (path, machine) => {
  if (!path) return "";
  const h = homeOf(machine);
  if (!h) return path;
  return path === h ? "~" : path.startsWith(h + "/") ? "~" + path.slice(h.length) : path;
};
const base = (path, machine) => !path ? "" : path === homeOf(machine) ? "~" : path.replace(/\/+$/, "").split("/").pop() || path;
// What an agent says in its title, without the spinner glyphs some put in front;
// a bare terminal address ("t6d") says nothing.
const said = s => {
  const words = (s ?? "").replace(/^(?:[^\p{L}\p{N}\p{Ps}\p{Pi}]|\p{Emoji_Presentation})+/u, "").trim();
  return /^(?:[\w.-]+\/)?t[0-9a-z]+$/i.test(words) ? "" : words;
};
const findNode = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
};

// On a program's own background (a full-screen editor), ink that reads on it.
function programInk(t, background) {
  const rgb = [1, 3, 5].map(i => parseInt(background.slice(i, i + 2), 16));
  const lin = c => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const light = 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ink = (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? 0 : 255;
  const mix = w => "#" + rgb.map(c => Math.round(c + (ink - c) * w).toString(16).padStart(2, "0")).join("");
  return { ...t, foreground: mix(0.9), muted: mix(0.62), dim: mix(0.45), hover: mix(0.1), working: mix(0.9) };
}

export default class LilypadPane extends View {
  init() { this.hovered = false; }

  button(t, id, icon, label, action) {
    return h_flex().id(id).size(28).flex_none().items_center().justify_center().rounded(7)
      .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
      .tooltip(label).accessibility_label(label)
      .on_click((_e, cx) => { cx.stop_propagation(); action(); })
      .child(svg(ICON(icon)).size(17));
  }

  render() {
    const pane = props()?.pane;
    const all = panes();
    const p = all.find(x => x.pane === pane);
    if (!p) return div();
    const base_t = theme();
    // A program on the terminal's own background keeps the theme's ink.
    const own_bg = p.program_background && p.program_background.toLowerCase() !== base_t.background?.toLowerCase();
    const t = own_bg ? programInk(base_t, p.program_background) : base_t;
    const siblings = all.filter(x => x.tab === p.tab);
    const alone = siblings.length === 1 || p.zoomed;
    const tab = spaces().flatMap(s => s.tabs ?? []).find(c => c.id === p.tab);
    const program = p.program;
    // Alone, the pane stands for its tab and shows the session's name, as the sidebar
    // does; beside others, it shows what runs in it.
    const machine = machineOf(pane);
    const session = tab?.named ? tab.name : p.name || (program && !program.shell ? program.name : base(p.cwd, machine));
    const name = (alone ? session : p.name || program?.name) || base(p.cwd, machine) || p.title || "terminal";
    const agent = agents().find(a => a.pane === pane);
    const words = agent && p.status && p.status !== "idle" ? said(agent.title) : "";
    const panelHidden = Boolean(findNode(layout(), "panel")?.hidden);
    const toggle = panelHidden && (alone || p.focused);
    // Split and close sit on the focused pane and the one under the pointer, a lone pane too;
    // zoom only beside other panes.
    const tools = p.focused || this.hovered;
    // A helper kept as a tab of its own, whose agent shows in another tab, can go back under it.
    const own = alone && p.terminal ? terminals().find(k => k.address === p.terminal) : null;
    const parent = own?.parent ? all.find(x => x.terminal === own.parent && x.tab !== p.tab) : null;
    const parentName = parent ? parent.name || parent.program?.name || "agent" : "";
    const lead = p.status === "working" ? svg(ICON("spinner")).size(16).flex_none().text_color(t.working).spin(1000)
      : p.status === "blocked" ? svg(ICON("target")).size(16).flex_none().text_color(t.blocked)
      : program?.agent && program.icon ? (program.tint ? svg(program.icon).size(17).flex_none().text_color(t.muted) : image(program.icon).size(17).flex_none())
      : svg(ICON("term")).size(18).flex_none().text_color(t.dim);
    return h_flex().id(`lilypad-pane-${pane}`).size_full().pl(15).pr(10).gap(10).items_center()
      .when(!p.program_background, el => el.bg(t.background))
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(!alone, el => el.child(lead))
      .child(div().flex_none().max_w(280).truncate().text_size(14).font_semibold()
        .text_color(alone || p.focused ? t.foreground : t.muted).child(name))
      .child(div().min_w(0).flex_shrink(1).truncate().text_size(13.5).text_color(t.dim).child(tilde(p.cwd, machine)))
      .when(!alone && Boolean(p.branch), el => el.child(h_flex().flex_none().max_w(160).gap(4).items_center().text_size(13).text_color(t.dim)
        .child(svg(ICON("branch")).size(14).flex_none()).child(div().truncate().child(p.branch))))
      .when(Boolean(words), el => el.child(div().flex_none().max_w(260).h(26).px(12).flex().items_center().rounded(13)
        .bg(t.hover).text_size(13).text_color(t.muted).child(div().truncate().child(words))))
      .child(div().flex_1())
      .when(p.zoomed, el => el.child(this.button(t, `lilypad-unzoom-${pane}`, "collapse", zh() ? "显示全部窗格" : "Show all panes", () => run("pane.zoom", { pane }))))
      .when(tools && !p.zoomed, el => el
        .child(this.button(t, `lilypad-split-r-${pane}`, "split-right", zh() ? "向右拆分" : "Split right", () => run("pane.split", { direction: "right", pane })))
        .child(this.button(t, `lilypad-split-d-${pane}`, "split-down", zh() ? "向下拆分" : "Split down", () => run("pane.split", { direction: "down", pane })))
        .when(!alone, el => el.child(this.button(t, `lilypad-zoom-${pane}`, "expand", zh() ? "放大窗格" : "Zoom pane", () => run("pane.zoom", { pane }))))
        .child(this.button(t, `lilypad-close-${pane}`, "close", zh() ? "关闭窗格" : "Close pane", () => run("pane.close", { pane }))))
      .when(tools && Boolean(parent), el => el.child(this.button(t, `lilypad-tuck-${pane}`, "tuck",
        zh() ? `放回 ${parentName} 下面` : `Tuck back under ${parentName}`, () => run("terminal.park", { terminal: p.terminal }))))
      .when(toggle, el => el.child(this.button(t, `lilypad-panel-${pane}`, "panel-right", zh() ? "显示改动和文件" : "Show changes and files", () => run("layout.show", { id: "panel" }))));
  }
}
