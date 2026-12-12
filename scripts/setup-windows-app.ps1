# Script de instalación de accesos directos en Escritorio y Menú Inicio (Búsqueda de Windows)
Add-Type -AssemblyName System.Drawing

$projectRoot = "C:\Users\LENOVO\Desktop\RainerBike's"
$publicDir = Join-Path $projectRoot "public"
$jpgPath = Join-Path $publicDir "icon.jpg"
$icoPath = Join-Path $publicDir "icon.ico"

# 1. Asegurar icono .ico de alta calidad
if (Test-Path $jpgPath) {
    try {
        $bmp = [System.Drawing.Bitmap]::FromFile($jpgPath)
        $thumb = New-Object System.Drawing.Bitmap $bmp, (New-Object System.Drawing.Size(256, 256))
        $hIcon = $thumb.GetHicon()
        $icon = [System.Drawing.Icon]::FromHandle($hIcon)
        $fileStream = [System.IO.File]::OpenWrite($icoPath)
        $icon.Save($fileStream)
        $fileStream.Close()
        $bmp.Dispose()
        $thumb.Dispose()
        Write-Host "[OK] Icono verificado: $icoPath" -ForegroundColor Green
    } catch {
        # Si ya existe o está en uso, continuar
    }
}

# 2. Rutas de accesos directos
$wshShell = New-Object -ComObject WScript.Shell
$startMenuDir = [System.IO.Path]::Combine($env:APPDATA, "Microsoft\Windows\Start Menu\Programs")
$desktopDir = [System.Environment]::GetFolderPath("Desktop")
$batLauncher = Join-Path $projectRoot "iniciar.bat"

# Eliminar archivo vbs antiguo con error si existe
$oldVbs = Join-Path $projectRoot "iniciar-app.vbs"
if (Test-Path $oldVbs) {
    Remove-Item -Force $oldVbs -ErrorAction SilentlyContinue
}

# 3. Crear Acceso Directo en Menú Inicio (Búsqueda de Windows)
$startMenuShortcutPath = Join-Path $startMenuDir "RainerBike's.lnk"
$shortcut = $wshShell.CreateShortcut($startMenuShortcutPath)
$shortcut.TargetPath = "cmd.exe"
$shortcut.Arguments = "/c `"`"$batLauncher`"`""
$shortcut.WorkingDirectory = $projectRoot
$shortcut.Description = "RainerBike's - Taller y Punto de Venta"
$shortcut.WindowStyle = 7 # Minimized para que no moleste la consola
if (Test-Path $icoPath) {
    $shortcut.IconLocation = "$icoPath, 0"
}
$shortcut.Save()
Write-Host "[OK] Acceso en Menu Inicio / Busqueda de Windows: $startMenuShortcutPath" -ForegroundColor Green

# 4. Crear Acceso Directo en el Escritorio
$desktopShortcutPath = Join-Path $desktopDir "RainerBike's.lnk"
$desktopShortcut = $wshShell.CreateShortcut($desktopShortcutPath)
$desktopShortcut.TargetPath = "cmd.exe"
$desktopShortcut.Arguments = "/c `"`"$batLauncher`"`""
$desktopShortcut.WorkingDirectory = $projectRoot
$desktopShortcut.Description = "RainerBike's - Taller y Punto de Venta"
$desktopShortcut.WindowStyle = 7 # Minimized
if (Test-Path $icoPath) {
    $desktopShortcut.IconLocation = "$icoPath, 0"
}
$desktopShortcut.Save()
Write-Host "[OK] Acceso directo en Escritorio: $desktopShortcutPath" -ForegroundColor Green
