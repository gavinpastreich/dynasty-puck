@echo off
REM The real auction from this Windows PC: docs/AUCTION_AT_HOME.md. Works once the address was typed the first time (step 4 there).
title Dynasty Puck auction: keep this window open
cd /d "%~dp0..\.."
node tools\auction-server\home.js
pause
