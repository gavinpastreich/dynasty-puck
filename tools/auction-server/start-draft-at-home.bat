@echo off
REM The prospect draft from this Windows PC: docs/DRAFT_AT_HOME.md. Works once the address was typed the first time (step 4 there), or at once where the auction ran.
title Dynasty Puck draft: keep this window open
cd /d "%~dp0..\.."
node tools\auction-server\home.js --draft
pause
