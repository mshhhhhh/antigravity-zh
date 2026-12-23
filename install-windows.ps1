$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$targetDir = Join-Path $HOME ".antigravity-zh"
$desktop = [Environment]::GetFolderPath('Desktop')
$appExe = Join-Path $env:LOCALAPPDATA "Programs\Antigravity\Antigravity.exe"
$storage = Join-Path $env:APPDATA "Antigravity\app_storage.json"
$backup = "$storage.bak-i18n"

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  throw "未检测到 Node.js（需要 Node.js 22+ 原生 WebSocket 支持）。请先安装 Node.js 后重试。"
}
$nodeExe = $nodeCmd.Source

New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
Copy-Item (Join-Path $scriptDir "launch-zh.mjs") (Join-Path $targetDir "launch-zh.mjs") -Force
Copy-Item (Join-Path $scriptDir "restore-en.mjs") (Join-Path $targetDir "restore-en.mjs") -Force

if ((Test-Path $storage) -and (-not (Test-Path $backup))) {
  Copy-Item $storage $backup
  Write-Host "[备份] 已创建原始备份: $backup"
}

$wsh = New-Object -ComObject WScript.Shell
$iconLocation = if (Test-Path $appExe) { "$appExe,0" } else { "$nodeExe,0" }

$lnkZh = $wsh.CreateShortcut((Join-Path $desktop "Antigravity 中文.lnk"))
$lnkZh.TargetPath = $nodeExe
$lnkZh.Arguments = "`"$targetDir\launch-zh.mjs`""
$lnkZh.WorkingDirectory = $targetDir
$lnkZh.IconLocation = $iconLocation
$lnkZh.Description = "通过本机 CDP 注入开启 Antigravity 内置中文界面"
$lnkZh.Save()

$lnkEn = $wsh.CreateShortcut((Join-Path $desktop "Antigravity 恢复英文.lnk"))
$lnkEn.TargetPath = $nodeExe
$lnkEn.Arguments = "`"$targetDir\restore-en.mjs`""
$lnkEn.WorkingDirectory = $targetDir
$lnkEn.IconLocation = $iconLocation
$lnkEn.Description = "移除 enable-i18n 覆盖并恢复 Antigravity 默认英文界面"
$lnkEn.Save()

Write-Host "[完成] 已安装脚本至 $targetDir 并在桌面创建快捷方式："
Write-Host "  - $(Join-Path $desktop 'Antigravity 中文.lnk')"
Write-Host "  - $(Join-Path $desktop 'Antigravity 恢复英文.lnk')"
