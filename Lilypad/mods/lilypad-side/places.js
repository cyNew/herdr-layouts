// Where things are said and shown: the system's language, and each machine's home
// folder (so a path there reads "~/…" as it does here). Both go in shared state,
// for the pane header and the panel head to read too.
import { exec, home, setShared, shared, window } from "herdr";

// How each system keeps the person's languages, first one first.
const ASK = {
  macos: ["defaults", ["read", "-g", "AppleLanguages"]],
  windows: ["powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "(Get-UICulture).Name"]],
  linux: ["sh", ["-c", 'printf "%s" "${LANGUAGE:-${LC_ALL:-${LC_MESSAGES:-$LANG}}}"']],
};

// "(\n  \"zh-Hans-CN\", …)", "zh-CN", "zh_CN.UTF-8", "zh_CN:en_US" → "zh"; "C.UTF-8", "" → "en".
const language = text => {
  const first = (text ?? "").split(/[\s"(),:]+/).find(Boolean) ?? "";
  return /^zh(?:[-_.]|$)/i.test(first) ? "zh" : "en";
};

export function learnLanguage(cx) {
  cx.spawn(async cx => {
    // Right after a restart the window isn't up yet: wait for it to say which system this is.
    let platform = window()?.platform;
    for (let i = 0; !platform && i < 20; i++) {
      await new Promise(done => cx.timer.after(250, () => done()));
      platform = window()?.platform;
    }
    const ask = ASK[platform];
    if (!ask) return;
    let answer = await exec(ask[0], ask[1], { timeout: 5000 }).catch(() => null);
    // Herdr on Windows may run commands in WSL: there, ask the Linux way.
    if (answer?.code !== 0 && platform === "windows") answer = await exec(...ASK.linux, { timeout: 5000 }).catch(() => null);
    if (answer?.code !== 0) return;
    const value = language(answer.stdout);
    if (shared("lilypad.lang") !== value) setShared("lilypad.lang", value);
  });
}

export const zh = () => shared("lilypad.lang") === "zh";

const homes = () => shared("lilypad.homes") ?? {};
const asking = new Set();

// Each other machine's home, asked once (on that machine) and kept.
export function learnHomes(machines, cx) {
  for (const machine of machines) {
    if (!machine || homes()[machine] || asking.has(machine)) continue;
    asking.add(machine);
    cx.spawn(async () => {
      const answer = await exec("sh", ["-c", 'printf "%s" "$HOME"'], { on: machine, timeout: 8000 }).catch(() => null);
      const path = answer?.code === 0 ? answer.stdout.trim() : "";
      if (path.startsWith("/")) setShared("lilypad.homes", { ...homes(), [machine]: path });
      else asking.delete(machine); // try again on a later look
    });
  }
}

export const homeOf = machine => machine ? homes()[machine] ?? null : home();

export function tilde(path, machine = null) {
  if (!path) return "";
  const h = homeOf(machine);
  if (!h) return path;
  return path === h ? "~" : path.startsWith(h + "/") ? "~" + path.slice(h.length) : path;
}

export const base = (path, machine = null) => !path ? "" : path === homeOf(machine) ? "~"
  : path.replace(/\/+$/, "").split("/").pop() || path;
