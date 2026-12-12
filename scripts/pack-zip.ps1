$downloadsFolder = [System.IO.Path]::Combine($env:USERPROFILE, "Downloads")
$destZip = [System.IO.Path]::Combine($downloadsFolder, "RainerBikes_Actualizado.zip")

if (Test-Path $destZip) {
    Remove-Item $destZip -Force
}

$items = Get-ChildItem -Path . | Where-Object { 
    $_.Name -ne "node_modules" -and 
    $_.Name -ne ".git" -and 
    $_.Name -ne "dist" -and 
    $_.Name -ne "dist-electron" -and 
    $_.Name -ne "release" -and
    $_.Name -ne "data"
}

Write-Host "Comprimiendo proyecto Rainer Bike's a: $destZip"
Compress-Archive -Path $items.FullName -DestinationPath $destZip -Force
Write-Host "ZIP creado exitosamente con un peso de $((Get-Item $destZip).Length / 1MB) MB"
