@echo off
REM ============================================================
REM  前端构建脚本：Node 16 + vue-cli 4.5（老项目，Node 18+ 会报 OpenSSL 错误）
REM  构建产物 dist\ 需要再复制到 ..\SpringBoot\src\main\resources\static\
REM ============================================================
cd /d %~dp0

call nvm use 16.20.2
if errorlevel 1 (
  echo [ERROR] nvm 切换 Node 16 失败，请先执行： nvm install 16.20.2
  exit /b 1
)

call npx vue-cli-service build

if errorlevel 1 (
  echo [ERROR] 构建失败
  exit /b 1
)

echo.
echo [OK] 构建完成，正在复制到后端静态目录...
xcopy /E /Y /I dist "..\SpringBoot\src\main\resources\static" >nul
echo [OK] 已复制，接下来重新打包后端：..\SpringBoot\build.bat
