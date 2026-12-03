# KindPDF — Project Memory File

> This file is read by Claude at the start of every session.
> Keep it updated. It is the project's memory.
> Last updated: December 3, 2026 (session 11 — desktop app, signatures, 14px text; then real-use fixes: typing on the page, cut/copy/paste, Select tool)

---

## ⚠️ READ FIRST (updated Dec 3, 2026)

- **The project now lives in `C:\Dev\KindPDF`** (moved out of OneDrive on Dec 2, 2026 — OneDrive
  and build tools fight over files). The old OneDrive copy was renamed `KindPDF_OLD`; delete it
  once nothing is missing (mid-December 2026). Work only in `C:\Dev\KindPDF`.
- Three double-click scripts in the project root do everything (no PowerShell needed):
  - `start_kindpdf.bat` — start the dev servers (backend :5000 + React :3000) for testing
  - `save_to_github.bat` — `git add / commit / push`; the commit message comes from
    `commit_message.txt` (Claude writes it each session; git-ignored); result in `git_log.txt`
  - `build_exe.bat` — build + install the Windows desktop app (see "Desktop App" below)
- **Claude's file-copy rule:** when sending files to the PC, write them to a fresh folder first,
  wait, send, then verify every file on the PC (md5). A file sent right after being written can
  arrive as its previous version (this caused "reverted" files on Dec 2).
- The full code review + fix list is **`KindPDF_Code_Review_2026-12-02.md`** (project root and the
  claude.ai Project). Fix work follows its IDs (F-xx, B-xx, D-xx). Status of each is at its top.
- Dec 2, 2026 file loss: most files were deleted; restored from GitHub + surviving frontend, backend
  rebuilt from these notes. **Push to GitHub at the end of every session.**

---

## What KindPDF Is

An open source, self-hostable web-based PDF editor. Free to download
and run yourself. Also available as a paid hosted cloud version.

**The mission in one sentence:** Build the most beautiful, easiest-to-use
open source PDF editor in the world — so simple that a 75-year-old with
limited computer experience can sign a PDF in under 60 seconds without
asking for help.

**Business model:** Open core — free community edition on GitHub, paid
enterprise tier with advanced features, plus a $19/month hosted cloud
option for users who do not want to self-host.

---

## Non-Negotiable Design Rules

These apply to EVERY feature. Claude must follow all of these automatically.

1. Every button has an icon AND a text label. Never icon-only.
2. Plain English everywhere. No PDF jargon. Say "Hide text permanently"
   not "Apply redaction."
3. Confirmation dialog before any action that cannot be undone.
4. Undo is always available and always visible on screen.
5. Minimum **14px** text size everywhere in the UI — labels, buttons, hints,
   page numbers (lowered from 16px by the owner on Dec 3, 2026; everything was
   checked to meet it). High contrast. WCAG AA accessibility compliant.
   (Text the user types into the PDF itself, e.g. text-box font size, is content, not UI.)
6. Every tool has a tooltip explaining what it does in one plain sentence.
7. Never show a blank screen to a new user — empty states must guide them.
8. Success and error messages in plain English. Never show raw error codes.
9. All features work on mobile and tablet as well as desktop.
10. Multi-step tasks (like signing) use a clearly numbered guided flow:
    Step 1 of 3, Step 2 of 3, etc.
11. Never mention Adobe, Acrobat, or any third-party product in any user-
    facing message. If a PDF feature is not yet supported in KindPDF, say
    exactly that: "This feature is not yet supported in KindPDF." Then
    offer a plain-English workaround where one exists (e.g. for a Submit
    button: "Save your filled PDF and email it as an attachment instead").
    Do not tell the user to use a different app — just explain what to do.

