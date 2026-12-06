# Mo file .docx bang Word COM, cap nhat muc luc / danh muc hinh bang, luu va xuat PDF.
param(
  [Parameter(Mandatory = $true)][string]$Docx,
  [string]$Pdf = "",
  [int]$Fields = 3
)

$ErrorActionPreference = "Stop"

# Hang so Word
$wdFieldTOC = 13
$wdFormatPDF = 17
$wdExportOptimizeForPrint = 0
$wdExportAllDocument = 0
$wdExportDocumentContent = 0
$wdExportCreateHeadingBookmarks = 1
$wdStatisticPages = 2
$wdStatisticWords = 0
$wdDoNotSaveChanges = 0

$fullDocx = (Resolve-Path $Docx).Path
if ($Pdf -ne "") {
  $fullPdf = [System.IO.Path]::GetFullPath($Pdf)
  $pdfDir = Split-Path $fullPdf -Parent
  if (-not (Test-Path $pdfDir)) { New-Item -ItemType Directory -Path $pdfDir -Force | Out-Null }
}

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0

try {
  # Open(FileName, ConfirmConversions, ReadOnly, AddToRecentFiles, ...)
  $doc = $word.Documents.Open($fullDocx, $false, $false, $false)

  # 1. Cap nhat field lap lai nhieu lan de so trang chuan
  for ($i = 0; $i -lt $Fields; $i++) {
    $doc.Fields.Update() | Out-Null
    foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
    foreach ($tof in $doc.TablesOfFigures) { $tof.Update() }
    $doc.Repaginate()
  }

  # 2. Thong ke
  $pages = $doc.ComputeStatistics($wdStatisticPages)
  $words = $doc.ComputeStatistics($wdStatisticWords)
  Write-Output "So trang: $pages"
  Write-Output "So tu: $words"
  Write-Output "So muc luc: $($doc.TablesOfContents.Count)"
  Write-Output "So danh muc hinh/bang: $($doc.TablesOfFigures.Count)"

  # 3. Luu lai
  $doc.Save()

  # 4. Xuat PDF
  if ($Pdf -ne "") {
    # Luu ban sao sang file PDF (wdFormatPDF = 17)
    $doc.SaveAs2($fullPdf, $wdFormatPDF)
    Write-Output "Da xuat PDF: $fullPdf"
  }

  $doc.Close($wdDoNotSaveChanges)
}
finally {
  $word.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
