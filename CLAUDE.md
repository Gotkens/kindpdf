# KindPDF — Project Memory File

> This file is read by Claude at the start of every session.
> Keep it updated. It is the project's memory.
> Last updated: December 2, 2026 (session 9 — review sessions 1–4 fixed)

---

## ⚠️ READ FIRST (Dec 2, 2026)

- On Dec 2, 2026 most files in the local KindPDF folder were found deleted (folders left empty).
  The project was restored from GitHub (Mar 30) + surviving `frontend/src` and `frontend/public`
  (April 17), and the Phase 2.1 / 2.2 / session-7 **backend was rebuilt** from this file's notes.
- A full code review with a prioritized fix list is in **`KindPDF_Code_Review_2026-12-02.md`**
  (project root and the claude.ai Project). Fix work should follow its IDs (F-xx, B-xx, D-xx).
- The `.exe` build (done after April 17, never committed) was lost. Rebuild it using §2 of the review.
- **Push to GitHub at the end of every session.** The GitHub copy was 8 months behind when the loss happened.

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
5. Minimum 16px body text size. High contrast. WCAG AA accessibility
   compliant.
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
| Deployment | Docker + docker-compose |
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
├── frontend/
│   ├── node_modules/      # React dependencies (NOT on GitHub)
│   ├── public/            # index.html, manifest.json, sw.js, icons/
│   ├── Dockerfile         # Node 20 build stage → nginx:alpine serve stage
│   ├── nginx.conf         # /api/ proxy to backend, .mjs MIME type, 50MB upload limit
│   └── src/
│       ├── App.js         # Root — home vs viewer, auth state, My Files, PWA banner
│       ├── index.js       # Entry point + service worker registration
│       ├── index.css      # Tailwind CSS imports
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
│           ├── AuthModal.js          # Sign in / Create account
│           └── MyFilesModal.js       # My Files library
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
**Phase 2 complete:** ☐ No · **Phase 3 complete:** ☐ No
**Desktop .exe:** ☐ Lost on Dec 2 — must be rebuilt (see review §2)

---

## What Is Working Right Now