**The Grandma Test:** Before any feature is considered done, ask: could
someone who rarely uses computers figure this out in 30 seconds without
help? If no — simplify it.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.11 (Docker) / 3.14 (Windows dev) + Flask |
| Frontend | React 19 (CRA / react-scripts 5) + Tailwind CSS 3.4 |
| PDF Rendering | PDF.js (pdfjs-dist v5.5.207) |
| PDF Manipulation | PyMuPDF (fitz) — pinned < 2.0 |
| Database | PostgreSQL (Docker) / SQLite fallback `backend/instance/kindpdf.db` (dev) |
| Auth | Flask-Login (Phase 2.1), SSO in Phase 3 |
| Deployment | Docker + docker-compose (web) · Windows desktop app (below) |
| Desktop app | pywebview 6 (own window via Microsoft Edge WebView2) + Waitress + PyInstaller 6 (folder build) |
| Payments | Stripe |
| License keys | Custom — built into app |

---

## Project Folder Structure
```
kindpdf/
├── backend/
│   ├── instance/          # SQLite DB + secret_key (NOT on GitHub)
│   ├── uploads/           # Temporary PDF storage (NOT on GitHub)
│   ├── venv/              # Python virtual environment (NOT on GitHub)
│   ├── app.py             # Flask server — all routes, models, auth
│   ├── Dockerfile         # Python 3.11 slim + Gunicorn container
│   └── requirements.txt   # Python dependencies (plain UTF-8)
├── packaging/             # Windows desktop app (Dec 3, 2026)
│   ├── kindpdf_desktop.py # launcher inside KindPDF.exe (window, server, logging)
│   ├── kindpdf.spec       # PyInstaller recipe
│   ├── kindpdf.ico        # app icon
│   ├── requirements-desktop.txt  # pywebview, waitress, pyinstaller
│   └── venv/ build/ dist/ # created by build_exe.bat (NOT on GitHub)
├── frontend/
│   ├── node_modules/      # React dependencies (NOT on GitHub)
│   ├── public/            # index.html, manifest.json, sw.js, icons/
│   ├── Dockerfile         # Node 20 build stage → nginx:alpine serve stage
│   ├── nginx.conf         # /api/ proxy to backend, .mjs MIME type, 50MB upload limit
│   └── src/
│       ├── App.js         # Root — home vs viewer, auth state, My Files, PWA banner
│       ├── index.js       # Entry point + service worker registration
│       ├── index.css      # Tailwind CSS imports
│       ├── api.js         # apiFetch() — every API call, plain-English errors
│       ├── rotateAnnotations.js  # keeps annotations on the page when a page is turned (B-09)
│       └── components/
│           ├── HomeScreen.js         # Drag and drop upload screen
│           ├── PDFViewer.js          # Main viewer — manages all state
│           ├── Toolbar.js            # Page nav, zoom, search, print, auth, My Files
│           ├── Sidebar.js            # Thumbnails + page management
│           ├── AnnotationToolbar.js  # Annotation tools toolbar
│           ├── StickyNoteOverlay.js  # Sticky notes (hover popup)
│           ├── TextBoxOverlay.js     # Text boxes (draggable, editable)
│           ├── SignatureModal.js     # 3-step signature wizard (draw/type/upload)
│           ├── SignatureOverlay.js   # Placed signatures (drag + resize)
│           ├── ConfirmDialog.js      # Reusable confirmation modal
│           ├── MergeModal.js         # 2-step "Insert another PDF" wizard
│           ├── PasswordModal.js      # Lock / unlock PDF
│           ├── FormOverlay.js        # AcroForm fields (text, checkbox, radio, dropdown)
│           ├── ButtonOverlay.js      # PDF push-buttons (Print, Submit, etc.)
│           ├── AuthModal.js          # Sign in / Create account (web version only)
│           ├── AccountControls.js    # Sign In / My Files / Sign Out (desktop: My Files only)
│           ├── MessageDialog.js      # Plain-English message box (replaces alert())
│           ├── UnsavedChangesDialog.js  # "Save your changes first?"
│           └── MyFilesModal.js       # My Files library
├── start_kindpdf.bat      # start dev servers
├── save_to_github.bat     # commit + push (message from commit_message.txt)
├── build_exe.bat          # build + install KindPDF.exe
├── .gitignore
├── CLAUDE.md
├── KindPDF_Code_Review_2026-12-02.md   # Review + prioritized fix list
├── KindPDF_Task_List.docx
├── docker-compose.yml
└── README.md
```

