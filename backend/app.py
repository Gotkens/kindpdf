# backend/app.py
# KindPDF — Flask Backend
# Phase 1.2: Annotation saving added
# Phase 1.3: Annotation round-trip reading added
# Phase 1.4: Form filling added (AcroForm read + save, XFA detection)
# Phase 1.5: Page management added (reorder, delete, rotate, extract, merge)
# Phase 1.6: Password protect / unlock added
# Phase 2.1: User accounts + auth (Flask-Login, SQLAlchemy, SQLite dev fallback)
# Phase 2.2: File storage ("My Files") + claim-on-login endpoint
#
# Dec 2, 2026 review fixes: shared build_output_doc() pipeline so Save / Print /
# Lock / Unlock / Extract / Merge all include the user's edits; protected-file
# password support (X-PDF-Password header / sourcePassword); friendly error
# messages only (no raw errors or stack traces); real file names kept for
# display; italic + style round-trip for text boxes; lower strike-through line;
# PDFs returned from memory; debug mode only with KINDPDF_DEBUG=1.
#
# RESTORED Dec 2, 2026: the local copy of this file was lost. This version is the
# GitHub copy (Mar 30, 2026) with Phase 2.1 / 2.2 / session-7 backend work rebuilt
# from the CLAUDE.md session notes so it matches the April 17 frontend.
#
# Routes:
#   GET    /api/hello                    — health check (Phase 0)
#   POST   /api/upload                   — receive a PDF (adds to My Files when signed in)
#   GET    /api/pdf/<filename>           — serve a stored PDF file
#   POST   /api/save-annotations         — embed annotations + apply page ops, return for download
#   GET    /api/annotations/<filename>   — read existing native PDF annotations for round-trip loading
#   POST   /api/extract-pages            — extract selected pages into a new PDF
#   POST   /api/merge-pdf                — merge a second PDF into the current one at a given position
#   GET    /api/form-fields/<filename>   — read AcroForm widgets (or detect XFA) for form filling
#   POST   /api/save-form                — write filled field values and return the completed PDF
#   POST   /api/protect-pdf              — save a password-protected copy of a PDF (AES-256)
#   POST   /api/unlock-pdf               — remove password protection from a PDF
#   GET    /api/files                    — list the signed-in user's files (newest first)
#   DELETE /api/files/<id>               — delete one of the user's files (disk + database)
#   PATCH  /api/files/<id>/rename        — change a file's display name
#   POST   /api/files/<id>/save          — overwrite a stored file with a new version
#   POST   /api/files/claim              — add an already-uploaded file to the user's My Files
#   POST   /api/auth/register            — create an account (email + password)
#   POST   /api/auth/login               — sign in
#   POST   /api/auth/logout              — sign out
#   GET    /api/auth/me                  — who is signed in? (always 200; user_id null if nobody)
#   POST   /api/auth/google              — stub (501 "coming soon")
#   POST   /api/auth/apple               — stub (501 "coming soon")

import base64
import functools
import io
import json
import os
import re
import secrets
import threading
import time
import uuid
from datetime import datetime, timezone
from urllib.parse import unquote

import fitz  # PyMuPDF

from flask import Flask, request, jsonify, send_file, send_from_directory
from flask_cors import CORS
from flask_login import (
    LoginManager, UserMixin, current_user, login_required, login_user, logout_user,
)
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.exceptions import HTTPException
from werkzeug.utils import secure_filename

app = Flask(__name__)

# ── Desktop app settings (set by packaging/kindpdf_desktop.py) ────────────────
#   KINDPDF_DESKTOP=1      home-PC mode: no sign-in, one local user, My Files always on
#   KINDPDF_DATA_DIR=...   where uploads/ and the database live (e.g. %LOCALAPPDATA%\KindPDF)
#   KINDPDF_STATIC_DIR=... folder with the built React app (index.html) to serve
# None of these are set in development or Docker, so those work exactly as before.
DESKTOP_MODE = os.environ.get('KINDPDF_DESKTOP') == '1'
DATA_DIR = os.environ.get('KINDPDF_DATA_DIR', '').strip()
STATIC_DIR = os.environ.get('KINDPDF_STATIC_DIR', '').strip()
if DATA_DIR:
    app.instance_path = os.path.join(DATA_DIR, 'instance')

# supports_credentials=True lets the session cookie travel with cross-origin
# requests if the frontend is ever served from a different origin. In dev the
# CRA proxy and in Docker the nginx proxy make everything same-origin anyway.
CORS(app, supports_credentials=True)

