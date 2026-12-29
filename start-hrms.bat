@echo off
rem Runs the HRMS on this computer: http://localhost:8080
rem Your company is saved in the browser at exactly this address, so always open it the same way.
cd /d "%~dp0"
echo HRMS is running at http://localhost:8080  (close this window to stop it)
start "" http://localhost:8080/
python -m http.server 8080 --bind 127.0.0.1
