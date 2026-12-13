@echo off
chcp 65001 >nul
title Agulha - servidor do jogo
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js nao encontrado. Instale em https://nodejs.org & pause & exit /b 1)
echo Abrindo a apresentacao no navegador...
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:8080"
echo Deixe esta janela aberta durante a apresentacao. Feche-a para encerrar o jogo.
node server\agulha_jogo.mjs
echo.
echo O servidor parou. Se apareceu "EADDRINUSE", ele ja esta aberto em outra janela.
pause
