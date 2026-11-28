@echo off
cd /d "%~dp0"
where mvn >nul 2>nul
if errorlevel 1 (
  echo Maven chua co trong PATH. Dung Maven tool window trong IntelliJ de chay package.
  pause
  exit /b 1
)
mvn clean package
pause
