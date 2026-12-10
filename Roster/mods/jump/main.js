// Cmd+J in every layout ("cmd-j": "mod.open:jump" in keys.json global).
// Opens as an invisible overlay, closes itself at once, then shows the next agent
// that needs you: blocked first, then finished unseen (done), oldest first, cycling.
import { View, div } from "gpui-kit";
import { agents, checking, closeOverlay, notify, props, run } from "herdr";

const RANK = { blocked: 2, done: 1 };

export function jump() {
  const queue = agents().filter(a => RANK[a.status])
    .sort((a, b) => (RANK[b.status] - RANK[a.status]) || ((a.since ?? 0) - (b.since ?? 0)));
  if (!queue.length) {
    notify({ title: "Nothing needs you", level: "info", timeout: 2000 });
    return;
  }
  const at = queue.findIndex(a => a.focused);
  run("agent.focus", { terminal: queue[(at + 1) % queue.length].address });
}

export default class Jump extends View {
  init() {
    if (checking()) return;
    const id = props()?.overlay;
    if (id) closeOverlay(id);
    jump();
  }
  render() { return div().size_full(); }
}