- ✅ Flask backend runs on port 5000; React frontend on port 3000 (dev)
- ✅ Home screen with drag and drop zone and Choose a File button; plain English errors for wrong file types
- ✅ PDF opens and renders with PDF.js; continuous scroll; page number updates while scrolling; jump to page
- ✅ Zoom In / Out / Fit to Screen; zoom persists; editable zoom % (10–400); Ctrl+Scroll zooms the document
- ✅ Pan / grab-and-drag when no tool is active
- ✅ Thumbnail sidebar; arrow key navigation; horizontal scroll at high zoom (min-w-max)
- ✅ Word search with match counter, prev/next, active match orange; Ctrl+F routed to KindPDF search
- ✅ Loading spinner; plain English error screen if PDF fails to load; mobile responsive layout
- ✅ Annotation toolbar: Highlight / Underline / Cross Out (browser-style selection, 4 colors + custom), Add Note (sticky), Add Text (font, size, bold, underline), Draw (pen), Erase (Whole / Fine with circle cursor)
- ✅ Undo / Redo (Ctrl+Z / Ctrl+Y); annotation coordinates normalized (survive zoom)
- ✅ Save As PDF — native PDF annotation objects; highlights merged (no opacity stacking); native Save As dialog
- ✅ Annotation round-trip — saved annotations reload as editable objects
- ✅ Signature tool — 3-step wizard (Draw / Type / Upload), optional date stamp, click to place, drag + resize; saved as image
- ✅ Page management — delete, rotate, reorder (incl. multi-page group drag, auto-scroll), extract, merge ("Insert Another PDF"); staged until Save; separate page undo/redo
- ✅ Form filling (AcroForm text/checkbox/radio/dropdown/listbox), calculated fields, XFA detection banner, push-button overlays (Print works; others show honest "not yet supported" dialog)
- ✅ Password protection — Lock / Unlock; password prompt on opening protected PDFs
- ✅ Print button + Ctrl+P (blob iframe — prints the PDF, not the UI)
- ✅ Docker deployment (backend + frontend/nginx + PostgreSQL); all API calls use relative /api paths
- ✅ PWA — manifest, service worker (network-first, API bypass), install banner
- ✅ User accounts (Phase 2.1) — register / login / logout / me, werkzeug password hashing, SQLite fallback, AuthModal, toolbar auth controls, session hydration, green success banner. Google/Apple = "coming soon" stubs (501)
- ✅ My Files (Phase 2.2) — UserFile model; uploads by signed-in users auto-added; list / open / rename / delete; claim-on-login for a file already open (session 7)
- ⚠️ Backend for 2.1 / 2.2 / claim was REBUILT on Dec 2 from these notes; click-tested by the user on Windows (works).
- ✅ Unsaved-changes protection — "Save your changes first?" dialog (Save / Don't save / Cancel) before closing or switching files; browser warns on refresh/close (F-01)
- ✅ Every output includes the user's edits — Save, Print, Lock, Unlock, Extract and Merge share one backend pipeline (build_output_doc) (F-03/04/05, B-03)
- ✅ Password-protected PDFs: Save / Print / forms / annotations work after entering the password; saved copies keep the password (B-01)
- ✅ Sign In / My Files / Sign Out on the home screen (F-22, shared AccountControls component)
- ✅ Save to My Files button (signed-in users) (F-13)
- ✅ Italic for Add Text; text box style survives save + reopen (F-23, B-08)
- ✅ Cross Out line through the middle of lower-case letters (F-24)
- ✅ One erase drag = one Undo; arrow keys follow on-screen page order; search highlights survive zoom/rotation; Fit fits the widest page (F-06/07/08/15)
- ✅ Plain-English messages everywhere: shared apiFetch() helper, MessageDialog instead of alert(), backend never returns raw errors (F-11, F-12, B-02)
- ✅ Non-English file names kept for display (B-07)

---

## What Is NOT Working / Known Issues

See `KindPDF_Code_Review_2026-12-02.md` for the full prioritized list (F-01 … D-05). Highlights:

- ☐ Performance on large PDFs (all pages rendered, 4 canvases each) (F-09); touch devices can't use most tools (F-10) — NEXT (review sessions 5–6)
- ☐ Old versions saved by "Save to My Files" stay on disk until cleanup is built (B-04)
- ☐ Signatures become part of the page after "Insert Another PDF" (can't be moved afterwards)
- ☐ Google and Apple OAuth — stubs only; need a live HTTPS domain
- ☐ Signature round-trip — signatures are flat images and don't reload as editable overlays
- ☐ Annotations on rotated pages can shift (B-09)
- ☐ Desktop .exe — lost; previously failed with ERR_CONNECTION_REFUSED (cause unknown — see review §2)
- ☐ **Docker CSS ("Tailwind missing")** — Dec 2 finding: the current config builds a correct 29 KB CSS file WITH Tailwind classes and nginx serves it as text/css (verified). The "should be 200–400 KB" assumption was wrong. Most likely cause was the browser re-using a cached bad copy (immutable, 1-year cache headers). **Confirm with an Incognito window after `docker compose up --build`, then close this issue.**

---

## Planned Features Not Yet Built

### Admin Panel (planned — Phase 3)
Password-protected admin interface: user list (registration date, last login), deactivate/delete (with confirmation), reset password (temporary password emailed), basic stats (total users, signups this week/month). No third-party admin library. Add `is_admin` and `last_login` to User. Admin routes need login_required + is_admin check; admin account created via one-time CLI command (never public registration); all admin actions logged with timestamp + acting admin id.

### PDF Text Block Editing (planned — Phase 2 or 3)
**Timing decided Dec 2:** build AFTER review sessions 1–7 (data-loss fixes, shared output pipeline, F-09/F-10, F-21 refactor) — see review §6b for reasons and v1 scope.
Edit real PDF text (text-based PDFs only). Smart block grouping (font, size, color, column, line spacing). Base14 fonts only (Helvetica / Times / Courier families). Erase-and-rewrite: white rect over the original block, write new text with TextWriter. UI: "Edit Text" tool in AnnotationToolbar with caveat "Works best on simple documents. Complex layouts may not edit perfectly." Scanned blocks: not-allowed cursor + tooltip about OCR. Endpoints: GET /api/text-blocks/<filename>, POST /api/edit-text-block. Component: EditTextOverlay.js. (Font fidelity is limited because PDFs embed only font subsets — a format constraint.)

### Desktop .exe (rebuild)
Follow the checklist in review §2: Flask serves the React build (single origin), waitress (no debug), data in %LOCALAPPDATA%\KindPDF, launcher waits for /api/hello before opening the browser, PyInstaller --onedir, packaging files committed under packaging/.

---

## Last Session Summary

**Date:** December 2, 2026 (session 9) — Review sessions 1–4 fixed (Opus)

- Fixed F-01, F-02, F-14 · build_output_doc pipeline, F-03, F-04, F-05, B-03, B-01 · F-11, F-12, B-02, B-07, B-12, B-13 · F-22, F-23, F-06, F-07, F-08, F-15, F-13 · plus F-24 (Cross Out line lower), F-25 (text box controls stay visible after placing), B-08, F-19, F-20, part of B-04.
- New files: frontend/src/api.js (apiFetch, pdfPasswordHeaders), components/AccountControls.js, MessageDialog.js, UnsavedChangesDialog.js.
- Backend: shared helpers (UserFacingError, open_pdf, build_output_doc, pdf_download, friendly_errors); global error handler; MAX_CONTENT_LENGTH 50 MB; debug only with KINDPDF_DEBUG=1; POST /api/files/<id>/save stores a new file each time; claim accepts displayName; upload accepts ?library=0.
- Tested: 33 backend checks (Flask test client) + 24 browser checks (Playwright against a production build) — all pass.
- Details and behaviour notes: top of KindPDF_Code_Review_2026-12-02.md.

**Previous session:** December 2, 2026 (session 8) — File-loss recovery + full code review (Opus)

**What happened:**
- Found almost every file in the local KindPDF folder deleted (backend, root files, frontend config, frontend/build, all of .git, venv contents, SQLite DB). Folders were left empty; only frontend/src, frontend/public, frontend/node_modules survived. Cause unknown (pattern points to an automated script/sync/agent command, not a manual delete). The .exe work done after April 17 was never committed and is lost.
- Restored from GitHub (Mar 30, commit 131cd36) + local April 17 frontend.
- Rebuilt `backend/app.py` Phase 2.1/2.2/session-7 code from these notes: config (SECRET_KEY env or instance/secret_key; PostgreSQL if reachable in 2 s else SQLite), User + UserFile models, upload → My Files, /api/files (list, delete, rename, save, claim), /api/auth/* (register, login, logout, me, google/apple stubs). Tested with Flask's test client — all passed.
- `requirements.txt` rewritten as UTF-8 (adds Flask-Login, Flask-SQLAlchemy; psycopg2-binary + gunicorn only on Linux; PyMuPDF < 2).
- `.gitignore` adds backend/instance/. docker-compose.yml adds SECRET_KEY.
- Verified the Docker CSS build + nginx MIME types are correct (see Known Issues).
- Wrote `KindPDF_Code_Review_2026-12-02.md` (strengths, 40+ prioritized issues with fixes and tests, .exe analysis, session plan).

**User must still do (review §1.4):** rename broken .git → re-init and `git reset origin/main`; recreate venv; `pip install -r requirements.txt`; test; commit + push.

---

## Next Session Goal

1. Click-test the session 9 fixes (checklist given in chat), then commit + push.
2. Then review sessions 5–6: **F-09** (performance on big PDFs) and **F-10** (touch support).

---

## Session Log

| Date | What Was Accomplished |
|---|---|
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
| Web-based (not desktop app) | Works on any device including tablets; no installation for end users |
| Flask + React | Proven, well-documented, Claude can build it reliably |
| Docker deployment | One command to self-host; industry standard |
| Senior-friendly UX as #1 priority | Biggest gap in current open source PDF tools; strong differentiator |
| GitHub username: Gotkens | Privacy — real name not exposed publicly |
| PWA over Electron | Much simpler, smaller, same end-user experience for desktop icon/launch |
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
| GitHub repo | github.com/Gotkens/kindpdf (token expired — renew) |
| Domain | Not yet purchased |
| Docker Hub | Not yet set up |
| Stripe account | Not yet set up |

---

## How to Start Each Session

1. Open PowerShell → `cd` to the backend folder
2. `.\venv\Scripts\Activate.ps1` → `python app.py`
3. Second PowerShell → `cd` to frontend → `npm start`
4. Browser opens at http://localhost:3000
5. Give Claude this file (and the review file if fixing issues) with your session goal

---

## Before You Shut Down

**1. Push to GitHub (every session — this is your real backup):**
```powershell
git add .
git commit -m "describe what you built"
git push
```

**2. Update CLAUDE.md** — last session summary, next session goal,
session log, and anything new in the working/not working lists.
