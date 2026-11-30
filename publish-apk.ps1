# Unggah dist\AirSense.apk ke situs download di Vercel (folder airsense-download).
#
#   Pakai:   powershell -ExecutionPolicy Bypass -File .\publish-apk.ps1
#   Opsi:    -NoDeploy   hanya siapkan file situs (cek tampilan lokal), tanpa unggah ke Vercel
#
# Dipanggil otomatis oleh build-apk.ps1 setelah build berhasil (kecuali build-apk -NoPublish).
# Butuh login Vercel sekali:  npx.cmd vercel login
param([switch]$NoDeploy)
$ErrorActionPreference = "Stop"

$project = Split-Path -Parent $MyInvocation.MyCommand.Path
$site = Join-Path $project "airsense-download"
$apk = Join-Path $project "dist\AirSense.apk"
if (-not (Test-Path $apk)) { throw "APK belum ada: $apk (jalankan build-apk.ps1 dulu)" }

$file = Get-Item $apk
$version = (Get-Content -Raw (Join-Path $project "app.json") | ConvertFrom-Json).expo.version
$months = @("Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des")
$t = $file.LastWriteTime.ToUniversalTime().AddHours(8)   # WITA (UTC+8)
$buildDate = "{0} {1} {2}, {3:00}.{4:00} WITA" -f $t.Day, $months[$t.Month - 1], $t.Year, $t.Hour, $t.Minute
$size = "{0:N1} MB" -f ($file.Length / 1MB)
$sha = (Get-FileHash $apk -Algorithm SHA256).Hash.ToLower()

# Nama file APK di situs memuat versi + tanggal: browser tidak memakai unduhan lama dari cache
$apkName = "AirSense-{0}-{1:yyyyMMdd-HHmm}.apk" -f $version, $t

Write-Host "== Menyiapkan situs: $apkName | $size | $buildDate ==" -ForegroundColor Cyan
Get-ChildItem $site -Filter "*.apk" | Remove-Item -Force
Copy-Item $apk (Join-Path $site $apkName) -Force
Copy-Item (Join-Path $project "assets\images\icon.png") (Join-Path $site "icon.png") -Force

$html = Get-Content -Raw -Encoding UTF8 (Join-Path $site "index.template.html")
$html = $html.Replace("{{VERSION}}", $version)
$html = $html.Replace("{{BUILD_DATE}}", $buildDate)
$html = $html.Replace("{{SIZE}}", $size)
$html = $html.Replace("{{SHA256}}", $sha)
$html = $html.Replace("{{APK_NAME}}", $apkName)
[System.IO.File]::WriteAllText((Join-Path $site "index.html"), $html, (New-Object System.Text.UTF8Encoding $false))

if ($NoDeploy) {
  Write-Host "Situs siap (tidak diunggah): $site\index.html" -ForegroundColor Green
  return
}

Write-Host "== Mengunggah ke Vercel ==" -ForegroundColor Cyan
Push-Location $site
try {
  & npx.cmd vercel deploy --prod --yes
  if ($LASTEXITCODE -ne 0) { throw "Unggah ke Vercel gagal (lihat pesan di atas)" }
} finally {
  Pop-Location
}
Write-Host "SELESAI: situs download sudah diperbarui." -ForegroundColor Green
