@echo off
REM KindPDF - save all changes to GitHub (git add / commit / push).
REM Results are written to git_log.txt in this folder.
cd /d "%~dp0"
echo ==== %date% %time% ==== > git_log.txt
git add . >> git_log.txt 2>&1
git commit -m "Review sessions 1-4: unsaved-changes dialog, edits in print/lock/merge/extract, protected PDFs, home sign-in, italic, save to My Files, lower cross-out line, plain-English errors" >> git_log.txt 2>&1
git push >> git_log.txt 2>&1
echo ==== exit code %errorlevel% ==== >> git_log.txt
