@echo off
cd /d "%~dp0"
where mvn >nul 2>nul
if errorlevel 1 (
  echo Maven chua co trong PATH. Mo pom.xml trong IntelliJ IDEA va Run TnDriveApplication.
  pause
  exit /b 1
)
mvn spring-boot:run
pause
