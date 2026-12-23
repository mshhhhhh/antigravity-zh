import fs from "node:fs";
import path from "node:path";
import { spawn, execSync } from "node:child_process";

const APP_EXE = path.join(
  process.env.LOCALAPPDATA || "",
  "Programs",
  "Antigravity",
  "Antigravity.exe"
);
const STORAGE_PATH = path.join(
  process.env.APPDATA || "",
  "Antigravity",
  "app_storage.json"
);
const BACKUP_PATH = `${STORAGE_PATH}.bak-i18n`;
const FLAG_KEY = "jetski.developer.customFlagOverrides";
const CDP_HOST = "127.0.0.1";
const CDP_PORT = 19222;
const TARGET_LOCALE = "zh-CN";

const INJECT_SCRIPT = `
(() => {
  const TARGET_LOCALE = ${JSON.stringify(TARGET_LOCALE)};
  const patch = (cfg) => {
    const base = (cfg && typeof cfg === "object") ? cfg : {};
    return { ...base, devMode: true, locale: TARGET_LOCALE };
  };
  try {
    const desc = Object.getOwnPropertyDescriptor(window, "__APP_CONFIG__");
    if (desc && desc.get && desc.get.__agZhPatched) {
      return;
    }
    let current = patch(window.__APP_CONFIG__);
    const getter = () => current;
    getter.__agZhPatched = true;
    Object.defineProperty(window, "__APP_CONFIG__", {
      configurable: true,
      enumerable: true,
      get: getter,
      set(val) {
        current = patch(val);
      },
    });
  } catch (e) {
    window.__APP_CONFIG__ = patch(window.__APP_CONFIG__);
  }
})();
`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function isAntigravityRunning() {
  try {
    const out = execSync(
      'tasklist /FI "IMAGENAME eq Antigravity.exe" /NH',
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    );
    return out.toLowerCase().includes("antigravity.exe");
  } catch {
    return false;
  }
}

function pauseBeforeExit(code = 0) {
  console.log("\n按回车键关闭窗口...");
  process.stdin.resume();
  process.stdin.once("data", () => process.exit(code));
}

