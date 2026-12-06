@echo off
setlocal EnableDelayedExpansion

cd /d "%~dp0"

echo [Quick Draw] Starte Tauri v2 Windows-Build...
echo.

:: 1a. Pruefen ob Cargo / Rust installiert ist
where cargo >nul 2>&1
if errorlevel 1 (
  echo [FEHLER] Rust / Cargo wurde nicht gefunden.
  echo Installiere Rustup z. B. mit:
  echo   winget install Rustlang.Rustup
  echo Danach Terminal neu starten und erneut ausfuehren.
  exit /b 1
)

:: 1b. Pruefen ob Node.js / npx vorhanden ist
where npx >nul 2>&1
if errorlevel 1 (
  echo [FEHLER] Node.js / npx wurde nicht gefunden.
  echo Installiere Node.js LTS z. B. mit:
  echo   winget install OpenJS.NodeJS.LTS
  exit /b 1
)

:: 1c. Pruefen ob MSVC Build Tools (link.exe) vorhanden sind (PATH oder vswhere.exe)
set "FOUND_MSVC=0"
where link.exe >nul 2>&1
if not errorlevel 1 (
  set "FOUND_MSVC=1"
)

if "!FOUND_MSVC!"=="0" (
  set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
  if exist "!VSWHERE!" (
    for /f "usebackq tokens=*" %%i in (`"!VSWHERE!" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do (
      set "VS_PATH=%%i"
    )
    if defined VS_PATH (
      if exist "!VS_PATH!\VC\Auxiliary\Build\vcvars64.bat" (
        call "!VS_PATH!\VC\Auxiliary\Build\vcvars64.bat" >nul 2>&1
        where link.exe >nul 2>&1
        if not errorlevel 1 (
          set "FOUND_MSVC=1"
        )
      )
    )
  )
)

if "!FOUND_MSVC!"=="0" (
  echo [FEHLER] Microsoft Visual Studio C++ Build Tools ^(link.exe^) nicht gefunden.
  echo Installiere sie mit:
  echo   winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  exit /b 1
)

:: 2. Laufende App-Prozesse beenden, damit keine .exe gesperrt ist
echo [1/4] Pruefe auf laufende Quick-Draw-Prozesse...
taskkill /F /IM "Quick Draw.exe" >nul 2>&1
taskkill /F /IM "quick-draw-tauri.exe" >nul 2>&1

:: 3. Vorherige Build-Ausgaben bereinigen (target\release\deps bleibt fuer schnelle Folge-Builds erhalten)
echo [2/4] Bereinige alte Build-Artefakte ^(Cargo-Cache bleibt erhalten^)...
if exist "..\dist" rmdir /S /Q "..\dist"
if exist "target\release\bundle" rmdir /S /Q "target\release\bundle"
if exist "target\release\quick-draw-tauri.exe" del /F /Q "target\release\quick-draw-tauri.exe"
if exist "target\release\Quick Draw.exe" del /F /Q "target\release\Quick Draw.exe"

:: Abhaengigkeiten falls noetig installieren
if not exist "..\node_modules" (
  echo [2b] Installiere Frontend-Pakete im Hauptverzeichnis...
  call npm --prefix .. install || exit /b 1
)
if not exist "node_modules" (
  echo [2c] Installiere Tauri CLI in rust-tauri...
  call npm install || exit /b 1
)

:: 4. PC-schonend bauen (max. 2 parallele Rust-Jobs, niedrige Prioritaet)
echo [3/4] Starte Tauri Release-Build ^(CARGO_BUILD_JOBS=2, BelowNormal^)...
set "CARGO_BUILD_JOBS=2"
start "" /belownormal /b /wait cmd /c "npx tauri build"
set "BUILD_EXIT=%ERRORLEVEL%"

if not "%BUILD_EXIT%"=="0" (
  echo.
  echo [FEHLER] Tauri-Build ist mit Code %BUILD_EXIT% fehlgeschlagen.
  exit /b %BUILD_EXIT%
)

echo.
echo [4/4] Fertig. Ausgabe liegt unter:
echo   %cd%\target\release\bundle\nsis\
endlocal
