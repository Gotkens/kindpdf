# KindPDF — Full Code Review & Fix Plan

**Date:** December 2, 2026 · **Reviewer:** Claude Opus 5.5
**Scope:** All frontend code (`frontend/src`, `frontend/public`), the restored backend (`backend/app.py`), and the Docker/nginx config.

> **How to use this report.** Each issue has an ID (F = frontend, B = backend, D = deploy/devops), a priority, the exact file and location, what goes wrong, how to fix it, and how to test the fix.
> To fix issues in a later session (Sonnet or Opus), paste: *"Read CLAUDE.md and KindPDF_Code_Review_2026-12-02.md. Fix issues [IDs] exactly as described. Do not change styling. After each fix, tell me how to test it."*
> Work in small batches (3–5 IDs per session) and commit and push to GitHub after each batch.
> Line numbers are approximate. Search for the function name if they've drifted.

---

## ✅ Progress update — Dec 2, 2026 (afternoon): Sessions 1–4 are DONE

Fixed and tested (33 automated backend checks + 24 automated browser checks, all passing):

| Session | IDs fixed |
|---|---|
| 1 | F-01, F-02, F-14 |
| 2 | Shared `build_output_doc()` pipeline, F-03, F-04, F-05, B-03, B-01 |
| 3 | F-11, F-12, B-02, B-07, B-12, B-13 |
| 4 | F-22, F-23, F-06, F-07, F-08, F-15, F-13 |
| Extra | **F-24** (Cross Out line too high, added at your request), **F-25** (text box font controls vanished right after placing a box, found while testing Italic) |

**Also done along the way:**
- **B-08:** text box style (font, size, bold, italic, underline) now survives save and reopen.
- **F-19:** the second PDF used by "Insert Another PDF" no longer appears as its own My Files entry.
- **F-20:** signing out closes My Files.
- **Part of B-04:** Save, Print, Lock, Unlock and Extract are built in memory, so no temp files are left in `uploads/`. Uploads are limited to 50 MB, with a friendly message.

**Behaviour changes to know about:**
- **Debug mode is now off by default (B-12).** For auto-reload while developing, start the backend with `$env:KINDPDF_DEBUG = "1"; python app.py`.
- **Saving keeps protection.** Saving a password-protected file keeps its password; Print uses an unlocked copy.
- **Merge keeps the user's work (F-05).** Notes, highlights, drawings and form values come back editable. Signatures become part of the page and can no longer be moved after a merge.
- **"Save to My Files" (F-13) stores each save as a new file** and keeps the old one on disk. Cleaning up old versions is part of B-04.

**F-24 detail:** the line used to sit at 55 % of the text box height from the top (along the tops of lower-case letters). It now sits at 72 %. In testing, the measured line ran at 58 % of the lower-case letter height, below your 2/3 limit. The same position is used on screen and in saved PDFs. Saved files mark their strike-throughs so reopening restores the full selection box.

**F-25 detail:** the click that placed a text box also "clicked the page", which deselected the new box and hid the Font / B / I / U controls until you clicked the box again. Fixed.

**F-26 (Dec 2, after sessions 1–4): fillable form text boxes couldn't be typed into. FIXED.** Checkboxes and drop-down lists worked, but clicking a text field never put the cursor in it. Cause: the drag-to-scroll handler on the page area (`handlePanMouseDown` in PDFViewer.js) called `preventDefault()` on every mouse-down when no tool was selected, which stops a text field from getting focus. Fix: that handler now ignores mouse-downs on inputs, selects, text areas, buttons, labels and links. Tested in the running app: typed a name, ticked a box, picked from a list, saved to My Files; the saved PDF holds all three values.

