@echo off
REM KindPDF - save all changes to GitHub (git add / commit / push).
REM The save description is read from commit_message.txt (Claude updates that file).
REM Results are written to git_log.txt in this folder.
cd /d "%~dp0"
echo ==== %date% %time% ==== > git_log.txt
git add . >> git_log.txt 2>&1
if exist commit_message.txt (
  git commit -F commit_message.txt >> git_log.txt 2>&1
) else (
  git commit -m "KindPDF update" >> git_log.txt 2>&1
)
git push >> git_log.txt 2>&1
echo ==== exit code %errorlevel% ==== >> git_log.txt