---

## Current Status

**Current Phase:** Phase 2 — Competitive Features (in progress)

Phase 0 ✅ · Phase 1.1–1.7 ✅ · Phase 2.1 (accounts) ✅ · Phase 2.2 (My Files) ✅ · PWA ✅
**Code review fixes:** sessions 1–4 ✅, plus F-09, B-04, B-09, F-18, D-02, F-26 ✅ (see review file)
**Desktop .exe:** ✅ built on Windows and in real use (Dec 3) — `build_exe.bat`
**Phase 2 complete:** ☐ No · **Phase 3 complete:** ☐ No

---

## What Is Working Right Now

- ✅ Flask backend runs on port 5000; React frontend on port 3000 (dev) — `start_kindpdf.bat`
- ✅ Home screen with drag and drop zone and Choose a File button; plain English errors for wrong file types
- ✅ PDF opens and renders with PDF.js; continuous scroll; page number updates while scrolling; jump to page
- ✅ **Big PDFs:** only pages within ~2 screens are drawn; far pages free their memory; correct-size placeholders (F-09). 300 pages ≈ 16 megapixels of canvas instead of ~2,400
- ✅ Zoom In / Out / Fit to Screen (widest page); editable zoom % (10–400); Ctrl+Scroll zooms the document
- ✅ Pan / grab-and-drag when no tool is active (no longer blocks clicks on form fields — F-26)
- ✅ Thumbnail sidebar (thumbnails load in batches); arrow keys follow on-screen page order
- ✅ Word search with match counter, prev/next, active match orange; works on pages not drawn yet; highlights survive zoom/rotation; Ctrl+F routed to KindPDF search
- ✅ Annotation toolbar: Highlight / Underline / Cross Out (line through the middle of lower-case letters), Add Note (sticky), Add Text (font, size, bold, italic, underline; style survives save + reopen), Draw (pen), Erase (Whole / Fine; one drag = one Undo)
- ✅ Undo / Redo (Ctrl+Z / Ctrl+Y); annotation coordinates normalized (survive zoom)
- ✅ **Turned pages:** annotations stay on the same words when a page is rotated (incl. page Undo/Redo) and save/reopen in the right place (B-09)
- ✅ Save As PDF — native PDF annotation objects; highlights merged; native Save As dialog
- ✅ Annotation round-trip — saved annotations reload as editable objects; **re-saving a reopened file no longer doubles them** (Dec 3)
- ✅ **Signatures** — 3-step wizard (Draw / Type / Upload); see-through background; very light KindPDF watermark (logo mark + name) behind the ink; optional "Electronically Signed on DD-MMM-YYYY" line; click to place, drag + resize; **saved as a KindPDF stamp annotation, so they reopen movable**, upright on turned pages, and survive Insert Another PDF (Dec 3)
- ✅ Page management — delete, rotate, reorder (incl. group drag), extract (display order, with edits), merge ("Insert Another PDF", keeps edits); staged until Save; separate page undo/redo
- ✅ Form filling (AcroForm text/checkbox/radio/dropdown/listbox), calculated fields, XFA banner, push-button overlays
- ✅ Password protection — Lock / Unlock (include edits, keep real file name); protected PDFs: Save / Print / forms / annotations work after entering the password; saved copies keep the password
- ✅ Print button + Ctrl+P — prints the edited PDF (signatures, notes, form values)
- ✅ Unsaved-changes protection — "Save your changes first?" (Save / Don't save / Cancel); browser "Leave site?" warning; desktop window asks before closing
- ✅ Plain-English messages everywhere (apiFetch, MessageDialog; backend never returns raw errors)
- ✅ Docker deployment (backend + frontend/nginx + PostgreSQL); relative /api paths; sw.js never cached long-term (D-02)
- ✅ PWA — manifest, service worker (network-first; offline opens the cached app; old build files pruned; API/uploads bypass it — F-18)
- ✅ User accounts (web version) — register / login / logout / me; Sign In on the home screen (F-22); Google/Apple = "coming soon" stubs
- ✅ My Files — list / open / rename / delete; Save to My Files (F-13); claim-on-login
- ✅ **Desktop mode (home PC):** no sign-in; one local user is signed in automatically; My Files always available (Dec 3)
- ✅ Old copies in `uploads/` cleaned up hourly (not in My Files + unused 24 h) (B-04)
- ✅ Non-English file names kept for display (B-07); 50 MB upload limit with a friendly message
- ✅ All UI text ≥ 14px (Dec 3)
- ✅ **Type right on the page** (Dec 3, from real use): Add Text shows only a blinking cursor — the text looks exactly as it will be saved (no box, no Done button, no hint line). Click elsewhere or Enter finishes (Shift+Enter = new line), Esc cancels, an empty box disappears. Font / size / colour / B I U can be changed while typing. Double-click (or click with Add Text on) edits with the cursor after the last letter
- ✅ **Add Text stays selected** after placing a box — click a field, type, click the next field, type
- ✅ **Select tool** (arrow, first button after ANNOTATE) puts any tool away; Esc does the same
- ✅ **Cut / Copy / Paste** for text boxes, notes, signatures and drawings: click to select (drawings: click on the line → dashed outline), Ctrl+C / Ctrl+X / Ctrl+V (pastes where the mouse is, any page) / Delete; right-click menu with Cut, Copy, Paste here, Edit (text and notes), Delete (ContextMenu.js). Undo works for all of it
- ✅ The page no longer jumps when the toolbar grows or shrinks (e.g. text style row appearing) — `keepPageStill` in PDFViewer.js

---

## What Is NOT Working / Known Issues

See `KindPDF_Code_Review_2026-12-02.md` for the full list. Open items:

- ☐ **Desktop app — still to confirm by hand:** Save As dialog, Print, the close warning and the single-window check inside the app window (the cloud tests can't run WebView2). The build and startup are confirmed (Dec 3)
- ☐ Touch devices can't use most tools (F-10) — matters for tablets/phones, less for the Windows app
- ☐ PDFViewer.js (~2,900 lines) and app.py (~1,800 lines) should be split up before Edit Text (F-21, B-16); add automated tests to the repo (D-05 — tests currently live only in Claude's workspace)
- ☐ Google and Apple sign-in — stubs only; need a live HTTPS domain (web version only)
- ☐ Docker CSS ("Tailwind missing") — very likely just a cached file; confirm with an Incognito window after `docker compose up --build`, then close
- ☐ Before public web hosting: B-05, B-06, B-14, D-01, D-03, D-04 (see review)
- ☐ Mac version — not planned for now (no Mac to build or test on). The pywebview approach works on Mac, so it's a later build, not a rewrite.

---

## Planned Features Not Yet Built

### Admin Panel (planned — Phase 3, web version)
Password-protected admin interface: user list (registration date, last login), deactivate/delete (with confirmation), reset password (temporary password emailed), basic stats (total users, signups this week/month). No third-party admin library. Add `is_admin` and `last_login` to User. Admin routes need login_required + is_admin check; admin account created via one-time CLI command (never public registration); all admin actions logged with timestamp + acting admin id.

### PDF Text Block Editing (planned — Phase 2 or 3)
**Timing decided Dec 2:** build AFTER the F-21 refactor (and F-10) — see review §6b for reasons and v1 scope.
Edit real PDF text (text-based PDFs only). Smart block grouping (font, size, color, column, line spacing). Base14 fonts only (Helvetica / Times / Courier families). Erase-and-rewrite: white rect over the original block, write new text with TextWriter. UI: "Edit Text" tool in AnnotationToolbar with caveat "Works best on simple documents. Complex layouts may not edit perfectly." Scanned blocks: not-allowed cursor + tooltip about OCR. Endpoints: GET /api/text-blocks/<filename>, POST /api/edit-text-block. Component: EditTextOverlay.js. (Font fidelity is limited because PDFs embed only font subsets — a format constraint.)

---

## Desktop App (Windows) — how it works (Dec 3, 2026)

- **Build:** double-click `build_exe.bat`. It sets up `packaging\venv` (first time), runs `npm run build`,
  runs PyInstaller with `packaging\kindpdf.spec`, installs to `%LOCALAPPDATA%\Programs\KindPDF`
  (replacing the old copy) and creates **KindPDF** shortcuts on the Desktop and in the Start menu.
  Log: `build_log.txt`. Close KindPDF before rebuilding (the script checks).
- **Run:** KindPDF.exe = `packaging\kindpdf_desktop.py`:
  - single instance (second double-click brings the open window forward)
  - backend served by Waitress on 127.0.0.1 only, port 51735 (or any free port)
  - Flask also serves the built React app (`KINDPDF_STATIC_DIR`) — one address, no port 3000
  - own window via pywebview + WebView2 (`gui='edgechromium'`, never Internet Explorer), starts maximized;
    "Save As" downloads show a Windows save dialog (`ALLOW_DOWNLOADS`)
  - closing with unsaved work → Windows Yes/No box (the app reports unsaved state to `POST /api/desktop/unsaved`)
  - if the window can't open → opens in the default browser + an "OK when finished" box
  - startup failure → plain-English message box + log
- **Desktop mode** (`KINDPDF_DESKTOP=1`): no sign-in; local user `me@this-computer.kindpdf` ("Me") is signed in
  automatically; `/api/auth/me` returns `desktop: true`; AccountControls shows only **My Files**.
- **User data:** `%LOCALAPPDATA%\KindPDF\` → `uploads\`, `instance\kindpdf.db` + `secret_key`, `webview\`
  (window storage), `kindpdf.log` (read this first when something goes wrong). Rebuilding never touches it.
  The desktop app starts with its own empty My Files (dev data in `backend\instance` is separate).
- **Debug:** set `KINDPDF_DESKTOP_DEBUG=1` before starting to get right-click → Inspect in the window.
- **Unsigned .exe:** Windows SmartScreen may say "Windows protected your PC" → More info → Run anyway.
- **Not done yet:** uninstaller (for now: delete `%LOCALAPPDATA%\Programs\KindPDF` and the two shortcuts),
  code signing, Mac build.

---

## Last Session Summary

**Date:** December 3, 2026 (session 11, Opus)

- **Desktop app build file:** `build_exe.bat` + `packaging/` (launcher, PyInstaller spec, icon, requirements).
  Verified in the cloud: PyInstaller build succeeds; the built program starts, serves the app,
  opens/saves PDFs; launcher test mode passes 10 browser checks (desktop mode, signatures, unsaved flag).
  Not yet run on Windows.
- **Desktop mode (no sign-in at home)** — backend `KINDPDF_DESKTOP`, `KINDPDF_DATA_DIR`, `KINDPDF_STATIC_DIR`.
- **Signatures:** saved as KindPDF stamp annotations (`_SIGNATURE_MARKER = 'kindpdf-signature'`;
  `_add_signature_stamp` writes the stamp box + an upright drawing matrix directly; `_signature_png` reads
  the original image back). Reopen movable, identical image, upright on 0/90/180/270° pages, survive merge.
  New look: transparent background, light KindPDF watermark, "Electronically Signed on DD-MMM-YYYY" (`composeSignature`
  in SignatureModal.js). Default placed width 200 pt.
- **Bug fix (found while doing signatures):** re-saving a reopened file doubled its annotations. The editor now
  sends `replaceFileAnnotations: true` when it loaded the file's annotations, and the backend removes the
  loadable kinds first (`_remove_loaded_annotations`). `/api/annotations` now answers with an error status on
  failure, so a failed load never wipes annotations.
- **14px minimum UI text** everywhere (text-xs → text-sm; Sidebar inline sizes; sidebar widened w-44 / w-56;
  font-size select w-20). Design rule 5 updated.
- Tests (in Claude's workspace): backend 32, rotation 32, cleanup 8, signatures 30, browser 15+9+7+7, desktop 10 — all pass.
- **First Windows build worked** (`build_exe.bat`, KindPDF started in 1.4 s, own window). Logs: `build_log.txt`, `%LOCALAPPDATA%\KindPDF\kindpdf.log`.
- **Real-use fixes the same day:** type right on the page (no box / Done), Add Text stays selected, Select tool + Esc, Cut / Copy / Paste / Delete + right-click menu for text, notes, signatures and drawings, page no longer jumps when the toolbar changes height. Browser tests: edit 21 + signature copy 5; all earlier suites still pass.

**Previous session:** December 2, 2026 afternoon (session 10, Opus) — F-26 (form text fields couldn't be
typed into: pan handler called preventDefault), B-09 (turned pages), F-09 (big PDFs), B-04 (cleanup),
F-18 + D-02 (service worker / sw.js caching); project moved to `C:\Dev\KindPDF`; old browser-installed
KindPDF app removed.

---

## Next Session Goal

1. Keep using the desktop app for real work and note anything awkward. Still to confirm inside the app window:
   Save As (save dialog), Print, close with unsaved changes (warning), open twice (single window).
   After code changes: `save_to_github.bat`, then `build_exe.bat` (close KindPDF first).
2. Then (pick one): F-10 touch support · F-21/B-16 refactor + D-05 tests in the repo · uninstaller.

---

## Session Log

| Date | What Was Accomplished |
|---|---|
| Dec 3, 2026 (s11) | Desktop app build file (build_exe.bat, packaging/) — first Windows build worked; desktop mode (no sign-in), movable watermarked signatures with "Electronically Signed on" date, fix doubled annotations on re-save, 14px minimum text; real-use fixes: type on the page, Add Text stays on, Select tool, cut/copy/paste + right-click menu |
| Dec 2, 2026 (s10) | F-26 form typing, B-09 turned pages, F-09 big PDFs, B-04 cleanup, F-18/D-02 service worker; moved project to C:\Dev\KindPDF |
| Dec 2, 2026 (s9) | Review sessions 1–4: unsaved-changes dialog, shared output pipeline (Print/Lock/Merge/Extract include edits), protected-PDF support, plain-English errors, home-screen Sign In, Italic, Save to My Files, eraser undo, search after zoom, lower Cross Out line |
| Dec 2, 2026 (s8) | File-loss recovery: restored from GitHub + local frontend; rebuilt Phase 2.1/2.2/claim backend; new requirements.txt; Docker CSS verified correct (cache theory); full code review written (KindPDF_Code_Review_2026-12-02.md) |
| (after Apr 17, date unknown) | Desktop .exe packaging attempted (not committed; lost). Failed with ERR_CONNECTION_REFUSED |
| April 17, 2026 (s7) | Bug fix — claim open file on login: POST /api/files/claim (deduplicates, strips UUID prefix, 401/404 guards); App.js handleAuthSuccess fires claim fire-and-forget if pdfFilename is set |
| April 17, 2026 (s6) | Phase 2.2 File Storage: UserFile model; upload creates UserFile for logged-in users; GET /api/files, DELETE /api/files/<id>, PATCH /api/files/<id>/rename, POST /api/files/<id>/save; MyFilesModal.js; My Files button in Toolbar; My Files link on HomeScreen; App.js wired |
| April 17, 2026 (s5) | PWA verification; CLAUDE.md housekeeping |
| March 31, 2026 (s4) | PWA support: manifest.json, icons (generate_icons.py), index.html meta tags, sw.js, SW registration, install banner; Admin Panel planned |
| March 31, 2026 (s3) | Phase 2.1: User accounts — SQLAlchemy User model, SQLite dev fallback, 6 auth endpoints; AuthModal.js; Toolbar auth controls; App.js session hydration + success banner; Edit Text plan |
| March 30, 2026 (s2) | Ctrl+Scroll zoom fix (useEffect dep `[pdfDoc]`); pan/grab-and-drag |
| March 30, 2026 | Docker CSS debugging — 4 attempted fixes (nginx .mjs split, devDeps→deps, NODE_ENV=development, .dockerignore) |
| March 26, 2026 | Phase 1.7: Docker, nginx proxy, relative API URLs, Adobe text purge, Print (blob iframe), Ctrl+P, horizontal scroll fix |
| March 25, 2026 | Phase 1.4 (forms) + 1.6 (passwords) + editable zoom; push-button overlay |
| March 24, 2026 | Phase 1.5 page management + bug fixes (rotation round-trip, compact thumbnails, auto-scroll, group drag) |
| March 23, 2026 | Annotation round-trip, Redo, Phase 1.3 Signature Tool + polish |
| March 20, 2026 | Phase 1.2 annotations + four polish rounds; native sticky notes; highlight opacity fix |
| March 18, 2026 | Phase 1.1 complete — continuous scroll, word search, Ctrl+F |
| March 12–13, 2026 | Phase 0 setup; Phase 1.1 viewer started |

---

## Key Decisions Made

| Decision | Reason |
|---|---|
| Name: KindPDF | Unique, memorable, conveys friendly/approachable philosophy |
| Open core model | Free community edition drives adoption; enterprise tier drives revenue |
| Web-based first, plus a Windows desktop app | Web works on any device; the .exe serves home users who just want an icon (Dec 3) |
| Flask + React | Proven, well-documented, Claude can build it reliably |
| Docker deployment | One command to self-host; industry standard |
| Senior-friendly UX as #1 priority | Biggest gap in current open source PDF tools; strong differentiator |
| GitHub username: Gotkens | Privacy — real name not exposed publicly |
| PWA over Electron | Much simpler, smaller, same end-user experience for desktop icon/launch |
| Desktop window: pywebview (WebView2), not Electron or Edge app mode | Real native window titled KindPDF, no browser visible; small; same code can later build a Mac app (Dec 3) |
| Windows only for now | No Mac available to build or test on (Dec 3) |
| No sign-in in the desktop app | One person per home PC; accounts are a hurdle for the target user. One local user, My Files always on (Dec 3) |
| Signatures saved as stamp annotations | Shown/printed by every reader, yet KindPDF can read the image back and make them movable again (Dec 3) |
| Signature look: transparent + light KindPDF watermark + "Electronically Signed on DD-MMM-YYYY" | Professional e-signature appearance; ink sits on the signature line (Dec 3). Note: it is an electronic signature image, not a certificate-based digital signature |
| Minimum UI text 14px (was 16px) | Owner's decision Dec 3; everything checked to meet it |
| Text is typed directly on the page, WYSIWYG | Owner's request from real use (Dec 3): a preview box + Done button felt unnatural |
| Add Text stays on; Select button / Esc to put tools away | Filling many fields shouldn't need a click on Add Text each time (Dec 3) |
| Signature tool still places one signature per click on Sign | Avoids accidental extra signatures; use Ctrl+C / Ctrl+V to repeat initials (Dec 3) |
| KindPDF's own clipboard for added items | Items can be pasted on any page; typing boxes keep normal text copy/paste (Dec 3) |
| Project folder outside OneDrive (C:\Dev\KindPDF) | Sync tools and build tools fight over files; git + GitHub is the backup (Dec 2) |
| Tailwind v3.4 not v4 | v4 removed the init command and changed config format |
| PDF.js worker from local node_modules | CDN version was mismatched |
| Continuous scroll architecture | Required for annotations — all pages must exist in DOM |
| Search highlights on overlay canvas | Keeps PDF render untouched; overlays easy to clear |
| Ctrl+F / Ctrl+P intercepted at window level | Canvas text isn't searchable by Chrome; Chrome's print prints the UI |
| Annotations saved as native PDF annotation objects | Real interactivity in other readers + round-trip editing |
| Highlight merge at save time only | Frontend keeps individual objects for undo granularity |
| Blob URL iframe for Print | Relative-URL iframes printed the React UI |
| Ctrl+Scroll useEffect dep `[pdfDoc]` | Scroll container doesn't exist during the loading spinner |
| Pan uses global window listeners | Keeps tracking when the cursor leaves the container |
| SQLite fallback for dev | No local PostgreSQL needed; Docker uses PostgreSQL (2-second connect test) |
| SECRET_KEY from env, else instance/secret_key | Sign-ins survive restarts; all Gunicorn workers share one key; never in git (Dec 2) |
| Auth via Flask-Login cookies | CRA proxy / nginx make /api same-origin — no CORS cookie config needed |
| Login is optional | Every PDF feature works without an account; accounts only for cloud features |
| Email/password + Google + Apple | Business users often can't use personal Google/Apple accounts |
| Service worker bypasses cache for /api | Never serve stale PDF data |
| File storage on local disk for now | S3 deferred to cloud deployment |
| Anonymous uploads unchanged | My Files only for signed-in users |
| All API calls use relative paths | Works in dev (CRA proxy), Docker (nginx) and a future single-origin .exe |
| nginx .mjs MIME type in its own location block | A types{} block inside a location replaces the whole MIME table |
| PyMuPDF pinned < 2.0 | 2.x deprecates `import fitz` — upgrade deliberately (Dec 2) |
| Edit Text and Admin Panel deferred | Designed above; not yet built |

---

## Pricing Tiers

| Tier | Price | Who It Is For |
|---|---|---|
| Community | Free | Individuals, hobbyists — self-host yourself |
| Pro | $99/year | Small businesses — adds storage, team accounts, support |
| Business | $499/year | Mid-size companies — adds SSO, audit logs, API |
| Enterprise | Custom / $10K+/yr | Large orgs — SLA, custom contract, security review |
| Hosted Cloud | $19/month | Anyone who does not want to self-host |

---

## Build Cost Tracking

| Phase | Estimated Cost | Spent So Far |
|---|---|---|
| Phase 0 — Setup | ~$2–4 | ~$2 |
| Phase 1 — MVP | ~$30–55 | ~$14 |
| Phase 2 — Features | ~$25–45 | (not tracked since March) |
| Phase 3 — Enterprise | ~$17–28 | $0 |
| **Total** | **~$74–132** | — |

---

## People and Resources

| Resource | Details |
|---|---|
| GitHub repo | github.com/Gotkens/kindpdf (pushes work through Windows Credential Manager since Dec 2, 2026) |
| Domain | Not yet purchased |
| Docker Hub | Not yet set up |
| Stripe account | Not yet set up |

---

## How to Start Each Session

1. Open `C:\Dev\KindPDF` and double-click **start_kindpdf.bat** (two windows open: backend and website)
2. When the second window says "webpack compiled", open http://localhost:3000
3. Give Claude this file (and the review file if fixing issues) with your session goal
4. To try the desktop app instead: double-click **build_exe.bat**, then use the KindPDF icon

---

## Before You Shut Down

**1. Push to GitHub (every session — this is your real backup):**
Double-click **save_to_github.bat** in `C:\Dev\KindPDF`. Claude writes the description into
`commit_message.txt` beforehand and checks `git_log.txt` afterwards.

**2. Update CLAUDE.md** — last session summary, next session goal,
session log, and anything new in the working/not working lists.