**B-09 (Dec 2): notes, highlights, drawings and signatures on turned pages. FIXED.**
- *Saving:* `_write_annotations` converts every on-screen position with `page.derotation_matrix` (called after the page's final rotation is set). Text boxes get `rotate=page.rotation` so they read upright. `get_annotations` converts back with `page.rotation_matrix`. Quads keep the on-screen orientation, so cross-out and underline lines run the way the user saw them.
- *On screen:* new `frontend/src/rotateAnnotations.js`. When a page's extra rotation changes (Rotate, or page-mode Undo/Redo), an effect in PDFViewer.js moves that page's annotations in every undo snapshot. Text boxes, sticky notes and signatures stay upright and follow the page; highlights and drawings turn with it. `pageDimensions` now also stores the file's own rotation (`rotate`).
- *Tested:* 32 backend checks (file turned 0°/90° × user turn 0/90/180/270; drawing, signature, cross-out positions in the saved PDF, plus save → reopen round trip). The same test fails on the old code. Browser test: a drawing turns with the page, Undo puts it back, and the saved PDF matches. The earlier 33 backend + 24 browser checks still pass.

**F-09 (Dec 2): big PDFs. FIXED** (touch support F-10 is still open).
- Only pages within about two screen-heights of the visible area are drawn (`nearPagesRef` + an IntersectionObserver with `rootMargin: '200% 0px'`). Every page box gets its exact size from `pageDimensions`, so the scrollbar and page positions are right before pages are drawn. Pages that move out of range free their four canvases (`releasePage`). `renderedPagesRef` remembers the zoom/rotation each page was drawn at, so only changed pages are redrawn.
- All canvases start at 0×0 (a blank canvas otherwise takes 300×150 pixels; 1,200 of them on a 300-page PDF).
- Search still finds matches on every page. "Next match" works out the page layout itself when the page hasn't been drawn yet, and the highlight appears as soon as the page draws.
- Sidebar thumbnails are handed to React in batches of 10 (it used to re-draw the whole sidebar after every thumbnail) and stored as JPEG.
- Not done: zoom debouncing. With only a few pages drawn, each zoom step is already cheap.
- Tested on a 300-page PDF: 2 pages drawn at the top (16 megapixels instead of about 2,400); jumping to the end draws pages 299–300 and frees page 1; zooming keeps it small; search counts both matches and "Next" goes to page 250 with the highlight shown.

**B-04 (Dec 2): old files piling up. FIXED.** `cleanup_old_files()` deletes files in `uploads/` that are not in anyone's My Files and haven't been used for 24 hours (change with the `KINDPDF_CLEANUP_HOURS` environment variable). `_mark_used()` refreshes a file's time stamp whenever it's opened, saved or printed, so open documents are never removed. It runs in the background at most once an hour, started by normal requests, with no scheduler needed (works the same in Docker and in an .exe). Replaced versions from "Save to My Files" and old merge copies are covered. 8 automated checks.

**F-18 + D-02 (Dec 2): offline support (`public/sw.js`). FIXED.**
- When online it was already network-first, so "stale screens after an update" was less of a risk than first thought. The real problems were these:
  - Offline, a page that wasn't cached produced a browser error. Page loads now fall back to the cached app shell (`/index.html`).
  - The cache grew forever, keeping every old `main.<hash>.js`. When a new build file is cached, older versions of the same file are now deleted.
  - API calls, uploads and saves went through the worker. They now bypass it entirely, as does any non-GET or other-site request.
- Cache name bumped to `kindpdf-v2`, so the old cache is deleted when the new worker activates.
- **D-02:** `nginx.conf` now serves `/sw.js` with `Cache-Control: no-cache` through an exact-match location. Hashed JS/CSS keep their 1-year cache.
- Tested with the real nginx config and Chrome: the worker controls the page, there's one versioned cache, an old build file is removed, opening a PDF works, and offline the app opens, including an address never visited. 6 checks.
- Side note: the PDF.js worker (`.mjs`) is also cached for 1 year. If its file name has no hash, a future pdfjs-dist upgrade could leave browsers on the old worker. Check this when upgrading.

**The "should do before the .exe" list is complete (B-09, F-09, B-04, F-18).** Next up: the .exe session (§2 checklist), after moving the project out of OneDrive and freeing disk space. Then F-10 touch support.

---

## ✅ Progress update — Dec 3, 2026 (session 11)

| ID / item | Status |
|---|---|
| §2 .exe rebuild | **Build file written** (`build_exe.bat`, `packaging/`): own window via pywebview/WebView2, Waitress on 127.0.0.1, Flask serves the React build, data in `%LOCALAPPDATA%\KindPDF`, single instance, close warning for unsaved work, browser fallback, log + plain-English errors, PyInstaller folder build, Desktop + Start menu shortcuts. Verified in the cloud (Linux build + launcher tests); **first Windows build pending**. Details in CLAUDE.md → "Desktop App". |
| Desktop mode | No sign-in on a home PC: one local user signed in automatically, My Files always on (`KINDPDF_DESKTOP=1`). |
| Signature round-trip (known issue) | **Fixed.** Signatures are saved as KindPDF stamp annotations and reopen movable; upright on turned pages; survive merge. 30 checks. |
| Signature look (request) | See-through background, very light KindPDF watermark, optional "Digitally signed on DD-MMM-YYYY". |
| **New bug found + fixed** | Re-saving a reopened file doubled its notes/highlights/drawings. Saving now replaces the annotations the editor loaded (`replaceFileAnnotations`), and `/api/annotations` answers with an error status on failure so a failed load can never wipe them. |
| F-16 (text size) | **Fixed with a 14px minimum** (owner lowered the rule from 16px). All UI text checked; sidebar slightly wider. F-17 (icon-only label on phones) still open. |

**Next up:** first Windows build + test; then F-10 (touch) or F-21/B-16 refactor with D-05 tests.

---

## 0. Executive summary

| Area | Status |
|---|---|
| Overall code quality | **Good.** The code is clean and very well commented, with a sensible architecture and consistent plain-English UX. |
| Biggest real-world risk | **Losing user work without warning.** Closing a file, opening another one, merging and refreshing all silently throw away annotations and signatures (F-01, F-02). Printing and locking also ignore the user's edits (F-03, F-04). |
| Biggest technical risk | **Performance on large PDFs.** Every page gets 4 full-size canvases and all pages render at once (F-09). |
| Security | Fine for a single person on localhost. **Not ready to host for the public** (B-04, B-05, B-06, B-12). |
| `.exe` "localhost refused to connect" | **Can't be diagnosed with confidence.** The `.exe` and its build script were lost with the other files (see §2). §2 lists the known causes and a checklist so the rebuilt `.exe` avoids all of them. |
| Docker "CSS missing" bug (open since March) | **Verified today: the current config builds and serves CSS correctly.** The "26 KB = broken" premise was wrong. Most likely the browser was reusing a cached bad copy (see §3). |

---

## 1. What happened today (Dec 2, 2026)

### 1.1 File loss
Most files in `KindPDF\` were deleted. **The folders were left in place but emptied**:
- `backend\` (including `venv` contents and the SQLite user database)
- the root files: `CLAUDE.md`, `README.md`, `docker-compose.yml`
- the files directly inside `frontend\` (like `package.json`), and `frontend\build\`
- all of `.git\` (history, refs and the objects folder)

**Survived:** `frontend\src`, `frontend\public`, `frontend\node_modules`.

Deleting files but keeping the folder tree is typical of a program or script, not a person using File Explorer. Candidates are a build or cleanup step run during the `.exe` work, a sync tool, or an AI agent command. Antivirus is unlikely: it removes individual flagged files, not entire source trees and `.git` folders.

### 1.2 What was restored
| File | Source |
|---|---|
| `frontend\src\*`, `frontend\public\*` | **Kept as-is.** These are the local April 17 versions, newer than GitHub. |
| `frontend\package.json`, `package-lock.json`, `Dockerfile`, `nginx.conf`, `.dockerignore`, `.gitignore`, `tailwind.config.js`, `postcss.config.js`, `README.md` | GitHub (Mar 30). Unchanged since then according to CLAUDE.md. |
| `README.md`, `KindPDF_Task_List.docx` | GitHub |
| `docker-compose.yml` | GitHub, plus a `SECRET_KEY` variable and updated comments |
| `.gitignore` | GitHub, plus `backend/instance/` (database and secret key must never go to GitHub) |
| `backend\Dockerfile` | GitHub |
| `backend\requirements.txt` | **Rewritten** as plain UTF-8, adding Flask-Login, Flask-SQLAlchemy and psycopg2-binary (Linux only). `PyMuPDF` is pinned below 2.0 because 2.x deprecates `import fitz`. |
| `backend\app.py` | **The GitHub version plus rebuilt Phase 2.1, Phase 2.2 and session 7 code**, written from the CLAUDE.md session notes. See 1.3. |
| `CLAUDE.md` | The April 17 Project copy plus a Dec 2 restoration entry. |

### 1.3 Backend code rebuilt today (in `app.py`)
- **Config:**
  - `SECRET_KEY` comes from the environment. Otherwise it's generated once and stored in `instance/secret_key`, so sign-ins survive restarts and all Gunicorn workers share one key.
  - The database is PostgreSQL if `DATABASE_URL` is reachable within 2 seconds; otherwise SQLite at `instance/kindpdf.db`.
  - Session cookies are HttpOnly with SameSite=Lax.
- **Models:**
  - `User` (id, email, password_hash, google_id, apple_id, display_name, created_at, is_active)
  - `UserFile` (id, user_id, original_filename, stored_filename, file_size, created_at, updated_at), with cascade delete
- **Changed route:** `POST /api/upload` now adds the file to My Files when the user is signed in. This step can fail without breaking the upload.
- **File routes:**
  - `GET /api/files`
  - `DELETE /api/files/<id>`
  - `PATCH /api/files/<id>/rename` (body: `new_name`)
  - `POST /api/files/<id>/save` (multipart field `file`)
  - `POST /api/files/claim` (works if called twice; strips the `{uuid}_` prefix for the display name)
- **Auth routes:**
  - `POST /api/auth/register` and `POST /api/auth/login`, both returning `{success, user_id, email, display_name}`
  - `POST /api/auth/logout`
  - `GET /api/auth/me` (always 200)
  - `POST /api/auth/google` and `POST /api/auth/apple` (501 stubs)
- **Tested today** with Flask's test client: register, duplicate-email check, me, upload while signed in, claim (twice), list, rename, save-version, logout, bad and good login, another user trying to delete (403), delete, and the Google stub. **All passed.**
- **Not identical to April:** wording of some error messages, and details I couldn't recover from the notes. The old user database is gone, so **test accounts must be created again.**

### 1.4 What YOU need to do on your PC (once)
I'm not allowed to write inside `.git`, and the broken `venv` must be recreated. In PowerShell:

```powershell
cd "C:\Users\newte\OneDrive\SteveM\SteveMDocs\Personal\Personal\AI Program\KindPDF"

# 1) Reconnect git to GitHub without touching your files
Rename-Item .git .git_broken
git init -b main
git remote add origin https://github.com/Gotkens/kindpdf.git
git fetch origin
git reset origin/main          # keeps all current files; history now matches GitHub
git status                     # shows the restored April work as "modified/untracked"

# 2) Recreate the Python environment
cd backend
Rename-Item venv venv_broken
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py                  # should print "using SQLite database at ...instance\kindpdf.db"

# 3) Frontend (second PowerShell window)
cd ..\frontend
npm install                    # quick check that node_modules matches package.json
npm start
```
Then test: upload, annotate, Save As PDF, create an account, check My Files, sign out and sign back in.
**When it works, push it** (`git add .`, `git commit -m "Restore April 17 work after file loss"`, `git push`). You'll need a new GitHub token. You can delete `.git_broken`, `venv_broken` and `copy_for_review.bat` afterwards.

---

## 2. The `.exe` "localhost refused to connect" (ERR_CONNECTION_REFUSED)

**Honest answer:** I can't tell you the cause with high confidence, because the `.exe`, its build script (`.spec` file, launcher, Electron files) and the code it was built from were all lost. GitHub has no packaging code either.

`ERR_CONNECTION_REFUSED` means **nothing was listening on that port at that moment.** That rules out "the page loaded but was broken". The server never started, stopped, or was on a different port than the one the browser opened. These are the known ways a packaged Flask + React app produces exactly that error. The current `app.py` would hit #1, #2 and #3 if packaged as-is.

| # | Cause | Why it fits |
|---|---|---|
| 1 | **Nothing serves the React app.** `app.py` only serves `/api/...`. In development, port 3000 is served by `npm start`, which doesn't exist inside an `.exe`. If the browser or the installed PWA shortcut opens `http://localhost:3000`, nothing is listening there, so the connection is refused. | Your PWA was installed from `localhost:3000` (April session), so that shortcut always opens port 3000. |
| 2 | **`app.run(debug=True)` (app.py line ~1766).** In a frozen `.exe` the debug reloader re-launches the program in a child process. This often exits or fails silently. Debug mode must never ship. | Common PyInstaller + Flask failure. |
| 3 | **The `.exe` crashes on startup, and the console was hidden** (`--noconsole`). Typical reasons: missing hidden imports (`flask_sqlalchemy`, `sqlalchemy.dialects.sqlite`, `fitz`/`pymupdf`), the `uploads`/`instance` folder resolving inside PyInstaller's temp folder, or the "PostgreSQL vs SQLite" check failing. | You'd see no error at all, just a refused connection. |
| 4 | **The browser opened before the server was ready.** The launcher opens the browser right away while Flask (plus PyMuPDF import and the database check) takes 2–5 seconds to start. | Refresh after 5 seconds would work. |
| 5 | **Windows Defender quarantined or blocked the `.exe`'s extracted files.** Unsigned PyInstaller `.exe` files are frequently flagged as false positives. | Check Windows Security → Protection history. |

### Checklist for rebuilding the `.exe` (do this as one dedicated session)
1. **Flask serves the built React app itself:** `static_folder=<bundle>/frontend_build`, plus a catch-all route returning `index.html`. Everything runs on **one origin** (e.g. `http://127.0.0.1:5000`), and the relative `/api` URLs keep working.
2. **Start with a production server** (`waitress` on Windows), **never** `debug=True`.
3. **Store data in a stable, writable place.** Uploads, the database and the secret key go in `%LOCALAPPDATA%\KindPDF\`, never next to `__file__`, which is a temp folder in a onefile build.
4. **Launcher:** start the server, wait until `GET /api/hello` answers (with a timeout), then open the browser. Write a log file to `%LOCALAPPDATA%\KindPDF\kindpdf.log` and show a plain-English error window on failure.
5. **Pick a free port** if 5000 is taken, and pass it to the browser URL.
6. **Use PyInstaller `--onedir`, not `--onefile`.** It starts faster, has fewer antivirus false positives and is easier to debug. Collect `pymupdf`, `sqlalchemy` and `flask_sqlalchemy` explicitly.
7. **Test on a clean Windows user account** before calling it done.
8. **Keep the `.spec` and launcher in git**, under `packaging/`.

---

## 3. Docker "Tailwind CSS missing" bug — new finding (verified)

I rebuilt the April frontend today with the same steps as the Dockerfile (`npm ci` then `react-scripts build`) and served it with the exact `nginx.conf` from GitHub:
- The CSS file is **29 KB** and **contains the Tailwind classes** (`bg-blue-600`, `rounded-2xl`, `min-w-max`, `shadow-2xl`…).
  **The "should be 200–400 KB" premise is wrong.** Tailwind v3 only outputs classes you actually use, so roughly 26–30 KB is normal and correct.
- nginx serves the CSS as `text/css`, JavaScript and the PDF.js worker (`.mjs`) as `application/javascript`, and `index.html` uncached. **All correct.**

**Most likely explanation:** an earlier `nginx.conf` sent CSS with the wrong type along with `Cache-Control: public, immutable` and a 1-year expiry. The March 30 fixes only changed config files, not `src`, so the CSS filename (a hash of its content) stayed the same. Chrome kept reusing its cached bad copy for a year and never asked again.

**To confirm:** run `docker compose up --build`, then open `http://localhost:3000` in an **Incognito window** (or press Ctrl+Shift+R with DevTools → Network → "Disable cache" ticked). If it's styled, the bug is closed. Remove it from CLAUDE.md's open issues.

**Related nginx issue found (D-01):** see §5.

---

## 4. The Good (keep doing this)

- **Architecture:** the split is clean. React UI → relative `/api` → Flask + PyMuPDF. Because all URLs are relative, the same code works with the CRA proxy, nginx and a future single-origin `.exe`.
- **Normalized annotation coordinates** (stored at scale 1). This is the right design: zoom never corrupts annotations.
- **Undo/redo** uses a simple, correct past/present/future model, with a separate stack for page operations. Page operations are staged until Save, so nothing touches the file until the user decides.
- **Careful React engineering:**
  - PDF.js render cancellation is handled.
  - StrictMode double-render is handled.
  - Stale closures are avoided with ref mirrors.
  - The temporal-dead-zone ordering problem is documented and handled.
- **Clever details:**
  - Highlight opacity stays "binary" (overlaps don't get darker) on screen and in the saved PDF.
  - Highlights are merged into line spans.
  - Annotations are saved as native PDF objects, so they work in other readers.
  - Opening a saved PDF reloads its annotations as editable objects.
  - The fallback for calculated form fields (`set_widget_value` with xref) is robust.
- **UX writing:**
  - Error messages are plain English and friendly.
  - Every error, loading and empty state is covered.
  - Password-protected PDFs prompt for the password instead of saying the file is "damaged".
  - XFA forms get an honest banner explaining they can't be filled yet.
- **Comments** explain *why* in almost every block, which is excellent for AI-assisted maintenance.
- **Safe file handling:** `secure_filename` on every path, plus Flask's `send_from_directory`, protect against path traversal.

---

## 5. Bugs and risks (prioritized)

**Priority key:**
- **P1:** can lose user work or break the core "sign a PDF" task. Fix first.
- **P2:** wrong behaviour users will notice.
- **P3:** polish, edge cases and code health.

### P1 — Fix first

**F-01 · No "unsaved changes" protection (data loss)**
- **Where:**
  - `Toolbar.js` ~108 ("Open Different File" → `App.handleClose`)
  - `App.handleOpenFileFromLibrary`
  - `PDFViewer.handleMergeComplete` (~1342)
  - the browser refresh and close-tab events
- **What happens:** all annotations, signatures, page changes and filled-in form values are discarded without asking. This breaks design rule #3, and it's the most likely way a 75-year-old loses a signed document.
- **Fix:**
  1. In `PDFViewer`, compute `isDirty = annotationHistory.past.length > 0 || pageHistory.past.length > 0 || formValuesChanged`. Track form changes with a `formDirty` flag set in `onFieldChange`.
  2. Lift it to App via an `onDirtyChange` prop.
  3. Before closing, switching files or merging, show the existing `ConfirmDialog` with three buttons: "Save my changes" (runs `handleSavePdf`, then continues), "Don't save" and "Cancel".
  4. While dirty, add `window.addEventListener('beforeunload', e => { e.preventDefault(); e.returnValue = ''; })`.
  5. Reset dirty after a successful save.
- **Test:** add a highlight → click "Open Different File" → the dialog appears. Refresh the page → the browser shows its "Leave site?" prompt.

**F-02 · Opening a different file can carry over the previous file's annotations**
- **Where:** `PDFViewer.js` load effect (~588–764). It resets page, form and password state but **never resets `annotationHistory`, `pdfDoc`, `activeTool`, `selectedTextBox`, `pendingSignature` or search state**. Annotations are only replaced when the new file has saved annotations (~668).
- **What happens:** opening a file from My Files while another is open shows file A's annotations on file B, and Save writes them into B.
- **Fix (simplest and most robust):** in `App.js`, render `<PDFViewer key={pdfFile} … />`. React then creates a fresh viewer for every file. Also add `setAnnotationHistory({past:[],present:{},future:[]})` and `setPdfDoc(null)` at the top of the load effect, which covers the merge path.
- **Test:** open A, highlight something, open B from My Files → B shows no highlight.

**F-03 · Print ignores the user's edits**
- **Where:** `PDFViewer.handlePrint` (~1937) fetches `activePdfUrl`, the unchanged original.
- **What happens:** signatures, annotations, filled fields, rotations and deletions **don't appear on paper**. For "sign and print", the core use case, this is a serious bug.
- **Fix:**
  1. Extract the request body building in `handleSavePdf` into `buildSavePayload()`.
  2. In `handlePrint`, POST that payload to `/api/save-annotations`, take the returned blob and print it in the iframe.
  3. Use an off-screen iframe (`position:fixed; right:0; bottom:0; width:0; height:0; border:0`) instead of `display:none`. Some browsers won't print hidden iframes.
- **Test:** sign a page → Print → the print preview shows the signature.

**F-04 · Lock PDF (password) and Unlock use the original file**
- **Where:** `PasswordModal.js` ~191/235 → `/api/protect-pdf`, `/api/unlock-pdf`
- **What happens:** the locked copy has no signatures or annotations. It downloads as `protected.pdf`, so the real filename is lost.
- **Fix:**
  - Backend: accept the save payload in `/api/protect-pdf`. Move the save steps into a helper, `build_output_doc(payload) -> fitz.Document`, then encrypt that document.
  - Frontend: pass `buildSavePayload()` and use `${base}_locked.pdf` / `${base}_unlocked.pdf` as the filename.
- **Test:** sign → Lock with password → open the download → the signature is there and the password is required.

**F-05 · Merge silently discards staged work and uses the wrong page positions**
- **Where:** `MergeModal.js` and `handleMergeComplete`
- **What happens:**
  - The merge runs on the original server file, then annotations and page edits are wiped.
  - The "After page N" list counts pages after deletions, but the merge uses original page numbers.
- **Fix:** before merging, if dirty (F-01), ask "Save your changes into the file first?". The better fix is a backend option to apply the payload first, using the `build_output_doc` helper from F-04, then insert the second PDF.
- **Test:** delete page 2, add a note, merge a file after page 1 → the note is kept and the insert position is right.

**B-01 · Encrypted PDFs: everything except viewing fails**
- **Where:** `app.py`: annotations (~444), form-fields (~1085), save-annotations (~654), extract (~937), merge (~1001) all call `fitz.open()` with no password.
- **What happens:** the PDF opens in the browser (PDF.js asks for the password), but **Save fails** with a raw error. Saved annotations and form fields silently don't load.
- **Fix:**
  1. Keep the password the user typed in the open prompt in PDFViewer state, in memory only.
  2. Send it as `password` in each request.
  3. On the backend, `if doc.needs_pass: if not doc.authenticate(pw): return 401` with a plain-English message.
- **Test:** open a locked PDF → add a note → Save works.

### P2 — Users will notice

**F-06 · Eraser makes one undo step per mouse movement**
- **Where:** `applyEraser` (~1752)
- **What happens:** one erase stroke needs dozens of Undo clicks.
- **Fix:** on mousedown, push one `past` snapshot and set `eraseGestureRef = true`. During the gesture, update `present` without pushing to `past`. On mouseup, clear the flag.
- **Test:** erase across 3 strokes in one drag → one Undo restores all 3.

**F-07 · Arrow keys and Page Up/Down use original page numbers after reorder or delete**
- **Where:** keyboard effect (~917)
- **Fix:** `const idx = pageOrder.indexOf(currentPage);`, then `scrollToPage(pageOrder[idx ± 1])`.
- **Test:** move page 3 to the top, press ↓ → it goes to the next page on screen.

**F-08 · Search highlights are wrong after zoom or on rotated pages**
- **Where:** `runSearch` (~1033)
- **What happens:** rectangles are computed at the current zoom with rotation 0. Zooming clears the overlay, and rotated pages are misaligned.
- **Fix:** store matches normalized (divide by scale) and compute them with the page's total rotation. Redraw from normalized rects at the end of `renderPage`, as is already done for annotations.

**F-09 · Performance: every page fully rendered with 4 canvases**
- **Where:**
  - the render effect (~844) and page markup (~2317)
  - `Sidebar.js`, which renders every thumbnail
- **What happens:** a 200–500 page PDF can use gigabytes of canvas memory, so pages go blank or the tab crashes. This is worst on tablets. Ctrl+scroll re-renders every page on every wheel tick.
- **Fix:**
  1. **Virtualize:** render only pages within about 2 screens of the viewport, using an IntersectionObserver with `rootMargin: '200% 0px'`.
  2. Keep a correctly sized placeholder `div` for every other page, using the dimensions already collected in `pageDimensions`. Free canvases that scroll away (`canvas.width = 0`).
  3. Create the cursor canvas only while the eraser is active.
  4. Debounce zoom re-rendering by about 150 ms, using CSS `transform: scale()` in the meantime.
  5. Load sidebar thumbnails lazily.
- **Search must keep working (requirement for this fix).** Search does **not** depend on drawn pages: `runSearch` (~1033) reads each page's text with `page.getTextContent()`, which comes from the PDF data, not the canvases. So it still finds and counts matches on every page, including ones that aren't drawn. What changes is drawing the yellow and orange highlights, because a page's highlight overlay only exists while that page is drawn. So:
  1. Keep matches stored per page in normalized coordinates (same change as F-08).
  2. Draw a page's highlights at the end of `renderPage`, so they appear as soon as the page scrolls into view.
  3. "Next match" should scroll to the page first; the highlight then draws itself.
  Text selection for the Highlight, Underline and Cross Out tools is unaffected, because you can only select on pages you can see.
- **Test:** open a 300-page PDF on a tablet → memory stays reasonable and scrolling is smooth. Then search for a word that appears on page 1 and page 250 → the counter shows all matches, and clicking next until page 250 scrolls there with the match highlighted in orange.

**F-10 · Touch devices: most tools don't work**
- **Where:** annotation canvas, pan, Sticky/TextBox/Signature overlays (all `onMouseDown/Move/Up`), and the Sidebar's HTML5 drag-and-drop.
- **What happens:** on phones and tablets you can't highlight, draw, pan, move a signature or reorder pages. This breaks design rule #9. `SignatureModal` already supports touch for drawing.
- **Fix:**
  - Switch to Pointer Events (`onPointerDown/Move/Up`, `e.currentTarget.setPointerCapture(e.pointerId)`) and add `style={{touchAction: activeTool ? 'none' : 'auto'}}` on canvases.
  - In the Sidebar, add "Move earlier" / "Move later" buttons (icon + label). These also help keyboard users.

**F-11 · Non-JSON error responses show a misleading "can't connect" message**
- **Where:** `HomeScreen.uploadFile`, `MergeModal`, `MyFilesModal`, `AuthModal` all `await res.json()` before checking.
- **What happens:** nginx's "413 too large" page or Flask's HTML 500 page makes `.json()` throw, so users see "Could not connect to KindPDF…" when the real problem is a file that's too big.
- **Fix:** create `src/api.js` with `apiFetch(url, opts)`. It checks `content-type`, maps 413 → "That file is too big — the limit is 50 MB.", maps 401 → "Please sign in again.", and always returns `{ok, status, data, error}`. Use it everywhere.

**F-12 · `alert()` used for errors, with raw error text**
- **Where:** `PDFViewer` (extract, save) and `MyFilesModal` (delete)
- **Fix:** add a small reusable `MessageDialog`, or a toast using the existing green-banner pattern in red. Never show `err.message` from the server (see B-02).

**F-13 · Save never updates My Files**
- **Where:** `/api/files/<id>/save` exists, but **no frontend code calls it.**
- **What happens:** signed-in users edit a file from My Files and save, but the library still has the old version.
- **Fix:** when the open file came from My Files (pass `fileId` into the viewer), show a second button, "Save to My Files" (icon + label). It POSTs the saved blob to `/api/files/<id>/save`. Keep "Save As PDF" for downloads.

**F-22 · Sign In is only possible once a document is open** *(added Dec 2, at your request)*
- **Where:** `App.js` ~247 renders `<HomeScreen onPdfLoaded currentUser onMyFilesClick />` with no sign-in props. The Sign In / Sign Out controls only exist in `Toolbar.js`, which only appears inside the PDF viewer.
- **What happens:** a new visitor can't create an account or open My Files from the home screen. They first have to open a PDF they don't care about.
- **Fix:**
  1. Pass `onSignInClick`, `onSignOutClick` and `onMyFilesClick` to `HomeScreen`, using the same handlers App already gives PDFViewer.
  2. Add a small top bar to the home screen that matches the viewer toolbar.
     - **Signed out:** a **Sign In** button (person icon + "Sign In" label, tooltip "Sign in or create a free account to save your files").
     - **Signed in:** the blue initials circle, the display name, **My Files** and **Sign Out** (icon + label each).
  3. Reuse the same button markup as `Toolbar.js`. Better still, move the auth controls into a shared `AccountControls.js` component used by both screens, so they never drift apart.
  4. Keep the existing "Or open a file from My Files" link under the drop zone.
- **Test:** open http://localhost:3000 with no file. Click **Sign In** → create an account → the green banner shows, and the top bar shows your name and **My Files**. Refresh → still signed in. Click **Sign Out** → the Sign In button returns.

**F-23 · Add Text needs an Italic option** *(added Dec 2, at your request)*
- **Where:** today only Bold and Underline exist.
  - `PDFViewer.js`: state at ~516–521, ref sync at ~578–579, new-box creation at ~1586, select-box sync at ~1846, handlers at ~1902–1913, props at ~2186
  - `AnnotationToolbar.js`: buttons at ~348–365
  - `TextBoxOverlay.js`: styling at ~182
  - `app.py`: textbox save at ~836
- **Fix (follow the existing Bold pattern exactly):**
  1. **PDFViewer.js:** add `isItalic` state and `isItalicRef`. Include `isItalic` when creating a text box, and sync it when a box is selected. Add `handleItalicChange`, which updates the selected box with `updateAnnotation(..., { isItalic })`. Pass `isItalic` and `onItalicChange` to AnnotationToolbar.
  2. **AnnotationToolbar.js:** add an **Italic** toggle between Bold and Underline. Use a slanted *I* icon with the label "Italic", tooltip "Make the text slanted." and `aria-pressed`. Keep the same styling as Bold.
  3. **TextBoxOverlay.js:** `fontStyle: ann.isItalic ? 'italic' : 'normal'`.
  4. **app.py** (when saving into the PDF): choose the font from both flags.
     - Helvetica family: `helv` (regular), `hebo` (bold), `heit` (italic), `hebi` (bold italic)
     - Times family: `tiro`, `tibo`, `tiit`, `tibi`
     - Courier family: `cour`, `cobo`, `coit`, `cobi`
  5. **Round-trip:** store `isItalic` with the other style settings (see B-08) so it survives save and reopen.
- **Test:** Add Text → type → click **Italic** → the text slants. Combine with Bold. **Save As PDF**, open the saved file in another PDF reader → it's italic. Reopen it in KindPDF → still italic and editable (after B-08).

**B-02 · Raw exception text and stack traces are sent to the browser**
- **Where:** upload (~434) returns `'trace': traceback.format_exc()`. Every other route returns `f'...{str(e)}'`.
- **What happens:** this breaks design rule #8 and exposes server internals.
- **Fix:** log the real error with `app.logger.exception(...)` and return only friendly text, e.g. "Something went wrong while saving. Please try again."

**B-03 · Extract Pages ignores edits and uses click order**
- **Where:** `extract_pages` (~937) and `PDFViewer.handleExtractPages` (~1306)
- **What happens:** extracted pages come out in the order they were *clicked*, not the order in the document, and without rotations or annotations.
- **Fix:** frontend sends `pageOrder.filter(p => selectedPages.has(p))`. The backend applies the same payload as Save (via the helper from F-04), then `select()`.

**B-04 · Output files pile up forever in `uploads/`**
- **Where:** every save, extract, merge, protect, unlock and fill writes a new file. Anonymous uploads are never removed.
- **Fix:**
  - Return generated PDFs from memory (`send_file(io.BytesIO(doc.tobytes(garbage=4, deflate=True)), download_name=…)`) instead of writing them to disk.
  - Add a cleanup job: on startup and every hour, delete files older than 24 hours that aren't in `user_files`.
  - Set `app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024` to match nginx.

**B-05 · Anyone with a filename can read any file**
- **Where:** `serve_pdf` (~438) and every route that takes a `filename`
- **What happens:** UUIDs make guessing impractical. But output names like `annotated_{name}` are predictable, and files in My Files aren't protected by login at all. This is fine on your own PC, **not OK for the hosted version.**
- **Fix (before any public hosting):** for files that belong to a user, check `current_user` owns them. For anonymous files, keep a list of allowed filenames in the session (`session['files']`) and check it.

**B-06 · CORS reflects any origin with credentials**
- **Where:** `CORS(app, supports_credentials=True)` (~60)
- **What happens:** with credentials allowed, flask-cors echoes back whatever origin calls the API. The `SameSite=Lax` cookies limit the damage, but it isn't needed: every setup is same-origin.
- **Fix:** remove CORS entirely, or restrict it to a list from an environment variable (`CORS(app, origins=os.environ.get('KINDPDF_ORIGINS','').split(','), supports_credentials=True)`).

**B-07 · Non-English filenames turn into "pdf"**
- **Where:** upload (~386) uses `secure_filename(file.filename)` both as the stored name **and** as the display name. `secure_filename("报告.pdf")` returns `"pdf"`, and "Résumé.pdf" becomes "Resume.pdf".
- **Fix:** store the file as `{uuid}.pdf`. Keep the real name, truncated and with path characters stripped, as the display name (`original_name` / `UserFile.original_filename`).

**B-08 · Text box styling is lost when saved and reopened**
- **Where:** save-annotations, textbox branch
- **What happens:** `fontFamily` and `isUnderline` are ignored, and bold is mapped to Helvetica-Bold only. On re-open, bold, underline and font family are lost.
- **Fix:** store `{fontFamily,isBold,isItalic,isUnderline,fontSize}` as JSON in the annotation's `subject` (or `/NM`) and read it back in `get_annotations`. Map families to Base14 fonts where possible.

**B-09 · Annotations on rotated pages land in the wrong place** (already known)
- **Fix:** frontend coordinates are in *rotated* view space, while PyMuPDF uses unrotated page space. Convert each point with `fitz.Point(x, y) * page.derotation_matrix` before writing, and apply `page.rotation_matrix` when reading back.

### P3 — Polish and code health

| ID | Where | Issue | Fix |
|---|---|---|---|
| F-14 | `applyEraser` ~1802 | Pieces split by the fine eraser get ids `${id}-s${i}`, which can repeat after more erasing (duplicate React keys) | Use a fresh `ann-${Date.now()}-${Math.random()}` id for each piece |
| F-15 | `fitToScreen` ~945 | Uses page 1 width and ignores rotation; zoom minimum is 0.3 for the buttons but 0.1 for Ctrl+scroll | Use the widest visible page and its rotation; one shared `MIN_ZOOM` constant |
| F-16 | Many components | `text-sm` / `text-xs` (14 px / 12 px) on banners, the sticky-note popup, hints and the "Open Different File" label | Rule #5 says at least 16 px. Bump body text to `text-base` (a small visual change; do it when you're ready) |
| F-17 | `Toolbar.js` ~114 | "Open Different File" label is `hidden sm:inline`, so it's **icon-only on phones** | Breaks rule #1. Show a short label ("Close") on small screens |
| F-18 | `sw.js` | Offline fallback can return `undefined` (an error). The `/api` branch wraps `fetch` unnecessarily. The cache name never changes | `return;` for `/api`. For page loads, fall back to the cached `/index.html`. Version the cache name |
| F-19 | `MergeModal` | When signed in, the second PDF is added to My Files as its own entry | Send `?library=0` on that upload and skip creating `UserFile` |
| F-20 | `App.js` | Sign-out doesn't close My Files or reset the open file's link to the account | Close modals on sign-out |
| F-21 | `PDFViewer.js` | 2,788 lines in one component | Split into `usePdfDocument`, `useAnnotations` (history + eraser), `usePageManagement`, `useSearch`, `useFormFields`, plus `ButtonActionDialog` and `PdfPasswordPrompt` components. No behaviour change; makes every later fix safer |
| B-10 | `get_form_fields` ~1128 | Reads every PDF object to detect XFA, which is slow on big files | Check only the catalog: `doc.xref_get_key(doc.pdf_catalog(), "AcroForm/XFA")` |
| B-11 | `save_form` ~1319 | Endpoint is no longer used (Save includes `formValues`) | Delete it, or keep it and mark it deprecated |
| B-12 | `app.run(debug=True)` ~1766 | Debug mode includes the Werkzeug debugger, which can run code on the server | `debug=os.environ.get('KINDPDF_DEBUG')=='1'` |
| B-13 | `merge_rects_into_lines` ~249 | First `sorted(...)` line is dead code | Delete the line |
| B-14 | Auth | No rate limiting on login, no password reset, no email verification | Before public launch: Flask-Limiter on `/api/auth/*`; reset flow in the Phase 3 admin work |
| B-15 | `import fitz` | PyMuPDF 2.x deprecates the `fitz` name (pinned below 2 for now) | Later: `import pymupdf as fitz` in one place |
| B-16 | `app.py` | 1,770 lines in one file | Split into Flask Blueprints: `pdf_routes.py`, `form_routes.py`, `auth_routes.py`, `file_routes.py`, `models.py`, `pdf_ops.py` (shared `build_output_doc`) |
| D-01 | `nginx.conf` | Server-level `add_header` (nosniff, X-Frame-Options, Referrer-Policy) is **ignored** in every location that has its own `add_header`. **No response actually gets the security headers** (verified today) | Repeat the three headers in each location, or move them into an `include` snippet |
| D-02 | `nginx.conf` | `sw.js` gets `Cache-Control: public, immutable` for 1 year, which can make service-worker updates slow | Add `location = /sw.js { add_header Cache-Control "no-cache"; }` |
| D-03 | `docker-compose.yml` | Hard-coded database password and placeholder `SECRET_KEY`; port 5432 exposed | Move to a `.env` file (git-ignored); remove the 5432 and 5000 host ports for production |
| D-04 | Git | `.claude/worktrees/amazing-ardinghelli` is committed as a broken submodule entry | `git rm --cached .claude/worktrees/amazing-ardinghelli` and add `.claude/` to `.gitignore` |
| D-05 | Testing | There are no automated tests | Add `backend/tests/test_api.py` (pytest + Flask test client, like the checks run today) and 3–4 React Testing Library tests for the dirty-check and save payload |

---

## 6. Bigger improvements (product level)

1. **Protect your work (top priority after today):**
   - Push to GitHub after every working session (renew the token).
   - Consider moving the code folder **out of OneDrive**, e.g. `C:\Dev\KindPDF`, and rely on git + Carbonite. Sync tools and git often fight each other, and AI agents running cleanup commands in synced folders is how bulk deletions spread.
   - Keep the `.exe` packaging in git.
2. **A single "build the output PDF" pipeline on the backend.** Save, Print, Lock, Extract and Merge should all apply the same staged edits first (fixes F-03, F-04, F-05 and B-03 at once).
3. **"Save to My Files" and auto-save drafts for signed-in users.** This removes the scariest data-loss moments for the target user.
4. **Single-origin desktop build** (see §2). The same Flask-serves-React setup also simplifies Docker: nginx becomes optional.
5. **Accessibility pass:**
   - 16 px minimum everywhere
   - icon + label on small screens
   - keyboard alternatives for drag actions
   - focus trapping in modals
   - `aria-live` for errors
6. **Before hosting publicly:** fix B-04, B-05, B-06, B-12, B-14 and D-01, D-03; set up HTTPS; schedule backups for PostgreSQL and uploads.

---

## 6b. Feature request: "Edit Text" (change the PDF's own words) — when to build it

**Recommendation: later, not now.** It's realistic for KindPDF, but it's the hardest feature on the roadmap and it touches the same code the P1 fixes and the refactor change. The plan is already written in CLAUDE.md under "PDF Text Block Editing". Build it **after sessions 1–7 below** (data-loss fixes, a single output pipeline, performance and touch support, and splitting PDFViewer.js into smaller files). Then do it as its own 2–3 sessions.

Why wait:
1. **PDFViewer.js is 2,800 lines.** Adding a new editing layer before the refactor (F-21) makes every later fix riskier.
2. **Edit Text needs the single output pipeline** (F-03, F-04, F-05, B-03). Otherwise edited text would again be missing from Print, Lock and Extract.
3. **Results are limited by the PDF format.** Most PDFs embed only the letters they use, in their own fonts. KindPDF can only rewrite text in the 12 standard fonts (Helvetica, Times, Courier and their bold and italic versions), so edited lines often won't match the surrounding text exactly. Scanned pages can't be edited at all without OCR (Phase 2 task list). For the "Grandma Test", that needs a very clear explanation in the UI.
4. **It has to work on touch screens** (F-10) and with virtualized pages (F-09). Building it after those avoids doing it twice.

**Suggested scope for version 1:**
- one text block at a time
- only text-based pages
- a side panel with a plain text box and **Save change** / **Cancel** buttons
- the original block is covered and rewritten in the closest standard font
- an **Undo** entry for each edit
- the warning "Works best on simple documents. Complex layouts may not edit perfectly."
- scanned areas show a "can't edit" cursor and a tooltip

## 7. Suggested order of work

| Session | IDs | Why |
|---|---|---|
| 0 ✅ | §1.4 steps, then push to GitHub | Get back to a safe, working baseline |
| 1 ✅ | F-02, F-01, F-14 | Stop data loss |
| 2 ✅ | Backend `build_output_doc` helper, F-03, F-04, F-05, B-03, B-01 | All outputs include the user's edits |
| 3 ✅ | F-11, F-12, B-02, B-07, B-12, B-13 | Plain-English errors everywhere; quick fixes |
| 4 ✅ | F-22, F-23, F-06, F-07, F-08, F-15, F-13 (+ F-24, F-25, F-26, B-09) | Sign in from the home screen, Italic, usability bugs, Save to My Files |
| 5–6 | F-09 ✅, F-10 | Performance ✅ and touch support (biggest jobs) |
| 7 | F-21, B-16, D-05 | Refactor plus tests, so future work is safer |
| 8 🔶 | §2 checklist | Rebuild the `.exe` properly — build file done Dec 3; first Windows build pending |
| 9–11 | §6b Edit Text | New feature, built once the code is split up and the output pipeline exists |
| Before launch | B-04 ✅, B-05, B-06, B-14, D-01, D-02 ✅, D-03, D-04, F-16 ✅ (14px), F-17, F-18 ✅ | Security and polish |
