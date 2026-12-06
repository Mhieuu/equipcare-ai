# Dong goi thu muc thanh file .docx (zip chuan cho Word/.NET).
# Dung ZipFile::CreateFromDirectory - Word chap nhan tot cach nay.
param(
  [Parameter(Mandatory = $true)][string]$SourceDir,
  [Parameter(Mandatory = $true)][string]$OutFile
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$src = (Resolve-Path $SourceDir).Path
$out = [System.IO.Path]::GetFullPath($OutFile)

if (Test-Path $out) { Remove-Item $out -Force }

[System.IO.Compression.ZipFile]::CreateFromDirectory(
  $src,
  $out,
  [System.IO.Compression.CompressionLevel]::Optimal,
  $false
)

Write-Output "Da dong goi: $out ($([math]::Round((Get-Item $out).Length/1KB)) KB)"
