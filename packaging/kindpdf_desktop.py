"""
KindPDF desktop launcher (Windows) — the program inside KindPDF.exe.

What it does, in order:
  1. If KindPDF is already open, brings that window to the front and stops
     (so double-clicking the icon twice never opens two copies).
  2. Points the backend at the user's own data folder
     (%LOCALAPPDATA%\\KindPDF: uploads, database, log) and switches on desktop
     mode (no sign-in; My Files always available).
  3. Starts the backend with Waitress (a production web server) on this
     computer only (127.0.0.1) — nothing is reachable from the network.
  4. Waits until the backend answers, then opens KindPDF in its own window
     (pywebview + Microsoft Edge WebView2, which is built into Windows 10/11).
  5. When the user closes the window with unsaved changes, asks first.
  6. If the window can't be opened, falls back to the normal web browser.
  7. Anything that goes wrong is written to %LOCALAPPDATA%\\KindPDF\\kindpdf.log
     and shown as a plain-English message — never a silent failure.

Development / testing:
  python packaging\\kindpdf_desktop.py            (uses frontend\\build — run `npm run build` first)
  set KINDPDF_DESKTOP_DEBUG=1                     (right-click → Inspect in the window)
  set KINDPDF_DESKTOP_NO_WINDOW=1                 (server only, for automated tests)
"""

import logging
import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser

APP_TITLE = 'KindPDF'
PREFERRED_PORT = 51735          # same address every time when free (keeps browser storage)
IS_WINDOWS = sys.platform == 'win32'


# ── Folders ───────────────────────────────────────────────────────────────────

def bundle_dir():
    """Folder holding the program files (inside the .exe build, or the repo when run as a script)."""
    if getattr(sys, 'frozen', False):
        return getattr(sys, '_MEIPASS', os.path.dirname(sys.executable))
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # repo root


def static_dir():
    built = os.path.join(bundle_dir(), 'frontend_build')            # inside the .exe
    return built if os.path.isdir(built) else os.path.join(bundle_dir(), 'frontend', 'build')


DATA_DIR = os.path.join(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~'), 'KindPDF')
os.makedirs(DATA_DIR, exist_ok=True)
LOG_PATH = os.path.join(DATA_DIR, 'kindpdf.log')


# ── Logging (a windowed .exe has no console, so everything goes to the log) ─

def setup_logging():
    try:
        if os.path.getsize(LOG_PATH) > 2 * 1024 * 1024:   # keep the log small
            os.replace(LOG_PATH, LOG_PATH + '.old')
    except OSError:
        pass
    logging.basicConfig(
        filename=LOG_PATH, level=logging.INFO, encoding='utf-8',
        format='%(asctime)s %(levelname)s %(name)s: %(message)s')
    log_file = open(LOG_PATH, 'a', encoding='utf-8', buffering=1)
    if sys.stdout is None:
        sys.stdout = log_file
    if sys.stderr is None:
        sys.stderr = log_file


log = logging.getLogger('kindpdf.desktop')


# ── Small Windows helpers (plain Win32 calls — no extra libraries) ────────────

MB_OK, MB_YESNO = 0x0, 0x4
MB_ICONERROR, MB_ICONWARNING, MB_ICONINFO = 0x10, 0x30, 0x40
MB_DEFBUTTON2, MB_TOPMOST, MB_SETFOREGROUND = 0x100, 0x40000, 0x10000
IDYES = 6


def message_box(text, title=APP_TITLE, flags=MB_OK | MB_ICONINFO):
    """Show a Windows message box (or print, when not on Windows). Returns the button id."""
    if IS_WINDOWS:
        import ctypes
        return ctypes.windll.user32.MessageBoxW(None, text, title, flags | MB_TOPMOST | MB_SETFOREGROUND)
    print(f'[{title}] {text}')
    return IDYES


def already_running():
    """True if another KindPDF is open (a named Windows mutex is held). Keeps the mutex alive."""
    if not IS_WINDOWS:
        return False
    import ctypes
    global _mutex
    _mutex = ctypes.windll.kernel32.CreateMutexW(None, False, 'KindPDF-Desktop-SingleInstance')
    return ctypes.windll.kernel32.GetLastError() == 183      # ERROR_ALREADY_EXISTS


def bring_existing_window_forward():
    import ctypes
    hwnd = ctypes.windll.user32.FindWindowW(None, APP_TITLE)
    if hwnd:
        ctypes.windll.user32.ShowWindow(hwnd, 9)             # SW_RESTORE
        ctypes.windll.user32.SetForegroundWindow(hwnd)
        return True
    return False


# ── The backend server ────────────────────────────────────────────────────────

def pick_port():
    for port in (PREFERRED_PORT, 0):
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            s.bind(('127.0.0.1', port))
            return s.getsockname()[1]
        except OSError:
            continue
        finally:
            s.close()
    raise RuntimeError('No free network port on this computer.')


def start_backend(port):
    """Import the Flask app in desktop mode and serve it with Waitress in a background thread."""
    os.environ['KINDPDF_DESKTOP'] = '1'
    os.environ['KINDPDF_DATA_DIR'] = DATA_DIR
    os.environ['KINDPDF_STATIC_DIR'] = static_dir()
    if not getattr(sys, 'frozen', False):
        sys.path.insert(0, os.path.join(bundle_dir(), 'backend'))
    import app as kindpdf_app                                 # backend/app.py
    from waitress import create_server
    server = create_server(kindpdf_app.app, host='127.0.0.1', port=port, threads=8)
    thread = threading.Thread(target=server.run, name='kindpdf-server', daemon=True)
    thread.start()
    return kindpdf_app, server


def wait_until_ready(url, timeout=30):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url + '/api/hello', timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.25)
    return False


