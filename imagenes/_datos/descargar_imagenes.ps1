# Descarga las imagenes de producto (SYSCOM) listadas en _datos\parte*.json
$ErrorActionPreference = 'Continue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = Split-Path -Parent $PSScriptRoot
$base = 'https://ftp3.syscom.mx/usuarios/fotos/BancoFotografiasSyscom/'
$items = @()
Get-ChildItem (Join-Path $PSScriptRoot 'parte*.json') | ForEach-Object {
  $items += (Get-Content $_.FullName -Raw -Encoding UTF8 | ConvertFrom-Json)
}
$log = @()
foreach ($it in $items) {
  $dir = Join-Path $root $it.c
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  if ($it.img -like "http*") { $url = $it.img } else { $url = $base + $it.img }
  $out = Join-Path $dir ($it.s + '.png')
  $estado = 'OK'; $bytes = 0
  try {
    Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing -UserAgent 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' -Headers @{Referer='https://www.syscom.mx/'} -TimeoutSec 60
    $bytes = (Get-Item $out).Length
    if ($bytes -lt 5000) { $estado = 'SOSPECHOSO_PEQUENO' }
  } catch { $estado = 'ERROR: ' + $_.Exception.Message }
  Write-Host ("{0,-45} {1} {2}" -f $it.s, $estado, $bytes)
  $log += [pscustomobject]@{slug=$it.s; categoria=$it.c; estado=$estado; bytes=$bytes; imagen=$url}
  Start-Sleep -Milliseconds 400
}
$log | Export-Csv (Join-Path $PSScriptRoot 'log_descargas.csv') -NoTypeInformation -Encoding UTF8
Write-Host "LISTO: $($items.Count) elementos"
