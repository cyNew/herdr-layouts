// Git facts for the folders the sidebar shows: branch, changed files, lines added
// and removed. Local repositories are watched; folders on other machines are
// looked at again now and then.
import { exec, watchFolder, window } from "herdr";

const AGAIN = 30000; // a fallback look, for changes a watch can miss
const SETTLE = 400; // a burst of saves (a checkout, a build) is one look

export class Git {
  constructor() {
    this.info = new Map(); // "machine\0folder" -> { branch, files, added, removed } | null (not a repo)
    this.looked = new Map(); // key -> when
    this.busy = new Set();
    this.watches = new Map(); // repo top (local) -> FolderWatch
    this.tops = new Map(); // key -> repo top
  }

  key(machine, cwd) { return `${machine ?? ""}\0${cwd}`; }

  get(machine, cwd) { return cwd ? this.info.get(this.key(machine, cwd)) : undefined; }

  // Looks at every folder shown that has no answer yet or a stale one.
  want(places, cx) {
    const now = Date.now();
    const shownTops = new Set();
    for (const { machine, cwd } of places) {
      if (!cwd) continue;
      const key = this.key(machine, cwd);
      const top = this.tops.get(key);
      if (top && !machine) shownTops.add(top);
      if (this.busy.has(key)) continue;
      const at = this.looked.get(key);
      if (at === undefined || now - at > AGAIN) {
        this.busy.add(key);
        cx.spawn(async cx => this.look(machine, cwd, cx));
      }
    }
    for (const [top, watch] of this.watches) {
      if (!shownTops.has(top)) { watch.cancel(); this.watches.delete(top); }
    }
  }

  async look(machine, cwd, cx) {
    const key = this.key(machine, cwd);
    this.busy.add(key);
    this.looked.set(key, Date.now());
    const on = machine ?? null;
    try {
      const status = await exec("git", ["status", "--porcelain=v1", "-b", "--untracked-files=normal"], { cwd, on, timeout: 8000 });
      if (status.code !== 0) { this.info.set(key, null); return; }
      const lines = status.stdout.split("\n").filter(Boolean);
      const head = lines[0]?.startsWith("## ") ? lines.shift().slice(3) : "";
      let branch = head.split("...")[0].replace(/^No commits yet on /, "").replace(/^HEAD \(no branch\)$/, "detached");
      const diff = await exec("git", ["diff", "--numstat", "HEAD"], { cwd, on, timeout: 8000 });
      let added = 0, removed = 0;
      if (diff.code === 0) for (const row of diff.stdout.split("\n")) {
        const [a, r] = row.split("\t");
        if (/^\d+$/.test(a)) added += Number(a);
        if (/^\d+$/.test(r)) removed += Number(r);
      }
      this.info.set(key, { branch, files: lines.length, added, removed });
      if (!machine && !this.tops.has(key)) {
        const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, timeout: 8000 });
        if (top.code === 0) this.tops.set(key, top.stdout.trim());
      }
      if (!machine) this.watch(this.tops.get(key), cx);
    } catch {
      this.info.set(key, null);
    } finally {
      this.busy.delete(key);
      cx.notify();
    }
  }

  watch(top, cx) {
    if (!top || this.watches.has(top)) return;
    cx.spawn(async cx => {
      for (;;) {
        const watch = watchFolder(top);
        this.watches.set(top, watch);
        const changed = await watch;
        if (this.watches.get(top) !== watch) return; // cancelled: no longer shown
        if (changed.length === 0) { this.watches.delete(top); return; }
        await new Promise(done => cx.timer.after(SETTLE, () => done()));
        if (window()?.visible === false) continue;
        for (const [key, t] of this.tops) if (t === top) this.looked.delete(key);
        cx.notify();
      }
    });
  }
}