# ── The window ────────────────────────────────────────────────────────────────

def open_window(url, kindpdf_app):
    """Open KindPDF in its own window. Returns normally when the window is closed."""
    import webview                                            # pywebview
    webview.settings['ALLOW_DOWNLOADS'] = True                # "Save As" shows a save dialog
    webview.settings['OPEN_EXTERNAL_LINKS_IN_BROWSER'] = True

    window = webview.create_window(
        APP_TITLE, url,
        width=1280, height=860, min_size=(800, 600),
        maximized=True, text_select=True, zoomable=False,
        background_color='#F3F4F6')

    def on_closing():
        # The app reports unsaved changes to the backend (DESKTOP_STATE). Ask first.
        if kindpdf_app.DESKTOP_STATE.get('unsaved'):
            answer = message_box(
                'You have changes that are not saved yet.\n\n'
                'Close KindPDF anyway? Your changes will be lost.\n\n'
                'Choose "No" to go back and save them.',
                'Close KindPDF?', MB_YESNO | MB_ICONWARNING | MB_DEFBUTTON2)
            if answer != IDYES:
                return False                                  # cancel closing
        return True

    window.events.closing += on_closing
    webview.start(
        gui='edgechromium',                                   # never fall back to Internet Explorer
        debug=os.environ.get('KINDPDF_DESKTOP_DEBUG') == '1',
        private_mode=False,                                   # keep settings between runs
        storage_path=os.path.join(DATA_DIR, 'webview'))


def browser_fallback(url):
    log.warning('Opening KindPDF in the web browser instead of its own window.')
    webbrowser.open(url)
    message_box(
        'KindPDF is open in your web browser.\n\n'
        'Keep this message open while you work.\n'
        'Click OK when you are finished to close KindPDF.',
        APP_TITLE, MB_OK | MB_ICONINFO)


# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    setup_logging()
    log.info('KindPDF desktop starting (data folder: %s)', DATA_DIR)

    if already_running():
        log.info('KindPDF is already open — bringing it to the front.')
        if not bring_existing_window_forward():
            message_box('KindPDF is already open. Look for it on the taskbar at the bottom of the screen.')
        return

    try:
        port = pick_port()
        kindpdf_app, server = start_backend(port)
        url = f'http://127.0.0.1:{port}'
        if not wait_until_ready(url):
            raise RuntimeError('The KindPDF engine did not start within 30 seconds.')
        log.info('Backend ready at %s', url)
    except Exception:
        log.exception('KindPDF could not start')
        message_box(
            'Sorry — KindPDF could not start.\n\n'
            'Please try again. If it keeps happening, send this file to whoever '
            f'set up KindPDF for you:\n\n{LOG_PATH}',
            'KindPDF could not start', MB_OK | MB_ICONERROR)
        return

    try:
        if os.environ.get('KINDPDF_DESKTOP_NO_WINDOW') == '1':
            print(url, flush=True)                            # automated tests
            while True:
                time.sleep(3600)
        try:
            open_window(url, kindpdf_app)
        except Exception:
            log.exception('Could not open the KindPDF window')
            browser_fallback(url)
    finally:
        log.info('KindPDF closing.')
        try:
            server.close()
        except Exception:
            pass


if __name__ == '__main__':
    main()
