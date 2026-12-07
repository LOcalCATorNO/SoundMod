@echo off
setlocal
if "%~1"=="" (
  echo Drag an audio file onto recognize.bat.
  pause
  exit /b 1
)
where py >nul 2>nul || (echo Install Python 3.11 or 3.12 from python.org first. & pause & exit /b 1)
if not exist "%~dp0.venv\Scripts\python.exe" py -3 -m venv "%~dp0.venv"
"%~dp0.venv\Scripts\python.exe" -c "import faster_whisper" 2>nul || "%~dp0.venv\Scripts\python.exe" -m pip install faster-whisper
"%~dp0.venv\Scripts\python.exe" "%~dp0transcribe.py" "%~1"
pause
