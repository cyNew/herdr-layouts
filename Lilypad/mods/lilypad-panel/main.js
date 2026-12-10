// The head of Lilypad's right panel, drawn after Kero's: Changes and Files as two
// pills, and the toggle that puts the panel away.
import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { layout, run, settings, shared, theme } from "herdr";

const ICON = name => `mods/lilypad-side/icons/${name}.svg`;
const zh = () => shared("lilypad.lang") === "zh";
const findNode = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
};

export default class LilypadPanel extends View {
  render() {
    const t = theme();
    const dark = Boolean(settings()?.dark);
    const active = findNode(layout(), "panel-body")?.active ?? "changes";
    const pill = (id, label) => {
      const on = active === id;
      return h_flex().id(`lilypad-panel-${id}`).h(28).px(10).items_center().rounded(7).border_1()
        .text_size(13.5).cursor_pointer()
        .border_color(on ? (dark ? "#4a4c59" : t.border) : "#00000000")
        .when(on, el => el.bg(t.selected).shadow_xs().font_semibold().text_color(t.foreground))
        .when(!on, el => el.text_color(t.muted).hover(s => s.text_color(t.foreground)))
        .on_click(() => run("layout.select", { stack: "panel-body", child: id }))
        .child(label);
    };
    return h_flex().size_full().pl(4).pr(2).gap(4).items_center()
      .child(pill("changes", zh() ? "改动" : "Changes"))
      .child(pill("files", zh() ? "文件" : "Files"))
      .child(div().flex_1())
      .child(h_flex().id("lilypad-panel-hide").size(28).flex_none().items_center().justify_center().rounded(7)
        .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
        .tooltip(zh() ? "隐藏改动和文件" : "Hide changes and files").on_click(() => run("layout.hide", { id: "panel" }))
        .child(svg(ICON("panel-right")).size(17)));
  }
}
