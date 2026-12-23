$ErrorActionPreference = "Stop"

$targetDir = Join-Path $HOME ".antigravity-zh"
$desktop = [Environment]::GetFolderPath('Desktop')
$storage = Join-Path $env:APPDATA "Antigravity\app_storage.json"
$flagKey = "jetski.developer.customFlagOverrides"

$shortcuts = @(
  (Join-Path $desktop "Antigravity 中文.lnk"),
  (Join-Path $desktop "Antigravity 恢复英文.lnk")
)

foreach ($lnk in $shortcuts) {
  if (Test-Path $lnk) {
    Remove-Item $lnk -Force
    Write-Host "[已删除] $lnk"
  }
}

if (Test-Path $targetDir) {
  Remove-Item $targetDir -Recurse -Force
  Write-Host "[已删除] $targetDir"
}

if (Test-Path $storage) {
  try {
    $raw = Get-Content $storage -Raw -Encoding UTF8
    $data = $raw | ConvertFrom-Json
    if ($data.PSObject.Properties.Name -contains $flagKey) {
      $val = $data.$flagKey
      if ($val -is [string] -and $val.Trim()) {
        $parsed = $val | ConvertFrom-Json
        if ($parsed.PSObject.Properties.Name -contains "enable-i18n") {
          $parsed.PSObject.Properties.Remove("enable-i18n")
          if (@($parsed.PSObject.Properties).Count -eq 0) {
            $data.PSObject.Properties.Remove($flagKey)
          } else {
            $data.$flagKey = ($parsed | ConvertTo-Json -Compress)
          }
          $data | ConvertTo-Json -Depth 100 -Compress | Set-Content $storage -Encoding UTF8 -NoNewline
          Write-Host "[已清理] 已从 app_storage.json 移除 enable-i18n 覆盖项（如 Antigravity 正在运行，请在退出后重新运行以确保生效）"
        }
      }
    }
  } catch {
    Write-Warning "清理 app_storage.json 时跳过：$($_.Exception.Message)"
  }
}

Write-Host "[完成] 卸载完成。原始备份（如存在）保留在 $storage.bak-i18n。"
