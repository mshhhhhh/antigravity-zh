# antigravity-zh

无损开启 **Google Antigravity** 内置简体中文界面的 Windows 启动器与一键恢复工具。

- 不修改 `Antigravity.exe`、`app.asar` 或 `language_server.exe`，不破坏官方代码签名
- 零第三方依赖，直接利用 **Node.js 22+** 原生 `WebSocket` 与 `fetch`
- 仅监听本机回环地址 `127.0.0.1:19222`
- 首次修改配置前自动创建原始备份 `app_storage.json.bak-i18n`
- 提供桌面一键 **开启中文** 与 **恢复英文** 快捷方式

---

## 原理说明

Antigravity 客户端的 `resources\bin\language_server.exe` 已内置完整的多语言资源包（包括 `i18n/zh-CN.json`、`zh-TW.json`、`ja.json`、`ko.json` 等）。

前端 `main.js` 通过以下两个条件决定是否启用本地化：

1. 读取 `%APPDATA%\Antigravity\app_storage.json` 中的 `jetski.developer.customFlagOverrides`（必须是 **JSON 字符串**，例如 `'{"enable-i18n":true}'`，因为客户端使用 `JSON.parse()` 解析该字段）。
2. 检查 `window.__APP_CONFIG__.devMode` 与 `window.__APP_CONFIG__.locale`。

本工具的做法：

- **`launch-zh.mjs`**：备份 `app_storage.json` → 安全合并 `enable-i18n: true` → 以 `--remote-debugging-port=19222 --remote-debugging-address=127.0.0.1` 启动 Antigravity → 通过本机 CDP `Page.addScriptToEvaluateOnNewDocument` 在页面加载前注入 `window.__APP_CONFIG__` 的 `devMode: true` 和 `locale: "zh-CN"` → 完成后启动器自动退出。
- **`restore-en.mjs`**：仅移除 `jetski.developer.customFlagOverrides` 中的 `enable-i18n`（不会覆盖你后续新增的对话或浏览记录），并以默认英文模式启动 Antigravity。

---

## 环境要求

- **操作系统**：Windows 10 / 11
- **Node.js**：**22+**（需要原生全局 `WebSocket` 支持）
- 已安装 [Google Antigravity](https://antigravity.google/)（默认路径 `%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe`）

---

## 快速安装

1. 克隆仓库：
   ```powershell
   git clone https://github.com/mshhhhhh/antigravity-zh.git
   cd antigravity-zh
   ```

2. 运行一键安装脚本：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
   ```

安装脚本会完成以下操作：
- 将 `launch-zh.mjs` 与 `restore-en.mjs` 复制到 `%USERPROFILE%\.antigravity-zh\`
- 如存在 `app_storage.json` 且尚未备份，则创建原始备份 `%APPDATA%\Antigravity\app_storage.json.bak-i18n`
- 在桌面创建两个快捷方式（复用 Antigravity 官方图标）：
  - `Antigravity 中文.lnk`
  - `Antigravity 恢复英文.lnk`

---

## 使用方法

### 开启中文界面
1. **完全退出 Antigravity**（确认系统托盘图标也已退出）。
2. 双击桌面上的 **“Antigravity 中文”**。
3. 控制台依次显示 `[备份]` → `[配置]` → `[启动]` → `[注入]` → `[验证] devMode=true, locale=zh-CN`，完成后启动器窗口会自动关闭，Antigravity 即以中文界面运行。

### 恢复默认英文
1. **完全退出 Antigravity**。
2. 双击桌面上的 **“Antigravity 恢复英文”**。
3. 脚本会移除 `enable-i18n` 覆盖项，并按默认英文模式启动 Antigravity。

> 也可以直接通过原桌面图标启动 Antigravity，不会触发 CDP 注入；若想同时移除 `enable-i18n` 配置，请使用 **“Antigravity 恢复英文”**。

---

## 卸载

先完全退出 Antigravity，然后在仓库目录运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall-windows.ps1
```

该脚本会删除桌面快捷方式、`%USERPROFILE%\.antigravity-zh\` 目录，并尝试清理 `app_storage.json` 中的 `enable-i18n` 项（保留 `app_storage.json.bak-i18n` 原始备份）。

---

## 常见问题

**Q: 启动时提示“检测到 Antigravity 正在运行”？**  
A: 为避免在运行中改写 `app_storage.json` 被主进程退出时覆盖，也避免强制结束导致未保存内容丢失，请先完全退出 Antigravity（含托盘图标），再双击快捷方式。

**Q: 提示未找到 `node` 或 `WebSocket is not defined`？**  
A: 请确认已安装 **Node.js 22+** 并且 `node` 已加入系统 `PATH`（可在终端运行 `node -v` 检查）。

**Q: 会影响官方自动更新或破坏签名吗？**  
A: 不会。本工具不修改安装目录下的任何文件，更新后依然有效。

---

## 目录结构

```text
antigravity-zh/
├── launch-zh.mjs          # 中文启动器（CDP 注入 + 配置合并）
├── restore-en.mjs         # 一键恢复默认英文脚本
├── install-windows.ps1    # Windows 一键安装与桌面快捷方式创建
├── uninstall-windows.ps1  # Windows 一键卸载脚本
├── LICENSE                # MIT 许可证
└── README.md              # 使用说明
```

## License

[MIT](./LICENSE)
