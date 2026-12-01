$destZip = "C:\Users\TTA Academy\Downloads\SanthoshInfinityInfra-stage3a-fixed.zip"
if (Test-Path $destZip) {
    Remove-Item $destZip -Force
}

$root = "C:\Users\TTA Academy\Downloads\SanthoshInfinityInfra-stage3a"
$tempDir = Join-Path $env:TEMP "SanthoshInfinityInfra-stage3a-pkg"
if (Test-Path $tempDir) {
    Remove-Item $tempDir -Recurse -Force
}
New-Item -ItemType Directory -Path $tempDir | Out-Null
$pkgSubdir = Join-Path $tempDir "SanthoshInfinityInfra-stage3a"

Write-Host "Copying files excluding build caches and node_modules..."
robocopy $root $pkgSubdir /E /XD node_modules .gradle build .cxx .git | Out-Null

Write-Host "Compressing archive to $destZip..."
Compress-Archive -Path $pkgSubdir -DestinationPath $destZip -CompressionLevel Optimal

Remove-Item $tempDir -Recurse -Force
Get-Item $destZip | Select-Object FullName, Length, LastWriteTime