function updateAppStorage() {
  if (!fs.existsSync(STORAGE_PATH)) {
    throw new Error(`未找到 app_storage.json: ${STORAGE_PATH}`);
  }
  if (!fs.existsSync(BACKUP_PATH)) {
    fs.copyFileSync(STORAGE_PATH, BACKUP_PATH);
    console.log(`[备份] 已创建原始备份: ${BACKUP_PATH}`);
  } else {
    console.log(`[备份] 已存在备份，保留原始备份: ${BACKUP_PATH}`);
  }

  const raw = fs.readFileSync(STORAGE_PATH, "utf8");
  const data = JSON.parse(raw);

  let overrides = {};
  if (typeof data[FLAG_KEY] === "string" && data[FLAG_KEY].trim()) {
    try {
      const parsed = JSON.parse(data[FLAG_KEY]);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        overrides = parsed;
      }
    } catch {
      overrides = {};
    }
  }
  overrides["enable-i18n"] = true;
  // Antigravity parses jetski.developer.customFlagOverrides via JSON.parse(str)
  data[FLAG_KEY] = JSON.stringify(overrides);

  const tmpPath = `${STORAGE_PATH}.tmp-zh`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), "utf8");
  fs.renameSync(tmpPath, STORAGE_PATH);
  console.log(`[配置] 已写入 ${FLAG_KEY} = ${data[FLAG_KEY]}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || "CDP error"));
          else resolve(msg.result);
        }
      } catch {
        // ignore malformed frames
      }
    });
  }

  async open(timeoutMs = 5000) {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("WebSocket connect timeout")), timeoutMs);
      this.ws.addEventListener("open", () => {
        clearTimeout(t);
        resolve();
      });
      this.ws.addEventListener("error", (err) => {
        clearTimeout(t);
        reject(err);
      });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function fetchTargets() {
  try {
    const res = await fetch(`http://${CDP_HOST}:${CDP_PORT}/json/list`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return [];
    const list = await res.json();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function injectTarget(target) {
  const client = new CdpClient(target.webSocketDebuggerUrl);
  try {
    await client.open();
    await client.send("Page.enable");
    await client.send("Page.addScriptToEvaluateOnNewDocument", {
      source: INJECT_SCRIPT,
    });

    const evalRes = await client.send("Runtime.evaluate", {
      expression:
        '({ hasConfig: !!window.__APP_CONFIG__, devMode: !!window.__APP_CONFIG__?.devMode, locale: window.__APP_CONFIG__?.locale || null, lang: document.documentElement?.lang || null, href: location.href })',
      returnByValue: true,
    });
    const state = evalRes?.result?.value || {};
    console.log(`[页面] 检测到目标: ${state.href || target.url}`);

    const needsReload =
      state.href &&
      !state.href.startsWith("about:") &&
      (!state.devMode || state.locale !== TARGET_LOCALE);

    if (needsReload) {
      console.log("[注入] 当前页面尚未应用中文配置，正在刷新以生效...");
      await client.send("Page.reload", { ignoreCache: false });
      await sleep(2500);
      const verifyRes = await client.send("Runtime.evaluate", {
        expression:
          '({ devMode: !!window.__APP_CONFIG__?.devMode, locale: window.__APP_CONFIG__?.locale || null, lang: document.documentElement?.lang || null })',
        returnByValue: true,
      });
      const v = verifyRes?.result?.value || {};
      console.log(
        `[验证] devMode=${v.devMode}, locale=${v.locale}, html.lang=${v.lang}`
      );
    } else {
      console.log(
        `[验证] 已注入预加载脚本 (devMode=${state.devMode}, locale=${state.locale})`
      );
    }
    return true;
  } catch (err) {
    console.warn(`[警告] 注入目标失败 (${target.url}): ${err.message}`);
    return false;
  } finally {
    client.close();
  }
}

async function main() {
  if (!fs.existsSync(APP_EXE)) {
    console.error(`[错误] 未找到 Antigravity.exe: ${APP_EXE}`);
    pauseBeforeExit(1);
    return;
  }

  if (isAntigravityRunning()) {
    console.error("[提示] 检测到 Antigravity 正在运行。");
    console.error("请先完全退出 Antigravity（包括托盘图标），然后再双击“Antigravity 中文”启动。");
    pauseBeforeExit(1);
    return;
  }

  updateAppStorage();

  console.log(`[启动] 正在启动 Antigravity（仅监听 ${CDP_HOST}:${CDP_PORT}）...`);
  const child = spawn(
    APP_EXE,
    [
      `--remote-debugging-port=${CDP_PORT}`,
      `--remote-debugging-address=${CDP_HOST}`,
    ],
    {
      detached: true,
      stdio: "ignore",
    }
  );
  child.unref();

  const injectedIds = new Set();
  const deadline = Date.now() + 45000;
  let injectedCount = 0;

  while (Date.now() < deadline) {
    const targets = await fetchTargets();
    const pages = targets.filter(
      (t) =>
        t.type === "page" &&
        t.webSocketDebuggerUrl &&
        !injectedIds.has(t.id)
    );
    for (const page of pages) {
      const url = page.url || "";
      // Skip devtools or blank splash pages before main UI navigates
      if (url.startsWith("devtools://")) {
        injectedIds.add(page.id);
        continue;
      }
      const ok = await injectTarget(page);
      if (ok && url && !url.startsWith("about:")) {
        injectedIds.add(page.id);
        injectedCount++;
      }
    }
    if (injectedCount > 0) {
      // Wait a short grace period for any secondary window, then exit cleanly
      await sleep(3000);
      const extraTargets = (await fetchTargets()).filter(
        (t) =>
          t.type === "page" &&
          t.webSocketDebuggerUrl &&
          !injectedIds.has(t.id) &&
          !(t.url || "").startsWith("devtools://")
      );
      for (const page of extraTargets) {
        await injectTarget(page);
        injectedIds.add(page.id);
      }
      console.log("[完成] 中文配置已注入，本启动器即将退出（Antigravity 继续运行）。");
      await sleep(1500);
      process.exit(0);
    }
    await sleep(600);
  }

  console.error("[超时] 未能在 45 秒内连接到本机 CDP 端口。请确认 Antigravity 是否正常打开。");
  pauseBeforeExit(1);
}

main().catch((err) => {
  console.error("[异常]", err);
  pauseBeforeExit(1);
});