# Folder where uploaded PDFs are temporarily stored
UPLOAD_FOLDER = os.path.join(DATA_DIR or os.path.dirname(__file__), 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


# ============================================================
# CONFIG — secret key + database (Phase 2.1)
# ============================================================

def _load_secret_key():
    """
    Return the key Flask uses to sign session cookies.

    Order of preference:
      1. SECRET_KEY environment variable (set this in production / Docker).
      2. A random key stored in instance/secret_key (created on first run and
         reused afterwards, so sign-ins survive restarts and every Gunicorn
         worker uses the same key).
    The instance/ folder is git-ignored — the key never goes to GitHub.
    """
    env_key = os.environ.get('SECRET_KEY', '').strip()
    if env_key:
        return env_key

    os.makedirs(app.instance_path, exist_ok=True)
    key_path = os.path.join(app.instance_path, 'secret_key')
    try:
        # O_EXCL: only one process can create the file; the others read it.
        fd = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        new_key = secrets.token_hex(32)
        with os.fdopen(fd, 'w') as f:
            f.write(new_key)
        return new_key
    except FileExistsError:
        # Another process created it — it may still be writing, so retry briefly.
        for _ in range(20):
            with open(key_path) as f:
                existing = f.read().strip()
            if existing:
                return existing
            time.sleep(0.05)
        raise RuntimeError('KindPDF: instance/secret_key exists but is empty. Delete it and restart.')


def _resolve_database_url():
    """
    Use PostgreSQL when DATABASE_URL points at a reachable server (Docker);
    otherwise fall back to a local SQLite file so development works without
    installing PostgreSQL. A 2-second connection test decides which one.
    """
    url = os.environ.get('DATABASE_URL', '').strip()
    if url.startswith('postgres'):
        # SQLAlchemy 2.x only accepts the "postgresql://" spelling.
        if url.startswith('postgres://'):
            url = 'postgresql://' + url[len('postgres://'):]
        try:
            import psycopg2
            conn = psycopg2.connect(url, connect_timeout=2)
            conn.close()
            print('KindPDF: using PostgreSQL database.')
            return url
        except Exception as e:  # ImportError or connection failure
            print(f'KindPDF: PostgreSQL not available ({e.__class__.__name__}) — using SQLite instead.')

    os.makedirs(app.instance_path, exist_ok=True)
    sqlite_path = os.path.join(app.instance_path, 'kindpdf.db')
    print(f'KindPDF: using SQLite database at {sqlite_path}')
    return 'sqlite:///' + sqlite_path


app.config['SECRET_KEY'] = _load_secret_key()
app.config['SQLALCHEMY_DATABASE_URI'] = _resolve_database_url()
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
# Largest upload / request accepted (matches nginx client_max_body_size).
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['REMEMBER_COOKIE_HTTPONLY'] = True
app.config['REMEMBER_COOKIE_SAMESITE'] = 'Lax'

db = SQLAlchemy(app)
login_manager = LoginManager(app)


def _utcnow():
    return datetime.now(timezone.utc)


def _iso(dt):
    """ISO-8601 string with a UTC marker (SQLite drops tzinfo on the way back)."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


# ============================================================
# MODELS
# ============================================================

class User(UserMixin, db.Model):
    """A KindPDF account. google_id / apple_id are reserved for future OAuth."""
    __tablename__ = 'users'

    id            = db.Column(db.Integer, primary_key=True)
    email         = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=True)   # null for OAuth-only accounts
    google_id     = db.Column(db.String(255), unique=True, nullable=True)
    apple_id      = db.Column(db.String(255), unique=True, nullable=True)
    display_name  = db.Column(db.String(120), nullable=False)
    created_at    = db.Column(db.DateTime(timezone=True), default=_utcnow, nullable=False)
    is_active     = db.Column(db.Boolean, default=True, nullable=False)

    files = db.relationship('UserFile', backref='owner', lazy=True,
                            cascade='all, delete-orphan')

    def to_public_dict(self):
        return {'user_id': self.id, 'email': self.email, 'display_name': self.display_name}


class UserFile(db.Model):
    """A PDF saved in a user's My Files library (Phase 2.2)."""
    __tablename__ = 'user_files'

    id                = db.Column(db.Integer, primary_key=True)
    user_id           = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, index=True)
    original_filename = db.Column(db.String(255), nullable=False)   # display name (renameable)
    stored_filename   = db.Column(db.String(255), nullable=False)   # name on disk in uploads/
    file_size         = db.Column(db.Integer, nullable=False, default=0)
    created_at        = db.Column(db.DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at        = db.Column(db.DateTime(timezone=True), default=_utcnow, nullable=False)

    def to_dict(self):
        return {
            'id':                self.id,
            'original_filename': self.original_filename,
            'stored_filename':   self.stored_filename,
            'file_size':         self.file_size,
            'created_at':        _iso(self.created_at),
            'updated_at':        _iso(self.updated_at),
        }


@login_manager.user_loader
def load_user(user_id):
    try:
        return db.session.get(User, int(user_id))
    except (TypeError, ValueError):
        return None


@login_manager.unauthorized_handler
def unauthorized():
    # API callers get JSON, never a redirect to a login page.
    return jsonify({'error': 'Please sign in to use this feature.'}), 401


with app.app_context():
    db.create_all()


# ── Desktop mode: no sign-in (decided Dec 3, 2026) ───────────────────────────
# On a home PC there is one person, so KindPDF signs them in automatically as a
# local user. My Files, Save to My Files etc. then work with no account screens.
DESKTOP_USER_EMAIL = 'me@this-computer.kindpdf'

# The desktop window asks this before closing, so it can warn about unsaved work.
DESKTOP_STATE = {'unsaved': False}


def _desktop_user():
    user = User.query.filter_by(email=DESKTOP_USER_EMAIL).first()
    if user is None:
        user = User(email=DESKTOP_USER_EMAIL, display_name='Me', password_hash=None)
        db.session.add(user)
        db.session.commit()
    return user


@app.before_request
def _desktop_auto_sign_in():
    if DESKTOP_MODE and request.path.startswith('/api/') and not current_user.is_authenticated:
        login_user(_desktop_user(), remember=True)


@app.route('/api/desktop/unsaved', methods=['POST'])
def desktop_unsaved():
    """The app reports whether the open file has unsaved changes (desktop only)."""
    if not DESKTOP_MODE:
        return jsonify({'error': 'Not available.'}), 404
    DESKTOP_STATE['unsaved'] = bool((request.get_json(silent=True) or {}).get('unsaved'))
    return jsonify({'ok': True})


ALLOWED_EXTENSIONS = {'pdf'}


def allowed_file(filename):
    """Check that the uploaded file is a PDF."""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def merge_rects_into_lines(rects):
    """
    Merge a list of word-level highlight rects into continuous line spans,
    matching the same logic used on the frontend (mergeRectsIntoLines).

    Words on the same line (similar y and h) are merged from leftmost x to
    rightmost x, filling gaps between words so each screen pixel is covered
    by exactly ONE rect. This prevents opacity stacking in the saved PDF when
    the user dragged over the same area multiple times.

    Args:
        rects: list of dicts with keys x, y, w, h

    Returns:
        list of merged dicts with keys x, y, w, h
    """
    if not rects:
        return rects
    # Sort top-to-bottom, then left-to-right within each line
    # Primary key y (grouped by 4px tolerance), secondary key x
    sorted_rects = sorted(rects, key=lambda r: (round(r['y'] / 4), r['x']))
    merged = []
    cur = None
    for r in sorted_rects:
        if cur is None or abs(r['y'] - cur['y']) > 4 or abs(r['h'] - cur['h']) > 4:
            # New line
            cur = {'x': r['x'], 'y': r['y'], 'w': r['w'], 'h': r['h']}
            merged.append(cur)
        else:
            # Same line — extend to cover this rect
            right = max(cur['x'] + cur['w'], r['x'] + r['w'])
            cur['x'] = min(cur['x'], r['x'])
            cur['w'] = right - cur['x']
    return merged


def collect_highlight_rects(page_annotations):
    """
    Collect all highlight rects across all highlight annotations on a page,
    grouped by color. Returns a dict: { color_str: [merged rects] }.

    By merging all rects of the same color before drawing, we ensure each
    pixel is painted exactly once — no opacity stacking regardless of how
    many times the user dragged over the same area.
    """
    by_color = {}
    for ann in page_annotations:
        if ann.get('type') != 'highlight':
            continue
        color_str = ann.get('color', 'rgba(255,235,59,0.45)')
        if color_str not in by_color:
            by_color[color_str] = []
        by_color[color_str].extend(ann.get('rects', []))
    # Merge each color's rects into non-overlapping line spans
    return {color_str: merge_rects_into_lines(rects) for color_str, rects in by_color.items()}


def parse_color(color_str):
    """
    Convert a CSS color string to a (r, g, b) tuple with values 0.0–1.0.
    Handles: rgba(...), rgb(...), and #rrggbb hex strings.
    Returns black (0, 0, 0) as the fallback.
    """
    if not color_str:
        return (0, 0, 0)
    try:
        if color_str.startswith('rgba('):
            parts = color_str[5:-1].split(',')
            r = float(parts[0].strip()) / 255
            g = float(parts[1].strip()) / 255
            b = float(parts[2].strip()) / 255
            return (r, g, b)
        elif color_str.startswith('rgb('):
            parts = color_str[4:-1].split(',')
            r = float(parts[0].strip()) / 255
            g = float(parts[1].strip()) / 255
            b = float(parts[2].strip()) / 255
            return (r, g, b)
        elif color_str.startswith('#'):
            h = color_str[1:]
            if len(h) == 3:
                h = ''.join(c * 2 for c in h)
            r = int(h[0:2], 16) / 255
            g = int(h[2:4], 16) / 255
            b = int(h[4:6], 16) / 255
            return (r, g, b)
    except Exception:
        pass
    return (0, 0, 0)


def parse_fill_opacity(color_str):
    """
    Extract opacity from an rgba(...) string.
    Returns 1.0 for solid colors or if parsing fails.
    """
    if color_str and color_str.startswith('rgba('):
        try:
            parts = color_str[5:-1].split(',')
            return float(parts[3].strip())
        except Exception:
            pass
    return 1.0


def _fitz_color_to_rgba(colors_dict, kind):
    """
    Convert a PyMuPDF annotation's colors dict to a CSS rgba() string.

    colors_dict has 'stroke' and 'fill' keys; each is either None or a
    (r, g, b) tuple with values in the 0.0–1.0 range.

    Highlights get 0.45 opacity to match what KindPDF shows on screen.
    All other types default to fully opaque.
    """
    stroke = colors_dict.get('stroke')
    fill   = colors_dict.get('fill')
    rgb    = stroke or fill or (0, 0, 0)
    r, g, b = (int(c * 255) for c in rgb)
    if kind == 'highlight':
        return f'rgba({r},{g},{b},0.45)'
    return f'rgba({r},{g},{b},1)'


def _annot_quads_to_rects(vertices):
    """
    Convert a list of PyMuPDF quad vertices to KindPDF rect dicts.

    PDF markup annotations (highlight, underline, strikethrough) store
    their geometry as a flat list of quad corners — 4 vertices per region.
    We convert each quad to its axis-aligned bounding rect in PDF points,
    matching the {x, y, w, h} format that the frontend already uses.
    """
    rects = []
    if not vertices or len(vertices) < 4:
        return rects
    for i in range(0, len(vertices), 4):
        quad = vertices[i:i + 4]
        if len(quad) < 4:
            break
        xs = [p[0] for p in quad]
        ys = [p[1] for p in quad]
        x0, x1 = min(xs), max(xs)
        y0, y1 = min(ys), max(ys)
        rects.append({'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0})
    return rects


@app.route('/api/hello')
def hello():
    """Health check endpoint from Phase 0."""
    return jsonify({'message': 'KindPDF backend is running!'})


# ============================================================
# SHARED PDF HELPERS (review fixes, Dec 2, 2026)
#   - open_pdf():          opens a stored PDF, unlocking it with the user's
#                          password when needed (B-01)
#   - build_output_doc():  ONE pipeline that applies the user's staged edits
#                          (page order, rotation, annotations, form values).
#                          Save, Print, Lock, Extract and Merge all use it, so
#                          every output contains the user's work (F-03/F-04/F-05/B-03)
#   - pdf_download():      returns a PDF from memory (no temp file left behind)
#   - UserFacingError:     an error whose message is safe to show the user (B-02)
# ============================================================

class UserFacingError(Exception):
    """An error with a plain-English message that can be shown to the user."""
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


@app.errorhandler(UserFacingError)
def _handle_user_facing_error(err):
    return jsonify({'error': err.message}), err.status


# Plain-English text for HTTP errors raised by Flask itself (e.g. file too big).
_FRIENDLY_HTTP_ERRORS = {
    400: 'Something about that request was not right. Please try again.',
    404: 'That item could not be found. Please open the file again.',
    405: 'That action is not available.',
    413: 'That file is too big. The largest file KindPDF can open is 50 MB.',
}


@app.errorhandler(Exception)
def _handle_unexpected_error(err):
    """
    Last line of defence: never send raw error text or stack traces to the
    browser (design rule #8). The real error is written to the server log.
    """
    if isinstance(err, HTTPException):
        if request.path.startswith('/api/'):
            msg = _FRIENDLY_HTTP_ERRORS.get(err.code, 'Something went wrong. Please try again.')
            return jsonify({'error': msg}), err.code
        return err
    app.logger.exception('KindPDF: unexpected error on %s', request.path)
    return jsonify({'error': 'Something went wrong on our side. Please try again.'}), 500


def _stored_path(filename, missing_message='The file was not found. Please open it again and try again.'):
    """Return the safe on-disk path of a stored PDF, or raise a friendly 404."""
    safe = secure_filename(filename or '')
    path = os.path.join(UPLOAD_FOLDER, safe)
    if not safe or not os.path.exists(path):
        raise UserFacingError(missing_message, 404)
    _mark_used(path)
    return path


# ── Old file cleanup (B-04) ──────────────────────────────────────────────────
# Every PDF a user opens is copied into uploads/, and every "Save to My Files"
# and merge writes a new copy. Without cleanup the folder grows forever.
#
# Rule: a file is deleted when it is NOT in anyone's My Files AND nobody has used
# it for CLEANUP_AFTER_HOURS (default 24). "Used" = opened, saved, printed, etc. —
# _mark_used() refreshes the file's time stamp, so a document that is open and
# being worked on is never removed. The check runs at most once an hour, in the
# background, triggered by normal requests (works the same under Flask,
# Gunicorn, Waitress or a packaged .exe — no scheduler needed).
CLEANUP_AFTER_HOURS = float(os.environ.get('KINDPDF_CLEANUP_HOURS', '24'))
_CLEANUP_INTERVAL_SECONDS = 3600
_last_cleanup = 0.0
_cleanup_lock = threading.Lock()


def _mark_used(path):
    """Refresh a stored file's "last used" time so cleanup leaves it alone."""
    try:
        os.utime(path, None)
    except OSError:
        pass


def cleanup_old_files(now=None):
    """Delete unused copies from uploads/. Returns the number of files removed."""
    now = now or time.time()
    max_age = CLEANUP_AFTER_HOURS * 3600
    with app.app_context():
        keep = {secure_filename(name or '') for (name,) in db.session.query(UserFile.stored_filename).all()}
    removed = 0
    for name in os.listdir(UPLOAD_FOLDER):
        if name.startswith('.') or name in keep:
            continue
        path = os.path.join(UPLOAD_FOLDER, name)
        try:
            if os.path.isfile(path) and now - os.path.getmtime(path) > max_age:
                os.remove(path)
                removed += 1
        except OSError:
            pass   # in use or already gone — try again next time
    if removed:
        app.logger.info('KindPDF: cleanup removed %d old file(s) from uploads/', removed)
    return removed


def _run_cleanup():
    try:
        cleanup_old_files()
    except Exception:
        app.logger.exception('KindPDF: cleanup of old files failed')


def maybe_cleanup():
    """Start a background cleanup if the last one was over an hour ago."""
    global _last_cleanup
    if time.time() - _last_cleanup < _CLEANUP_INTERVAL_SECONDS:
        return
    if not _cleanup_lock.acquire(blocking=False):
        return
    try:
        if time.time() - _last_cleanup >= _CLEANUP_INTERVAL_SECONDS:
            _last_cleanup = time.time()
            threading.Thread(target=_run_cleanup, daemon=True, name='kindpdf-cleanup').start()
    finally:
        _cleanup_lock.release()


@app.before_request
def _cleanup_now_and_then():
    if request.path.startswith('/api/'):
        maybe_cleanup()


def source_password(data=None):
    """
    The password the user typed to open a protected PDF (B-01).
    Sent in the JSON body as "sourcePassword" or in the X-PDF-Password header
    (URL-encoded so any character is safe in an HTTP header).
    """
    if data and data.get('sourcePassword'):
        return str(data.get('sourcePassword'))
    header = request.headers.get('X-PDF-Password', '')
    return unquote(header) if header else ''


def open_pdf(path, password='',
             wrong_password_message='This file is password-protected. Please close it, '
                                    'open it again and enter its password.'):
    """Open a PDF with PyMuPDF, unlocking it with the password when required."""
    doc = fitz.open(path)
    if doc.needs_pass and doc.is_encrypted:
        if not password or not doc.authenticate(password):
            doc.close()
            raise UserFacingError(wrong_password_message, 401)
    return doc


def _was_encrypted(doc):
    """True if the opened file had password protection (still true after unlocking)."""
    return bool((doc.metadata or {}).get('encryption'))


def pdf_download(doc, download_name, keep_password='', as_attachment=True):
    """
    Return a PDF document as a download built in memory.
    keep_password: if given, the output is protected with this password again
    (so saving a protected file never silently removes its protection).
    """
    kwargs = dict(garbage=4, deflate=True)
    if keep_password:
        kwargs.update(encryption=fitz.PDF_ENCRYPT_AES_256,
                      user_pw=keep_password, owner_pw=keep_password)
    else:
        kwargs.update(encryption=fitz.PDF_ENCRYPT_NONE)
    data = doc.tobytes(**kwargs)
    doc.close()
    return send_file(io.BytesIO(data), mimetype='application/pdf',
                     as_attachment=as_attachment, download_name=download_name)


def clean_display_name(name, fallback='document.pdf'):
    """
    Keep the user's real file name for display (B-07): strip any folder path and
    control characters, but keep accents and non-English letters.
    """
    name = (name or '').replace('\\', '/').split('/')[-1]
    name = ''.join(ch for ch in name if ch.isprintable()).strip()
    if not name:
        name = fallback
    if not name.lower().endswith('.pdf'):
        name += '.pdf'
    return name[:255]


def stored_name_for(display_name):
    """
    Build a safe, unique on-disk name: "{uuid}_{ascii-safe-stem}.pdf".
    secure_filename() removes non-English letters, so the stem can be empty —
    then "document" is used. The real name is kept separately for display.
    """
    stem = secure_filename(os.path.splitext(display_name)[0]) or 'document'
    return f'{uuid.uuid4()}_{stem[:120]}.pdf'


# ── Text box fonts (F-23 italic, B-08 style round-trip) ──────────────────────
# PDF's 12 built-in ("Base 14") text fonts, by family and style.
_BASE14 = {
    'helv': {(False, False): 'helv', (True, False): 'hebo', (False, True): 'heit', (True, True): 'hebi'},
    'times': {(False, False): 'tiro', (True, False): 'tibo', (False, True): 'tiit', (True, True): 'tibi'},
    'cour': {(False, False): 'cour', (True, False): 'cobo', (False, True): 'coit', (True, True): 'cobi'},
}
_SERIF_HINTS = ('times', 'georgia', 'garamond', 'serif', 'palatino', 'cambria', 'book', 'baskerville', 'merriweather')
_MONO_HINTS = ('courier', 'mono', 'consolas', 'menlo', 'code')


def base14_fontname(font_family, is_bold, is_italic):
    fam = (font_family or '').lower()
    if any(h in fam for h in _MONO_HINTS):
        family = 'cour'
    elif any(h in fam for h in _SERIF_HINTS) and 'sans' not in fam:
        family = 'times'
    else:
        family = 'helv'
    return _BASE14[family][(bool(is_bold), bool(is_italic))]


# Text box style is stored as JSON in the annotation's "subject" so KindPDF can
# restore font, size, bold, italic and underline when the file is reopened.
_TEXTBOX_STYLE_PREFIX = 'kindpdf-style:'

# Strike-through line position (F-24). MuPDF draws the StrikeOut line at ~55 %
# of the quad height from the top, which runs along the TOP of lower-case
# letters. Shrinking the quad's top by this fraction moves the line down to
# ~72 % of the text height — through the middle of lower-case letters.
_STRIKE_TOP_TRIM = 0.378
_STRIKE_MARKER = 'kindpdf-strike-v2'

# ── Signatures that can still be moved after saving (Dec 2026) ───────────────
# Signatures used to be stamped into the page itself, so after saving and
# reopening they could no longer be moved or resized. They are now saved as a
# PDF "stamp" annotation marked with _SIGNATURE_MARKER: every PDF reader still
# shows and prints them, and KindPDF reads the original image back out and turns
# it into a movable signature again.
_SIGNATURE_MARKER = 'kindpdf-signature'

# Annotation types KindPDF reads back into the editor (see get_annotations).
# When a reopened file is saved, these are removed first and rewritten from the
# editor, so they are never doubled.
#   0 Text (sticky) · 2 FreeText · 8 Highlight · 9 Underline · 11 StrikeOut · 15 Ink
_LOADABLE_ANNOT_TYPES = {0: 'sticky', 2: 'textbox', 8: 'highlight', 9: 'underline',
                         11: 'strikethrough', 15: 'pen'}

# How to draw the signature image so it is upright on a page shown turned by
# 0/90/180/270 degrees (W, H = the stamp box on the unturned page). Verified by
# rendering each case in Dec 2026.
_UPRIGHT_IMAGE_MATRIX = {
    0:   lambda W, H: f'{W:g} 0 0 {H:g} 0 0',
    90:  lambda W, H: f'0 {H:g} {-W:g} 0 {W:g} 0',
    180: lambda W, H: f'{-W:g} 0 0 {-H:g} {W:g} {H:g}',
    270: lambda W, H: f'0 {-H:g} {W:g} 0 0 {H:g}',
}


def _is_kindpdf_signature(annot):
    return annot.type[0] == 13 and (annot.info or {}).get('subject', '') == _SIGNATURE_MARKER


def _add_signature_stamp(page, view_rect, png_bytes):
    """
    Add a signature as a stamp annotation filling `view_rect` (on-screen coordinates).

    PyMuPDF's stamp keeps the image's proportions and ignores page rotation, so the
    stamp's box and drawing instructions are set directly afterwards: the box is
    the exact rectangle the user chose, and the image is turned to read upright.
    """
    doc = page.parent
    rect = view_rect * page.derotation_matrix            # unturned page coordinates
    annot = page.add_stamp_annot(rect, stamp=png_bytes)
    annot.set_info(subject=_SIGNATURE_MARKER, title='KindPDF')
    xref = annot.xref
    annot = None                                         # no more PyMuPDF updates to it

    pdf_rect = (rect * ~page.transformation_matrix).normalize()   # PDF space (y up)
    doc.xref_set_key(xref, 'Rect', f'[{pdf_rect.x0:g} {pdf_rect.y0:g} {pdf_rect.x1:g} {pdf_rect.y1:g}]')
    doc.xref_set_key(xref, 'F', '4')                     # print with the page

    ap = int(doc.xref_get_key(xref, 'AP/N')[1].split()[0])
    image_name = re.search(r'/(\w+)\s+\d+\s+0\s+R', doc.xref_get_key(ap, 'Resources/XObject')[1]).group(1)
    W, H = rect.width, rect.height
    doc.xref_set_key(ap, 'BBox', f'[0 0 {W:g} {H:g}]')
    doc.xref_set_key(ap, 'Matrix', '[1 0 0 1 0 0]')
    cm = _UPRIGHT_IMAGE_MATRIX.get(page.rotation % 360, _UPRIGHT_IMAGE_MATRIX[0])(W, H)
    doc.update_stream(ap, f'q {cm} cm /{image_name} Do Q'.encode())


def _signature_png(doc, annot):
    """Return the original signature image (PNG with transparency) of a KindPDF stamp."""
    ap = doc.xref_get_key(annot.xref, 'AP/N')
    if ap[0] != 'xref':
        return None
    kind, xobjects = doc.xref_get_key(int(ap[1].split()[0]), 'Resources/XObject')
    for ref in re.findall(r'(\d+) 0 R', xobjects if kind == 'dict' else ''):
        xref = int(ref)
        if doc.xref_get_key(xref, 'Subtype')[1] != '/Image':
            continue
        pix = fitz.Pixmap(doc, xref)
        smask = doc.xref_get_key(xref, 'SMask')
        if smask[0] == 'xref':
            pix = fitz.Pixmap(pix, fitz.Pixmap(doc, int(smask[1].split()[0])))
        return pix.tobytes('png')
    return None


def _remove_loaded_annotations(page):
    """Remove the annotations KindPDF loads into the editor (they are rewritten from it)."""
    doomed = [a.xref for a in page.annots()
              if a.type[0] in _LOADABLE_ANNOT_TYPES or _is_kindpdf_signature(a)]
    for xref in doomed:
        page.delete_annot(page.load_annot(xref))


def _write_annotations(page, page_annotations):
    """
    Write one page's KindPDF annotations as native PDF annotation objects.

    Turned pages (B-09): the browser sends positions as the page is SHOWN
    (including its rotation), but PDF annotations are stored on the unturned
    page. `to_pdf` converts every point; text boxes are also told to turn their
    text so it reads upright, and images are placed in the converted box.
    Must be called after the page's final rotation has been set.
    """
    import base64
    to_pdf = page.derotation_matrix          # identity on an unturned page
    for ann in page_annotations:
        ann_type  = ann.get('type')
        color_rgb = parse_color(ann.get('color', '#000000'))
        opacity   = parse_fill_opacity(ann.get('color', ''))

        if ann_type in ('highlight', 'underline', 'strikethrough'):
            rects = ann.get('rects', [])
            if not rects:
                continue
            # Quads keep the on-screen orientation, so lines run the way the
            # user saw them even on a turned page.
            if ann_type == 'strikethrough':
                quads = [fitz.Rect(r['x'], r['y'] + r['h'] * _STRIKE_TOP_TRIM,
                                   r['x'] + r['w'], r['y'] + r['h']).quad * to_pdf for r in rects]
                annot = page.add_strikeout_annot(quads)
                annot.set_info(subject=_STRIKE_MARKER)
            else:
                quads = [fitz.Rect(r['x'], r['y'], r['x'] + r['w'], r['y'] + r['h']).quad * to_pdf
                         for r in rects]
                annot = (page.add_highlight_annot(quads) if ann_type == 'highlight'
                         else page.add_underline_annot(quads))
            annot.set_colors(stroke=color_rgb)
            if ann_type == 'highlight':
                annot.set_opacity(min(opacity, 0.45))
            annot.update()

        elif ann_type == 'pen':
            points = ann.get('points', [])
            if len(points) >= 2:
                ink = page.add_ink_annot([[tuple(fitz.Point(p['x'], p['y']) * to_pdf) for p in points]])
                ink.set_colors(stroke=color_rgb)
                ink.set_border(width=ann.get('width', 2))
                ink.update()

        elif ann_type == 'textbox':
            text = ann.get('text', '')
            if not text:
                continue
            x, y      = ann.get('x', 0), ann.get('y', 0)
            font_size = ann.get('fontSize', 14)
            lines     = text.split('\n')
            max_chars = max(len(l) for l in lines) if lines else 1
            box_w     = max(max_chars * font_size * 0.55 + 16, 80)
            box_h     = len(lines) * font_size * 1.4 + 10
            tb = page.add_freetext_annot(
                fitz.Rect(x, y, x + box_w, y + box_h) * to_pdf, text,
                fontsize=font_size,
                fontname=base14_fontname(ann.get('fontFamily'), ann.get('isBold'), ann.get('isItalic')),
                text_color=color_rgb, fill_color=None, rotate=page.rotation, align=0,
            )
            style = {
                'fontSize': font_size, 'fontFamily': ann.get('fontFamily') or '',
                'isBold': bool(ann.get('isBold')), 'isItalic': bool(ann.get('isItalic')),
                'isUnderline': bool(ann.get('isUnderline')),
            }
            tb.set_info(subject=_TEXTBOX_STYLE_PREFIX + json.dumps(style))
            tb.update()

        elif ann_type == 'sticky':
            text = ann.get('text', '')
            if text:
                sticky = page.add_text_annot(fitz.Point(ann.get('x', 0), ann.get('y', 0)) * to_pdf,
                                             text, icon='Note')
                sticky.set_colors(stroke=(0.99, 0.85, 0.20))
                sticky.update()

        elif ann_type == 'signature':
            data_url = ann.get('dataUrl', '')
            if data_url and ',' in data_url:
                x, y = ann.get('x', 0), ann.get('y', 0)
                rect = fitz.Rect(x, y, x + ann.get('width', 200), y + ann.get('height', 80))
                _add_signature_stamp(page, rect, base64.b64decode(data_url.split(',', 1)[1]))


def build_output_doc(data, filename_key='filename'):
    """
    Open the working PDF and apply all of the user's staged edits, in order:
      1. page order / deletions   (pageOrder: original 1-based page numbers in display order)
      2. extra rotations          (pageRotations: {"origPage": degrees})
      3. annotations              (annotations: {"origPage": [ ... ]})
      4. form field values        (formValues: {"fieldName": value})

    replaceFileAnnotations: true means the editor successfully loaded the file's
    own annotations, so those are removed before the editor's set is written
    (otherwise every reopen-and-save doubled them).

    Returns (doc, orig_to_new_idx, password) where orig_to_new_idx maps an
    original page number to its 0-based position in the output, and password is
    the file's open password ('' if it isn't protected).
    """
    path = _stored_path(data.get(filename_key),
                        'The original file was not found. Please open it again and try again.')
    password = source_password(data)
    doc = open_pdf(path, password)
    if not _was_encrypted(doc):
        password = ''

    try:
        page_order     = data.get('pageOrder') or []
        page_rotations = data.get('pageRotations') or {}
        annotations    = data.get('annotations') or {}
        form_values    = data.get('formValues') or {}

        if page_order:
            page_order = [int(p) for p in page_order if 1 <= int(p) <= doc.page_count]
            orig_to_new_idx = {orig: new for new, orig in enumerate(page_order)}
            doc.select([p - 1 for p in page_order])
        else:
            orig_to_new_idx = {i + 1: i for i in range(doc.page_count)}

        for orig_str, rotation in page_rotations.items():
            new_idx = orig_to_new_idx.get(int(orig_str))
            if new_idx is not None and 0 <= new_idx < doc.page_count:
                page = doc[new_idx]
                page.set_rotation((page.rotation + int(rotation)) % 360)

        if data.get('replaceFileAnnotations'):
            for page in doc:
                _remove_loaded_annotations(page)

        for page_str, page_annotations in annotations.items():
            new_idx = orig_to_new_idx.get(int(page_str))
            if new_idx is None or not (0 <= new_idx < doc.page_count):
                continue   # page was deleted
            _write_annotations(doc[new_idx], page_annotations or [])

        if form_values:
            for page in doc:
                for widget in page.widgets():
                    name = widget.field_name or ''
                    if name in form_values:
                        set_widget_value(doc, widget, form_values[name])

    except Exception:
        doc.close()   # don't leave the file open if an edit fails
        raise

    return doc, orig_to_new_idx, password


def friendly_errors(message):
    """
    Decorator: if a route fails unexpectedly, log the real error and show the
    user `message` instead of raw error text (B-02).
    """
    def deco(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except (UserFacingError, HTTPException):
                raise
            except Exception:
                app.logger.exception('KindPDF: error in %s', fn.__name__)
                raise UserFacingError(message, 500)
        return wrapper
    return deco


def _json_body():
    data = request.get_json(silent=True)
    if not data:
        raise UserFacingError('Nothing was received. Please try again.', 400)
    return data


def _name_with_suffix(display_name, suffix):
    stem = os.path.splitext(clean_display_name(display_name))[0]
    return f'{stem}{suffix}.pdf'


@app.route('/api/upload', methods=['POST'])
@friendly_errors('Something went wrong while opening your file. Please try again.')
def upload_pdf():
    """
    Receive a PDF file from the browser and store it with a unique name.
    Returns { success, filename (stored name), original_name (display name) }.
    Signed-in users get the file added to My Files, unless ?library=0 is passed
    (used by "Insert Another PDF", whose second file shouldn't clutter My Files).
    """
    if 'file' not in request.files:
        raise UserFacingError('No file was sent. Please choose a PDF file.', 400)
    file = request.files['file']
    if file.filename == '':
        raise UserFacingError('No file was selected. Please choose a PDF file.', 400)
    if not allowed_file(file.filename):
        raise UserFacingError('That file type is not supported. Please choose a PDF file.', 400)

    display_name    = clean_display_name(file.filename)
    stored_filename = stored_name_for(display_name)
    save_path = os.path.join(UPLOAD_FOLDER, stored_filename)
    file.save(save_path)

    if current_user.is_authenticated and request.args.get('library') != '0':
        try:
            db.session.add(UserFile(
                user_id=current_user.id,
                original_filename=display_name,
                stored_filename=stored_filename,
                file_size=os.path.getsize(save_path),
            ))
            db.session.commit()
        except Exception:
            db.session.rollback()
            app.logger.exception('KindPDF: could not record upload in My Files')

    return jsonify({'success': True, 'filename': stored_filename, 'original_name': display_name})


@app.route('/api/pdf/<filename>')
def serve_pdf(filename):
    """Serve a stored PDF file back to the browser for rendering."""
    _mark_used(os.path.join(UPLOAD_FOLDER, secure_filename(filename)))
    return send_from_directory(UPLOAD_FOLDER, secure_filename(filename))


@app.route('/api/annotations/<filename>')
def get_annotations(filename):
    """
    Read existing native PDF annotations and return them in KindPDF's format,
    so previously saved annotations reopen as editable objects.
    Protected files are unlocked with the X-PDF-Password header (B-01).
    Always returns a JSON array — empty if anything goes wrong, so the PDF
    still opens cleanly.

      PDF Text → sticky · FreeText → textbox · Highlight → highlight
      Underline → underline · StrikeOut → strikethrough · Ink → pen
      KindPDF signature stamp → signature (movable again)
    On failure it answers with an error status, so the editor knows the file's
    annotations were NOT loaded and must not be replaced when saving.
    """
    TYPE_MAP = _LOADABLE_ANNOT_TYPES
    loaded = []
    try:
        path = _stored_path(filename)
        doc = open_pdf(path, source_password())
        for page_idx in range(doc.page_count):
            page = doc[page_idx]
            page_num = page_idx + 1
            # Convert from the unturned PDF page to the page as shown (B-09).
            to_view = page.rotation_matrix
            for ann_idx, annot in enumerate(page.annots()):
                kind = TYPE_MAP.get(annot.type[0])
                if kind is None and _is_kindpdf_signature(annot):
                    kind = 'signature'
                if kind is None:
                    continue
                info = annot.info or {}
                ann_obj = {
                    'id':    f'loaded-{page_num}-{ann_idx}',
                    'type':  kind,
                    'page':  page_num,
                    'color': _fitz_color_to_rgba(annot.colors, kind),
                    'text':  info.get('content', '') or '',
                }
                subject = info.get('subject', '') or ''

                shown = annot.rect * to_view   # bounding box as shown on screen

                if kind == 'sticky':
                    ann_obj.update(x=shown.x0, y=shown.y0, fontSize=12)

                elif kind == 'textbox':
                    ann_obj.update(x=shown.x0, y=shown.y0, fontSize=14)
                    if subject.startswith(_TEXTBOX_STYLE_PREFIX):
                        try:
                            style = json.loads(subject[len(_TEXTBOX_STYLE_PREFIX):])
                            ann_obj['fontSize'] = int(float(style.get('fontSize', 14)))
                            if style.get('fontFamily'):
                                ann_obj['fontFamily'] = style['fontFamily']
                            ann_obj['isBold'] = bool(style.get('isBold'))
                            ann_obj['isItalic'] = bool(style.get('isItalic'))
                            ann_obj['isUnderline'] = bool(style.get('isUnderline'))
                        except (ValueError, TypeError):
                            pass
                    else:
                        try:   # files saved before Dec 2026 stored only the font size
                            ann_obj['fontSize'] = int(float(subject))
                        except (ValueError, TypeError):
                            pass

                elif kind in ('highlight', 'underline', 'strikethrough'):
                    verts = [tuple(fitz.Point(v) * to_view) for v in (annot.vertices or [])]
                    if verts:
                        rects = _annot_quads_to_rects(verts)
                    else:
                        r = shown
                        rects = [{'x': r.x0, 'y': r.y0, 'w': r.x1 - r.x0, 'h': r.y1 - r.y0}]
                    if kind == 'strikethrough' and subject == _STRIKE_MARKER:
                        # Undo the save-time trim so the on-screen rect covers the full text height.
                        for r in rects:
                            full_h = r['h'] / (1 - _STRIKE_TOP_TRIM)
                            r['y'] -= full_h * _STRIKE_TOP_TRIM
                            r['h'] = full_h
                    ann_obj['rects'] = rects

                elif kind == 'signature':
                    png = _signature_png(doc, annot)
                    if not png:
                        continue
                    ann_obj.update(x=shown.x0, y=shown.y0, width=shown.width, height=shown.height,
                                   dataUrl='data:image/png;base64,' + base64.b64encode(png).decode('ascii'))

                elif kind == 'pen':
                    points = []
                    for stroke in (annot.vertices or []):
                        for pt in stroke:
                            v = fitz.Point(pt) * to_view
                            points.append({'x': v.x, 'y': v.y})
                    ann_obj['points'] = points
                    ann_obj['width'] = annot.border.get('width', 2)

                loaded.append(ann_obj)
        doc.close()
    except UserFacingError as e:
        return jsonify({'error': e.message}), e.status   # e.g. protected file without its password
    except Exception:
        app.logger.warning('KindPDF: could not read annotations from %s', filename, exc_info=True)
        return jsonify({'error': 'Saved notes could not be read.'}), 500
    return jsonify(loaded)


def pdf_string(s):
    """
    Encode a Python string as a PDF parentheses-delimited string literal,
    with all characters that need escaping properly handled.

    Used as a fallback when widget.update() fails (e.g. on calculated fields
    whose appearance stream creation triggers a PyMuPDF internal error).
    We write the /V key directly via doc.xref_set_key() instead.
    """
    s = str(s) if s is not None else ''
    s = s.replace('\\', '\\\\')
    s = s.replace('(', '\\(')
    s = s.replace(')', '\\)')
    s = s.replace('\r', '\\r')
    s = s.replace('\n', '\\n')
    return f'({s})'


def set_widget_value(doc, widget, new_value):
    """
    Set a form widget's value and attempt to regenerate its appearance stream.

    widget.update() can fail with "cannot create array without a document" on
    calculated fields (and occasionally others with complex appearance streams).
    When that happens we fall back to writing /V directly via doc.xref_set_key(),
    which persists the value correctly — PDF viewers read /V regardless of whether
    the appearance stream is stale.
    """
    type_str = widget.field_type_string

    # Set the in-memory value so widget.update() (if it works) writes it fully.
    if type_str == 'CheckBox':
        is_on = (isinstance(new_value, bool) and new_value) or \
                str(new_value).lower() in ('true', '1', 'yes', 'on')
        widget.field_value = is_on
    elif type_str == 'RadioButton':
        export = ''
        try:
            export = widget.on_state_value or ''
        except AttributeError:
            pass
        widget.field_value = (str(new_value) == str(export))
    else:
        widget.field_value = str(new_value) if new_value is not None else ''

    try:
        widget.update()  # Regenerates appearance stream — fast path
        return
    except Exception:
        pass  # Fall through to the xref fallback below

    # ── xref fallback ───────────────────────────────────────────────────────
    # Write the /V (and /AS for toggle fields) key directly into the widget's
    # PDF dictionary.  This skips appearance regeneration but the stored value
    # is correct and PDF viewers render it from /V + /DA.
    try:
        xref = widget.xref
        if type_str == 'CheckBox':
            is_on = (isinstance(new_value, bool) and new_value) or \
                    str(new_value).lower() in ('true', '1', 'yes', 'on')
            state = '/Yes' if is_on else '/Off'
            doc.xref_set_key(xref, 'V',  state)
            doc.xref_set_key(xref, 'AS', state)
        elif type_str == 'RadioButton':
            export = ''
            try:
                export = widget.on_state_value or ''
            except AttributeError:
                pass
            is_on = (str(new_value) == str(export))
            state = f'/{export}' if is_on else '/Off'
            doc.xref_set_key(xref, 'V',  state)
            doc.xref_set_key(xref, 'AS', state)
        else:
            doc.xref_set_key(xref, 'V', pdf_string(
                str(new_value) if new_value is not None else ''
            ))
    except Exception as e:
        print(f'KindPDF: xref fallback also failed for widget {widget.field_name!r}: {e}')


@app.route('/api/save-annotations', methods=['POST'])
@friendly_errors('Something went wrong while saving your PDF. Please try again.')
def save_annotations():
    """
    Build the finished PDF from the working file plus all staged edits
    (see build_output_doc) and return it as a download.

    JSON body: filename, annotations, pageOrder, pageRotations, formValues,
               displayName (for the download name), sourcePassword (protected files),
               forPrint (true → returns an unprotected copy for the print dialog).
    A protected file keeps its password when saved (unless forPrint).
    """
    data = _json_body()
    doc, _, password = build_output_doc(data)
    for_print = bool(data.get('forPrint'))
    return pdf_download(doc, _name_with_suffix(data.get('displayName'), '_edited'),
                        keep_password='' if for_print else password,
                        as_attachment=not for_print)


@app.route('/api/extract-pages', methods=['POST'])
@friendly_errors('Something went wrong while saving those pages. Please try again.')
def extract_pages():
    """
    Save selected pages as a new PDF, including the user's edits (B-03).
    JSON body: the Save fields above + pageNums (original 1-based page numbers).
    Pages come out in the order they appear on screen, not the order clicked.
    """
    data = _json_body()
    page_nums = data.get('pageNums') or []
    if not page_nums:
        raise UserFacingError('Please select at least one page.', 400)
    doc, orig_to_new_idx, password = build_output_doc(data)
    indices = sorted({orig_to_new_idx[int(p)] for p in page_nums if int(p) in orig_to_new_idx})
    if not indices:
        doc.close()
        raise UserFacingError('None of the selected pages are in this document any more.', 400)
    doc.select(indices)
    return pdf_download(doc, _name_with_suffix(data.get('displayName'), '_pages'), keep_password=password)


@app.route('/api/merge-pdf', methods=['POST'])
@friendly_errors('Something went wrong while adding the other PDF. Please try again.')
def merge_pdf():
    """
    Insert a second PDF into the current document and return the new working file.
    The current document's staged edits are applied FIRST (F-05), so nothing the
    user did is lost; annotations come back as editable objects when the viewer
    reloads the merged file.

    JSON body: baseFilename, mergeFilename, insertAfterPage (page number as shown
    on screen; 0 = at the start, -1 = at the end), plus the Save fields above.
    Returns { success, filename, numPages }.
    """
    data = _json_body()
    if not data.get('mergeFilename'):
        raise UserFacingError('Please choose the PDF you want to add.', 400)
    merge_path = _stored_path(data.get('mergeFilename'),
                              'The PDF you are adding was not found. Please choose it again.')

    base_doc, _, password = build_output_doc(data, filename_key='baseFilename')
    try:
        merge_doc = open_pdf(merge_path, '', wrong_password_message=(
            'The PDF you are adding is password-protected. Open it in KindPDF, remove its '
            'password (Lock PDF → Remove Password), then try again.'))
    except UserFacingError:
        base_doc.close()
        raise

    insert_after = int(data.get('insertAfterPage', -1))
    start_at = -1 if insert_after < 0 else min(insert_after, base_doc.page_count)
    base_doc.insert_pdf(merge_doc, start_at=start_at)
    merge_doc.close()

    output_filename = stored_name_for(clean_display_name(data.get('displayName')))
    kwargs = dict(garbage=4, deflate=True)
    if password:   # keep the document's protection on the new working copy
        kwargs.update(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw=password, owner_pw=password)
    base_doc.save(os.path.join(UPLOAD_FOLDER, output_filename), **kwargs)
    num_pages = base_doc.page_count
    base_doc.close()
    return jsonify({'success': True, 'filename': output_filename, 'numPages': num_pages})


@app.route('/api/form-fields/<filename>')
def get_form_fields(filename):
    """
    Read AcroForm widget fields from a PDF and return them as JSON.

    XFA detection first: XFA is Adobe's proprietary dynamic form format that
    PyMuPDF cannot reliably render. We scan every xref object for the /XFA
    key — if found we return {xfa: true} immediately so the frontend can show
    a friendly fallback message instead of broken overlays.

    For standard AcroForm PDFs we return a JSON array of field objects. Each
    object has:
      name        — field name string
      page        — 0-based page index
      rect        — {x0, y0, x1, y1} normalized to 0–1 fractions of page size
                    so coordinates survive zoom and resize changes
      type        — "text" | "checkbox" | "radio" | "dropdown" | "listbox"
      value       — current value (string, or bool for checkboxes)
      exportValue — export value for radio buttons (identifies which button)
      options     — list of choice strings (dropdown / listbox only)
      readonly    — true if PDF_FIELD_FLAG_READ_ONLY is set (bit 0 of flags)

    Push-button (Button) and Signature widgets are skipped — they are not
    user-fillable text/choice fields.
    """
    safe_filename = secure_filename(filename)
    filepath = os.path.join(UPLOAD_FOLDER, safe_filename)

    if not os.path.exists(filepath):
        return jsonify({'error': 'File not found. Please re-open it and try again.'}), 404

    try:
        doc = open_pdf(filepath, source_password())

        # ── XFA detection ───────────────────────────────────────────────────
        # Scan every xref object for the string "/XFA" rather than walking
        # the object tree, because the AcroForm dict may be compressed or behind
        # an indirect reference that varies by PDF writer.
        xfa_found = False
        for xref in range(1, doc.xref_length()):
            try:
                if '/XFA' in doc.xref_object(xref, compressed=False):
                    xfa_found = True
                    break
            except Exception:
                pass  # Malformed xref object — skip and keep scanning

        if xfa_found:
            doc.close()
            return jsonify({'xfa': True})

        # ── Field-type mapping ──────────────────────────────────────────────
        TYPE_MAP = {
            'Text':        'text',
            'CheckBox':    'checkbox',
            'RadioButton': 'radio',
            'ComboBox':    'dropdown',
            'ListBox':     'listbox',
        }

        fields  = []
        buttons = []

        for page_idx in range(doc.page_count):
            page = doc[page_idx]
            pw   = page.rect.width   # page width  in PDF points
            ph   = page.rect.height  # page height in PDF points

            for widget in page.widgets():
                type_str = widget.field_type_string

                # ── Push-button: extract action info instead of skipping ──────
                if type_str == 'Button':
                    r = widget.rect
                    norm_rect = {
                        'x0': r.x0 / pw,
                        'y0': r.y0 / ph,
                        'x1': r.x1 / pw,
                        'y1': r.y1 / ph,
                    }

                    # Read the button label from the MK/CA entry (normal caption)
                    label = widget.field_name or ''
                    try:
                        mk = doc.xref_get_key(widget.xref, 'MK')
                        if mk and isinstance(mk, tuple) and mk[0] == 'dict':
                            # Walk the MK dict to find the CA entry
                            mk_str = mk[1]
                            ca_match = re.search(r'/CA\s*\(([^)]*)\)', mk_str)
                            if ca_match:
                                label = ca_match.group(1)
                    except Exception:
                        pass

                    # Determine action type from the widget's /A action dict
                    action_type   = 'unknown'
                    action_target = ''
                    try:
                        action_xref = doc.xref_get_key(widget.xref, 'A')
                        if action_xref and isinstance(action_xref, tuple):
                            # If the action is an indirect reference, follow it
                            if action_xref[0] == 'xref':
                                ref_xref = int(action_xref[1].split()[0])
                                action_str = doc.xref_object(ref_xref, compressed=False)
                            else:
                                action_str = action_xref[1] if action_xref[0] == 'dict' else ''
                            # Named action (e.g. /N /Print, /N /NextPage)
                            named_match = re.search(r'/S\s*/Named.*?/N\s*/(\w+)', action_str, re.DOTALL)
                            if named_match:
                                named_action = named_match.group(1).lower()
                                if named_action == 'print':
                                    action_type = 'print'
                                else:
                                    action_type   = 'named'
                                    action_target = named_match.group(1)
                            else:
                                # SubmitForm action with mailto URL
                                submit_match = re.search(r'/S\s*/SubmitForm', action_str)
                                if submit_match:
                                    url_match = re.search(r'/F\s*<<[^>]*?/F\s*\(([^)]+)\)', action_str)
                                    if url_match:
                                        action_type   = 'submit'
                                        action_target = url_match.group(1)
                                    else:
                                        action_type = 'submit'
                                else:
                                    # JavaScript action
                                    js_match = re.search(r'/S\s*/JavaScript', action_str)
                                    if js_match:
                                        action_type = 'javascript'
                                    # URI action
                                    uri_match = re.search(r'/S\s*/URI.*?/URI\s*\(([^)]+)\)', action_str, re.DOTALL)
                                    if uri_match:
                                        action_type   = 'uri'
                                        action_target = uri_match.group(1)
                    except Exception:
                        pass

                    buttons.append({
                        'name':          widget.field_name or '',
                        'page':          page_idx,
                        'rect':          norm_rect,
                        'label':         label,
                        'action_type':   action_type,
                        'action_target': action_target,
                    })
                    continue  # Don't add buttons to the fillable fields list

                if type_str == 'Signature':
                    continue  # Signature widgets are not fillable

                kind = TYPE_MAP.get(type_str)
                if kind is None:
                    continue  # Unknown type — skip safely

                r = widget.rect
                # Normalize rect to 0–1 fractions of page dimensions so
                # coordinates are zoom-independent. The overlay multiplies
                # back by (pageDimPts × scale) to get pixel positions.
                norm_rect = {
                    'x0': r.x0 / pw,
                    'y0': r.y0 / ph,
                    'x1': r.x1 / pw,
                    'y1': r.y1 / ph,
                }

                # PDF_FIELD_FLAG_READ_ONLY = bit position 1 (integer value 1)
                readonly = bool(widget.field_flags & 1)

                # Coerce value to a clean Python type
                raw_val = widget.field_value
                if raw_val is None:
                    raw_val = ''
                elif not isinstance(raw_val, bool):
                    raw_val = str(raw_val)

                # Read the widget's Acrobat JavaScript calculation script.
                # Most fields return None. Calculated fields (totals, products)
                # have a string like:
                #   AFSimple_Calculate("PRD", new Array("qty", "price"))
                # The frontend parses this to re-run calculations client-side
                # whenever a source field value changes, no JS engine required.
                script_calc = None
                try:
                    sc = widget.script_calc
                    script_calc = sc if sc else None
                except AttributeError:
                    pass  # PyMuPDF version does not expose script_calc — safe to ignore

                field_obj = {
                    'name':        widget.field_name or '',
                    'page':        page_idx,
                    'rect':        norm_rect,
                    'type':        kind,
                    'value':       raw_val,
                    'exportValue': '',          # filled below for radio buttons
                    'options':     [],          # filled below for dropdowns
                    'readonly':    readonly,
                    'script_calc': script_calc, # JS calc string or null
                }

                # Radio buttons: the export value identifies this specific
                # button in the group so the frontend can check/uncheck it.
                if kind == 'radio':
                    try:
                        field_obj['exportValue'] = widget.on_state_value or ''
                    except AttributeError:
                        field_obj['exportValue'] = ''

                # Dropdown / listbox: return selectable options list.
                if kind in ('dropdown', 'listbox'):
                    try:
                        field_obj['options'] = list(widget.choice_values or [])
                    except Exception:
                        field_obj['options'] = []

                fields.append(field_obj)

        doc.close()
        # Return both fillable fields and push-button definitions together.
        # The frontend uses fields[] for the FormOverlay and buttons[] for
        # the ButtonOverlay (HTML buttons rendered over the PDF canvas).
        return jsonify({'fields': fields, 'buttons': buttons})

    except Exception:
        # The PDF still opens without form mode — never show raw error text.
        app.logger.warning('KindPDF: could not read form fields from %s', safe_filename, exc_info=True)
        return jsonify({'fields': [], 'buttons': []})


@app.route('/api/save-form', methods=['POST'])
def save_form():
    """
    NOTE: no longer called by the frontend (Save includes formValues). Kept for API compatibility.

    Write filled form-field values into a PDF and return a downloadable copy.

    Accepts JSON body:
    {
      "filename": "uuid_original.pdf",
      "fields":   [{"name": "FieldName", "value": "User answer"}, ...]
    }

    For each supplied field, finds every matching widget on every page,
    coerces the value to the correct type (bool for checkboxes, str for
    others), then calls widget.update() to regenerate the appearance stream
    so the value is visible in every PDF viewer.

    Values are written as LIVE (non-flattened) AcroForm fields so they remain
    editable when the PDF is re-opened in KindPDF or any other viewer. Calling
    doc.bake() was removed because it caused a "cannot create array without a
    document" error in some PyMuPDF versions, and live fields are the correct
    behaviour for round-trip editing anyway.

    The ORIGINAL file is never modified. The filled copy is saved to a new
    UUID filename and returned as a browser download: "filled_form.pdf".
    """
    data = request.get_json()
    if not data:
        return jsonify({'error': 'No data received.'}), 400

    filename    = data.get('filename')
    fields_data = data.get('fields', [])

    if not filename:
        return jsonify({'error': 'No filename provided.'}), 400

    safe_filename = secure_filename(filename)
    filepath = os.path.join(UPLOAD_FOLDER, safe_filename)

    if not os.path.exists(filepath):
        return jsonify({'error': 'The original file was not found. Please re-open it and try again.'}), 404

    try:
        doc = open_pdf(filepath, source_password(data))

        # Build {field_name: new_value} for O(1) lookup
        field_values = {
            item['name']: item['value']
            for item in fields_data
            if isinstance(item, dict) and 'name' in item
        }

        # Walk every page's widgets and apply matching values.
        # set_widget_value() handles the crash that occurs with calculated fields
        # by falling back to xref_set_key() if widget.update() fails.
        for page in doc:
            for widget in page.widgets():
                field_name = widget.field_name or ''
                if field_name not in field_values:
                    continue
                set_widget_value(doc, widget, field_values[field_name])

        # Save with live (non-flattened) fields so the PDF remains editable
        # when re-opened in KindPDF or any other viewer. NOT calling doc.bake()
        # was the cause of the "cannot create array without a document" error
        # seen in some PyMuPDF versions, and is also the correct behaviour for
        # round-trip editing.
        output_filename = f'filled_{uuid.uuid4().hex}_{safe_filename}'
        output_path     = os.path.join(UPLOAD_FOLDER, output_filename)
        doc.save(output_path, garbage=4, deflate=True)
        doc.close()

        return send_from_directory(
            UPLOAD_FOLDER,
            output_filename,
            as_attachment=True,
            download_name='filled_form.pdf'
        )

    except UserFacingError:
        raise
    except Exception:
        app.logger.exception('KindPDF: error saving form %s', safe_filename)
        return jsonify({'error': 'Something went wrong while saving the form. Please try again.'}), 500


@app.route('/api/protect-pdf', methods=['POST'])
@friendly_errors('Something went wrong while locking the file. Please try again.')
def protect_pdf():
    """
    Download a password-protected (AES-256) copy that INCLUDES the user's edits (F-04).
    JSON body: the Save fields + password (the new password).
    If the file is already protected, sourcePassword unlocks it first and the
    new password replaces the old one.
    """
    data = _json_body()
    new_password = data.get('password', '')
    if not new_password:
        raise UserFacingError('Please enter a password before locking the file.', 400)
    doc, _, _ = build_output_doc(data)
    return pdf_download(doc, _name_with_suffix(data.get('displayName'), '_locked'),
                        keep_password=new_password)


@app.route('/api/unlock-pdf', methods=['POST'])
@friendly_errors('Something went wrong while removing the password. Please try again.')
def unlock_pdf():
    """
    Download a copy WITHOUT password protection that includes the user's edits.
    JSON body: the Save fields + password (the file's current password).
    """
    data = _json_body()
    password = data.get('password', '')
    if not password:
        raise UserFacingError('Please enter the current password for this file.', 400)

    probe = fitz.open(_stored_path(data.get('filename')))
    protected = probe.is_encrypted or _was_encrypted(probe)
    probe.close()
    if not protected:
        raise UserFacingError('This file does not have a password — there is nothing to remove.', 400)

    path = _stored_path(data.get('filename'))
    doc = open_pdf(path, password, wrong_password_message='That password is incorrect — please try again.')
    doc.close()
    doc, _, _ = build_output_doc(dict(data, sourcePassword=password))
    return pdf_download(doc, _name_with_suffix(data.get('displayName'), '_unlocked'), keep_password='')


# ============================================================
# PHASE 2.2 — FILE STORAGE ("My Files")
# ============================================================

# Matches the "{uuid4}_" prefix the upload route puts on stored filenames.
_UUID_PREFIX_RE = re.compile(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_', re.IGNORECASE
)


def _get_own_file(file_id):
    """Return (UserFile, None) or (None, error_response) for the signed-in user."""
    user_file = db.session.get(UserFile, file_id)
    if user_file is None:
        return None, (jsonify({'error': 'That file could not be found. It may have been deleted.'}), 404)
    if user_file.user_id != current_user.id:
        return None, (jsonify({'error': 'You do not have permission to change that file.'}), 403)
    return user_file, None


@app.route('/api/files', methods=['GET'])
@login_required
def list_files():
    """List the signed-in user's files, newest first."""
    files = (UserFile.query
             .filter_by(user_id=current_user.id)
             .order_by(UserFile.created_at.desc())
             .all())
    return jsonify([f.to_dict() for f in files])


@app.route('/api/files/<int:file_id>', methods=['DELETE'])
@login_required
def delete_file(file_id):
    """Delete a file from disk and from the user's library."""
    user_file, err = _get_own_file(file_id)
    if err:
        return err
    try:
        path = os.path.join(UPLOAD_FOLDER, secure_filename(user_file.stored_filename))
        if os.path.exists(path):
            os.remove(path)
        db.session.delete(user_file)
        db.session.commit()
        return jsonify({'success': True})
    except Exception as e:
        db.session.rollback()
        print(f'KindPDF: error deleting file {file_id}: {e}')
        return jsonify({'error': 'Could not delete the file. Please try again.'}), 500


@app.route('/api/files/<int:file_id>/rename', methods=['PATCH'])
@login_required
def rename_file(file_id):
    """Change the display name only — the file on disk keeps its stored name."""
    user_file, err = _get_own_file(file_id)
    if err:
        return err
    data = request.get_json(silent=True) or {}
    new_name = (data.get('new_name') or '').strip()
    if not new_name:
        return jsonify({'error': 'Please enter a name for the file.'}), 400
    if len(new_name) > 255:
        return jsonify({'error': 'That name is too long — please use 255 characters or fewer.'}), 400
    user_file.original_filename = new_name
    user_file.updated_at = _utcnow()
    db.session.commit()
    return jsonify(user_file.to_dict())


@app.route('/api/files/<int:file_id>/save', methods=['POST'])
@login_required
def save_file_version(file_id):
    """
    Save a new version of a My Files document (multipart form field "file") — F-13.

    The new version is written under a NEW stored name and the library record is
    pointed at it. The previous file is left in place because the viewer may
    still be working from it (re-applying annotations to an already-annotated
    file would duplicate them). Once it is no longer in My Files and hasn't been
    used for a day, cleanup_old_files() removes it (B-04).
    """
    user_file, err = _get_own_file(file_id)
    if err:
        return err
    upload = request.files.get('file')
    if upload is None or upload.filename == '':
        return jsonify({'error': 'No file was sent. Please try saving again.'}), 400
    try:
        new_stored = stored_name_for(user_file.original_filename)
        path = os.path.join(UPLOAD_FOLDER, new_stored)
        upload.save(path)
        user_file.stored_filename = new_stored
        user_file.file_size = os.path.getsize(path)
        user_file.updated_at = _utcnow()
        db.session.commit()
        return jsonify(user_file.to_dict())
    except Exception:
        db.session.rollback()
        app.logger.exception('KindPDF: error saving new version of file %s', file_id)
        return jsonify({'error': 'Could not save the file. Please try again.'}), 500


@app.route('/api/files/claim', methods=['POST'])
def claim_file():
    """
    Add an already-uploaded file to the signed-in user's My Files (session 7).
    Called silently by the frontend right after sign-in when a PDF is open.
    Idempotent: returns the existing record if this user already has it.
    """
    if not current_user.is_authenticated:
        return jsonify({'error': 'Please sign in to save files to My Files.'}), 401

    data = request.get_json(silent=True) or {}
    stored = secure_filename(data.get('filename') or '')
    if not stored:
        return jsonify({'error': 'No file was specified.'}), 400

    path = os.path.join(UPLOAD_FOLDER, stored)
    if not os.path.exists(path):
        return jsonify({'error': 'That file could not be found. Please open it again.'}), 404

    existing = UserFile.query.filter_by(user_id=current_user.id, stored_filename=stored).first()
    if existing:
        return jsonify(existing.to_dict()), 200

    # Prefer the real name the frontend knows (keeps accents / non-English letters);
    # otherwise recover it from the stored name by removing the "{uuid}_" prefix.
    display_name = clean_display_name(data.get('displayName') or _UUID_PREFIX_RE.sub('', stored) or stored)
    user_file = UserFile(
        user_id=current_user.id,
        original_filename=display_name[:255],
        stored_filename=stored,
        file_size=os.path.getsize(path),
    )
    db.session.add(user_file)
    db.session.commit()
    return jsonify(user_file.to_dict()), 201


# ============================================================
# PHASE 2.1 — ACCOUNTS / AUTH
# ============================================================

_EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')


@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    email        = (data.get('email') or '').strip().lower()
    password     = data.get('password') or ''
    display_name = (data.get('display_name') or '').strip()

    if not display_name:
        return jsonify({'error': 'Please enter your name.'}), 400
    if not _EMAIL_RE.match(email):
        return jsonify({'error': 'Please enter a valid email address.'}), 400
    if len(password) < 8:
        return jsonify({'error': 'Your password needs to be at least 8 characters long.'}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'An account with that email already exists. Try signing in instead.'}), 409

    user = User(email=email,
                password_hash=generate_password_hash(password),
                display_name=display_name[:120])
    db.session.add(user)
    db.session.commit()
    login_user(user, remember=True)
    return jsonify({'success': True, **user.to_public_dict()}), 201


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    email    = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    user = User.query.filter_by(email=email).first() if email else None
    if user is None or not user.password_hash or not check_password_hash(user.password_hash, password):
        return jsonify({'error': "That email and password don't match. Please try again."}), 401
    if not user.is_active:
        return jsonify({'error': 'This account has been turned off. Please contact support.'}), 403

    login_user(user, remember=True)
    return jsonify({'success': True, **user.to_public_dict()})


@app.route('/api/auth/logout', methods=['POST'])
def logout():
    logout_user()
    return jsonify({'success': True})


@app.route('/api/auth/me', methods=['GET'])
def me():
    """
    Always 200 so the frontend can call it on every page load without errors.
    `desktop: true` tells the app to hide Sign In / Sign Out (desktop mode).
    """
    if current_user.is_authenticated:
        return jsonify({**current_user.to_public_dict(), 'desktop': DESKTOP_MODE})
    return jsonify({'user_id': None, 'desktop': DESKTOP_MODE})


@app.route('/api/auth/google', methods=['POST'])
def auth_google():
    return jsonify({'error': 'Sign in with Google is coming soon. For now, please use your email address.'}), 501


@app.route('/api/auth/apple', methods=['POST'])
def auth_apple():
    return jsonify({'error': 'Sign in with Apple is coming soon. For now, please use your email address.'}), 501


# ── Serving the built React app (desktop .exe) ───────────────────────────────
# In development the React dev server (port 3000) shows the screens, and in
# Docker nginx does. The desktop app has neither, so Flask serves the build
# itself — one address for screens and /api, no second server to fail.
if STATIC_DIR:
    app.static_folder = os.path.join(STATIC_DIR, 'static')   # /static/js/main.<hash>.js etc.

    @app.route('/', defaults={'path': ''})
    @app.route('/<path:path>')
    def serve_app(path):
        if path.startswith('api/'):
            return jsonify({'error': 'Not found.'}), 404
        full = os.path.join(STATIC_DIR, path)
        if path and os.path.isfile(full):
            response = send_from_directory(STATIC_DIR, path)
        else:
            response = send_from_directory(STATIC_DIR, 'index.html')
            path = 'index.html'
        if path in ('index.html', 'sw.js', 'manifest.json'):
            response.headers['Cache-Control'] = 'no-cache'
        return response


if __name__ == '__main__':
    print("KindPDF backend starting on http://localhost:5000")
    # Debug mode (auto-reload + interactive debugger) only when asked for (B-12):
    #   PowerShell:  $env:KINDPDF_DEBUG = "1"; python app.py
    app.run(debug=os.environ.get('KINDPDF_DEBUG') == '1', port=5000)
