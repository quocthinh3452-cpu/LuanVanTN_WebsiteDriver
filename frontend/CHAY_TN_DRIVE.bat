@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo  TN DRIVE - FRONTEND NGHIEP VU - NEXT.JS V3
echo ==============================================
where node >nul 2>&1
if errorlevel 1 (
  echo Chua cai Node.js. Cai Node.js 20.9+ truoc khi chay.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Cai thu vien Next.js, React va icon...
  call npm install
  if errorlevel 1 (
    echo npm install that bai. Kiem tra ket noi mang va Node.js.
    pause
    exit /b 1
  )
)
echo Mo trinh duyet http://localhost:3000
call npm run dev
pause
