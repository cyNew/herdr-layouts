// Minimal Dark: the top of the right panel. "ATTENTION INBOX & DIFF": the shown space's changed files
// with their +/- counts, then one card per agent that needs you or finished unseen (OSC 7501).
// The diff itself is the shipped Changes panel, right under this block.
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, checking, exec, focused, run, spaces, theme, window } from "herdr";
const ink = (a) => theme().foreground + a, acc = (a = "") => theme().accent + a; // light/dark-safe overlays

const LINE = () => ink("0f"), FILL = () => ink("06");
// Section titles: plain uppercase (hair spaces between letters looked too wide in CJK UI fonts).
const caps = s => s.toUpperCase();
const clean = s => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

function ago(ms) {
  if (!ms) return "";
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

export default class Inbox extends View {
  init(_props, cx) {
    this.files = [];
    this.where = null;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(8000, cx => { if (window()?.visible) this.refresh(cx); });
  }

  refresh(cx) {
    const cwd = focused()?.cwd;
    const machine = spaces().find(s => s.active)?.machine ?? undefined;
    if (!cwd || this.busy) return;
    this.busy = true;
    cx.spawn(async cx => {
      try {
        const r = await exec("git", ["diff", "--numstat", "HEAD"], { cwd, on: machine, timeout: 5000 });
        this.repo = r.code === 0;
        this.files = r.code === 0 ? r.stdout.trim().split("\n").filter(Boolean).map(line => {
          const [add, del, ...rest] = line.split("\t");
          return { path: rest.join("\t"), add: add === "-" ? 0 : +add, del: del === "-" ? 0 : +del };
        }).sort((a, b) => (b.add + b.del) - (a.add + a.del)) : [];
        this.where = cwd;
      } catch { this.files = []; this.repo = null; }
      this.busy = false;
      cx.notify();
    });
  }

  card(t, a) {
    const blocked = a.status === "blocked";
    const tone = blocked ? t.blocked : t.done;
    const name = a.program?.name ?? "Agent";
    const what = clean(a.title) || a.tab_name || a.space_name;
    const pic = a.program?.icon ? (a.program.tint ? svg(a.program.icon).size(14).text_color(t.foreground) : image(a.program.icon).size(14)) : null;
    return h_flex().id(`inbox-${a.address}`).flex_none().gap(9).p(9).rounded(8).items_start()
      .bg(FILL()).border(1).border_color(LINE())
      .hover(s => s.bg(ink("0a")).border_color(ink("1c"))).cursor_pointer()
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .child(div().w(2).h(30).flex_none().rounded_full().bg(tone))
      .child(div().mt(1).flex_none().child(pic ?? div().size(8).rounded_full().bg(tone)))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground)
            .child(`${name}: ${what}`))
          .child(div().flex_none().text_size(10.5).text_color(t.dim).child(ago(a.since))))
        .child(div().text_size(11).text_color(t.muted).truncate()
          .child(`${blocked ? "Needs your input" : "Finished while you were away"} · ${a.space_name}`)));
  }

  render(cx) {
    const t = theme();
    const waiting = agents().filter(a => a.status === "blocked" || a.status === "done")
      .sort((a, b) => (a.status === "blocked" ? 0 : 1) - (b.status === "blocked" ? 0 : 1));
    const cwd = focused()?.cwd;
    if (!checking() && cwd && cwd !== this.where && !this.busy) this.refresh(cx);
    const adds = this.files.reduce((n, f) => n + f.add, 0), dels = this.files.reduce((n, f) => n + f.del, 0);
    const stat = (add, del) => h_flex().gap(5).flex_none().text_size(11)
      .child(div().text_color(t.done).child(`+${add}`)).child(div().text_color(theme().ansi1).child(`-${del}`));
    return v_flex().size_full().min_h(0).bg(t.background).text_color(t.foreground)
      .child(h_flex().h(34).flex_none().px(12).gap(8).items_center().border_b(1).border_color(LINE())
        .child(div().flex_1().text_size(10.5).font_semibold().text_color(t.dim).child(caps("Attention inbox & diff")))
        .when(this.files.length > 0, el => el.child(stat(adds, dels)))
        .when(waiting.length > 0, el => el.child(h_flex().h(18).min_w(18).px(6).items_center().justify_center().rounded_full()
          .bg(t.accent).text_size(10.5).font_bold().text_color(t.accent_foreground).child(String(waiting.length)))))
      .child(v_flex().id("md-inbox-body").flex_1().min_h(0).p(10).gap(8).overflow_y_scrollbar()
        // Changed files, like "src/runtime.rs (+14, -3)".
        .when(this.files.length > 0, el => el.child(v_flex().flex_none().gap(3).p(8).rounded(8).bg(FILL()).border(1).border_color(LINE())
          .child(div().pb(3).text_size(10.5).text_color(t.dim)
            .child(`${this.files.length} file${this.files.length === 1 ? "" : "s"} changed`))
          .children(this.files.slice(0, 5).map(f => h_flex().gap(6).items_center().text_size(11.5)
            .child(div().flex_1().min_w(0).truncate().text_color(acc()).child(f.path))
            .child(div().flex_none().text_color(t.dim).child(`(+${f.add}, -${f.del})`))))
          .when(this.files.length > 5, el => el.child(div().text_size(10.5).text_color(t.dim).child(`+ ${this.files.length - 5} more below`)))))
        .children(waiting.map(a => this.card(t, a)))
        // Empty: centred, dim, no box. Says what would show here rather than looking broken.
        .when(waiting.length === 0, el => el.child(v_flex().flex_1().min_h(64).items_center().justify_center().gap(4)
          .child(h_flex().gap(6).items_center().text_size(11.5).text_color(t.muted)
            .child(div().size(5).rounded_full().bg(t.done).opacity(0.8))
            .child("Nothing needs you"))
          .child(div().text_size(10.5).text_color(t.dim).child("Blocked or finished agents land here")))));
  }
}
