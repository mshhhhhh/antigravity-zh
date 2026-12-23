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
const FLAG_KEY = "jetski.developer.customFlagOverrides";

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

function revertAppStorage() {
  if (!fs.existsSync(STORAGE_PATH)) {
    console.log("[提示] 未找到 app_storage.json，无需修改。");
    return;
  }
  const raw = fs.readFileSync(STORAGE_PATH, "utf8");
  const data = JSON.parse(raw);

  if (typeof data[FLAG_KEY] === "string" && data[FLAG_KEY].trim()) {
    try {
      const parsed = JSON.parse(data[FLAG_KEY]);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        delete parsed["enable-i18n"];
        if (Object.keys(parsed).length === 0) {
          delete data[FLAG_KEY];
        } else {
          data[FLAG_KEY] = JSON.stringify(parsed);
        }
      } else {
        delete data[FLAG_KEY];
      }
    } catch {
      delete data[FLAG_KEY];
    }
    const tmpPath = `${STORAGE_PATH}.tmp-en`;
    fs.writeFileSync(tmpPath, JSON.stringify(data), "utf8");
    fs.renameSync(tmpPath, STORAGE_PATH);
    console.log("[恢复] 已移除 jetski.developer.customFlagOverrides 中的 enable-i18n。");
  } else {
    console.log("[恢复] 未检测到 enable-i18n 覆盖项，已处于默认英文状态。");
  }
}

function main() {
  if (isAntigravityRunning()) {
    console.error("[提示] 检测到 Antigravity 正在运行。");
    console.error("请先完全退出 Antigravity，然后再双击“Antigravity 恢复英文”。");
    pauseBeforeExit(1);
    return;
  }

  revertAppStorage();

  if (fs.existsSync(APP_EXE)) {
    console.log("[启动] 正在以默认英文模式启动 Antigravity...");
    const child = spawn(APP_EXE, [], { detached: true, stdio: "ignore" });
    child.unref();
  }
  console.log("[完成] 已恢复默认英文。");
  setTimeout(() => process.exit(0), 1500);
}

main();
