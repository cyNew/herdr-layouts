// Minimal Dark: a slim, muted status bar under the sheet. Real runtime facts only:
// herdr-core's state and version, other machines' connections, agent counts, the shown branch.
import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, machines, run, spaces, theme, updates } from "herdr";
const ink = (a) => theme().foreground + a, acc = (a = "") => theme().accent + a; // light/dark-safe overlays

// Starship's git_branch symbol (U+F062C), exported to SVG in the roster mod.
const branchGlyph = c => svg("mods/roster/icons/branch.svg").size(11).flex_none().text_color(c);

export default class Status extends View {
  render() {
    const t = theme();
    const { core } = updates();
    const ms = machines();
    const remote = ms.filter(m => m.name !== null);
    const offline = remote.filter(m => m.layout === "unavailable").length;
    const coreOk = Boolean(core.version) && !core.error;
    const list = agents();
    const count = s => list.filter(a => a.status === s).length;
    const running = count("working"), waiting = count("blocked") + count("done");
    const space = spaces().find(s => s.active);
    const dot = c => div().size(6).rounded_full().flex_none().bg(c);
    const item = (...kids) => h_flex().gap(6).items_center().flex_none().children(kids);
    const sep = () => div().w(1).h(10).flex_none().bg(ink("14"));
    return h_flex().size_full().px(14).gap(12).items_center().text_size(10.5).text_color(t.dim)
      .child(h_flex().id("md-status-core").gap(6).items_center().flex_none()
        .tooltip(coreOk ? "herdr-core is running" : core.error ?? "herdr-core not reachable")
        .child(dot(coreOk ? t.done : t.blocked))
        .child(coreOk ? `herdr-core ${core.version}` : "herdr-core unavailable"))
      .when(remote.length > 0, el => el.child(sep()).child(item(
        dot(offline ? t.blocked : t.done),
        div().child(`${remote.length} machine${remote.length === 1 ? "" : "s"}${offline ? ` · ${offline} offline` : ""}`))))
      .child(sep())
      .child(item(div().child(`${list.length} agent${list.length === 1 ? "" : "s"}`)))
      .when(running > 0, el => el.child(item(dot(t.working), div().text_color(t.muted).child(`${running} running`))))
      .when(waiting > 0, el => el.child(h_flex().id("md-status-waiting").gap(6).items_center().flex_none().cursor_pointer()
        .hover(s => s.text_color(t.foreground))
        .on_click(() => { const a = list.find(a => a.status === "blocked") ?? list.find(a => a.status === "done"); if (a) run("pane.focus", { pane: a.pane }); })
        .child(dot(t.accent)).child(div().text_color(acc()).child(`${waiting} need${waiting === 1 ? "s" : ""} you`))))
      .child(div().flex_1())
      .when(Boolean(space?.branch), el => el.child(item(branchGlyph(t.dim), div().text_color(t.dim).child(space.branch))));
  }
}
