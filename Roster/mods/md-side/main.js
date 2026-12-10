import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, checking, home, keys, layout, openOverlay, props, run, spaces, theme, updates, window } from "herdr";
import { AgentList, groupedBySpace, LINE, LINE_HOVER, FILL } from "./agents.js";
import { SidebarMenu, formatShortcut, icon } from "./menus.js";
import { SpaceList } from "./spaces.js";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, sidebarMode, rememberWidth, toggleSidebar } from "./sidebar.js";
const ink = (a) => theme().foreground + a, acc = (a = "") => theme().accent + a; // light/dark-safe overlays

// Small caps: gpui has no letter-spacing, so hair spaces sit between the letters.
const caps = s => [...s.toUpperCase()].join("\u200a");

export default class SheetSide extends View {
  init(_props, cx) {
    const options = props();
    if (options?.menu) { this.menu = new SidebarMenu(options, cx); return; }
    this.part = options?.part ?? "spaces";
    const persist = !checking();
    if (this.part === "spaces") {
      this.spaces = new SpaceList(cx, persist);
      this.scroll = ScrollHandle.new();
    } else if (this.part === "agents") {
      this.agents = new AgentList(cx, persist);
    }
  }

  button(t, id, glyph, label, action) {
    return h_flex().id(id).size(26).flex_none().items_center().justify_center().rounded(7)
      .text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().tooltip(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(icon(glyph, 15));
  }

  search(t, mac, width) {
    const hint = formatShortcut(keys().find(k => k.section === "global" && k.action === "app.palette")?.keys, mac);
    return h_flex().id("sheet-search").h(30).flex_1().min_w(0).items_center().px(9).gap(8).rounded(8)
      .bg(FILL()).border(1).border_color(LINE()).text_color(t.dim)
      .hover(s => s.border_color(LINE_HOVER()).text_color(t.muted)).cursor_pointer()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.palette"))
      .child(icon("search", 13))
      .child(div().flex_1().min_w(0).truncate().text_size(12).child("Search spaces, agents\u2026"))
      .when(Boolean(hint) && width >= 200, el => el.child(div().flex_none().px(5).h(18).flex().items_center().rounded(4)
        .bg(FILL()).border(1).border_color(LINE()).text_size(10.5).child(hint)));
  }

  top(t, narrow, mac, width) {
    const label = narrow ? "Expand sidebar" : sidebarMode() === "hide" ? "Hide sidebar" : "Fold sidebar";
    const toggle = this.button(t, "sheet-sidebar-toggle", "sidebar", label,
      toggleSidebar);
    const hasLights = mac && !window()?.fullscreen;
    if (narrow) {
      // The bottom expand button stays clear of the native title bar at any zoom.
      const rail = h_flex().size_full().justify_center();
      return hasLights && window()?.titlebar === "none" ? rail : rail.pt(11).items_center().child(toggle);
    }

    // The window buttons take this row's left side, so the search field sits under them.
    // pt(11): the row's middle meets the tab labels' (46 - 35/2), one line across the top.
    if (hasLights) return h_flex().size_full().pt(11).pr(8).items_center().justify_end().child(toggle);
    return h_flex().size_full().pt(11).pl(10).pr(8).gap(3).items_center().child(this.search(t, mac, width)).child(toggle);
  }

  // "Agents 12": the window has no status row to count them. Grouped by space, no
  // "Needs you" group says how many need you, so the heading does.
  agentsTitle(t) {
    const list = agents();
    const needs = groupedBySpace() ? list.filter(a => a.status === "blocked").length : 0;
    return h_flex().gap(6).items_center().child(caps("Agents"))
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
  }

  heading(t, title) {
    return h_flex().h(30).flex_none().px(8).items_center().justify_between()
      .text_size(10.5).font_semibold().text_color(t.dim).child(typeof title === "string" ? caps(title) : title);
  }

  // The attention inbox: agents that need you (blocked) or finished unseen (done), from OSC 7501.
  inbox(t, narrow) {
    const waiting = agents().filter(a => a.status === "blocked" || a.status === "done");
    const blocked = waiting.some(a => a.status === "blocked");
    const first = waiting.find(a => a.status === "blocked") ?? waiting[0];
    const badge = h_flex().h(18).min_w(18).px(6).flex_none().items_center().justify_center().rounded_full()
      .bg(blocked ? t.blocked : t.accent).text_color(blocked ? "#0b0c10" : t.accent_foreground).text_size(10.5).font_bold().child(String(waiting.length));
    const go = () => first ? run("pane.focus", { pane: first.pane }) : null;
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(h_flex().id("md-inbox-rail").relative().size(28).items_center().justify_center().rounded(8)
        .text_color(waiting.length ? t.accent : t.dim).hover(s => s.bg(t.hover)).tooltip("Attention inbox")
        .on_click(go).child(icon("bell", 15)));
    return h_flex().size_full().px(8).items_center()
      .child(h_flex().id("md-inbox").h(32).flex_1().min_w(0).px(9).gap(8).items_center().rounded(8)
        .when(waiting.length > 0, el => el.bg(t.accent + "0f").border(1).border_color(t.accent + "33"))
        .when(waiting.length === 0, el => el.border(1).border_color("#00000000"))
        .text_size(12.5).text_color(waiting.length ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).cursor_pointer().on_click(go)
        .tooltip(first ? `Go to ${first.space_name} \u00b7 ${first.tab_name}` : "Nothing needs you")
        .child(div().text_color(waiting.length ? acc() : t.dim).child(icon("bell", 14)))
        .child(div().flex_1().min_w(0).truncate().child("Attention Inbox"))
        .child(div().flex_none().text_size(10).text_color(t.dim).child("OSC 7501"))
        .when(waiting.length > 0, el => el.child(badge)));
  }

  footer(t, narrow) {
    const machine = spaces().find(s => s.active)?.machine ?? null;
    const label = machine ?? "This computer";
    const openMachines = () => openOverlay({ mod: "md-side", kind: "popup", width: 220, height: 320,
      props: { menu: "machines" } });
    const { app, mode } = updates();
    const settings = this.button(t, "sheet-settings", "settings", "Settings", () => run("app.settings"))
      .relative().when(Boolean(app.ready || (app.available && !(mode === "auto" && app.downloading))), el => el.child(div().absolute().top(3).right(3).size(5).rounded_full().bg(t.accent)));
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(this.button(t, "sheet-machines", machine ? "server" : "monitor", label, openMachines).w(22))
      .child(settings.w(22));

    // Profile bar: who and where, with a live status dot (cyan while an agent works).
    const user = (home() ?? "").split(/[\\/]/).filter(Boolean).at(-1) || "you";
    const list = agents();
    const busy = list.some(a => a.status === "working");
    const status = list.some(a => a.status === "blocked") ? ["needs you", t.blocked] : busy ? ["agents running", t.working] : ["online", t.done];
    return h_flex().size_full().px(8).items_center().justify_between().border_t(1).border_color(LINE())
      .child(h_flex().id("sheet-machines").h(38).flex_1().min_w(0).px(6).gap(9).items_center().rounded(8)
        .hover(s => s.bg(t.hover)).cursor_pointer().on_click(openMachines).tooltip(`${label} \u00b7 switch machine`)
        .child(div().relative().flex_none()
          .child(h_flex().size(26).rounded_full().items_center().justify_center().bg(t.accent + "33").border(1).border_color(t.accent + "66")
            .text_size(11.5).font_bold().text_color(acc()).child([...user][0].toUpperCase()))
          .child(div().absolute().right(-1).bottom(-1).size(9).rounded_full().bg(status[1]).border(2).border_color(t.chrome)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_size(12.5).font_medium().text_color(t.foreground).child(user))
          .child(h_flex().gap(4).min_w(0).text_size(10.5).text_color(t.dim)
            .child(div().truncate().child(`${status[0]} \u00b7 ${label}`)))))
      .child(settings);
  }

  revealSpace() {
    if (this.spaces.activeAt >= 0) this.scroll.scroll_to_item(this.spaces.activeAt);
  }

  cancelSpaceDrag(cx) {
    if (this.spaces.pressed === null) return;
    this.spaces.pressed = this.spaces.over = null;
    cx.notify();
  }

  spaceList(t, narrow, mac, width) {
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const allSpaces = spaces();
    const spaceRows = this.spaces.rows(t, narrow, allSpaces);
    const active = allSpaces.find(s => s.active)?.id;
    if (active !== this.revealed || this.spaces.activeAt !== this.revealedAt || this.narrow !== narrow) {
      this.revealed = active;
      this.revealedAt = this.spaces.activeAt;
      this.narrow = narrow;
      this.revealSpace();
    }
    return v_flex().size_full().min_h(0).text_size(13)
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.cancelSpaceDrag(cx);
      })
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : "Spaces").mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(this.button(t, "sheet-new-space", "plus", "New space", () => run("space.new"))))
      .child(v_flex().id("sheet-spaces").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
        .on_size_change((_size, cx) => {
          if (this.spaces.activeAt < 0) return;
          this.revealSpace();
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => this.cancelSpaceDrag(cx))
        .children(spaceRows));
  }

  agentList(t, narrow) {
    const grouped = groupedBySpace();
    const sort = this.button(t, "sheet-agent-sort", grouped ? "layers" : "clock",
      `Sort agents: ${grouped ? "Grouped by space" : "Priority"}`,
      () => openOverlay({ mod: "agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }));
    return v_flex().size_full().min_h(0).text_size(13)
      .when(!narrow, el => el.child(this.heading(t, this.agentsTitle(t)).mx(8).mt(6).child(sort)))
      .when(!narrow && agents().length === 0, el => el.child(div().px(16).text_size(12).line_height("18px").text_color(t.dim)
        .tooltip("Older versions and agents inside tmux may not report it.")
        .child("Agents show up here once they report their status.")))
      .child(v_flex().id("sheet-agents").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").children(this.agents.rows(t, narrow)))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-agents-expand").text_color(t.dim).hover(s => s.text_color(t.foreground)).tooltip("Expand sidebar")
          .on_click(toggleSidebar).child("»"))));
  }

  render() {
    const t = theme();
    if (this.menu) return this.menu.render(t);
    const root = layout();
    const node = findNode(root, SIDEBAR.id);
    const width = node?.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    const narrow = !expanded(width);
    if (this.part === "top") rememberWidth(root, node);
    switch (this.part) {
      case "top": return this.top(t, narrow, window()?.platform === "macos", width);
      case "foot": return this.footer(t, narrow);
      case "inbox": return this.inbox(t, narrow);
      case "agents": return this.agents ? this.agentList(t, narrow) : div().size_full();
      default: return this.spaces ? this.spaceList(t, narrow, window()?.platform === "macos", width) : div().size_full();
    }
  }
}
