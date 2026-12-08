@echo off
rem HAK Luong Offline - Goi nghiem thu Windows QA. Chay tren MAY AO WINDOWS rieng (khong phai may luong).
rem Khong tat Defender/SmartScreen/UAC. Chi dat ExecutionPolicy cho rieng tien trinh nay.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN_QA.ps1" -Phase Auto
echo.
echo Xong. Ket qua da loc: %~dp0evidence  (xem README_QA_VI.md)
pause
