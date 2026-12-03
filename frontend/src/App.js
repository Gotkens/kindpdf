// frontend/src/App.js
// KindPDF — Root component
// Controls whether we show the home screen or the PDF viewer.
// Phase 2.1: Added user auth state, AuthModal, and success/info banners.
// PWA:       Added beforeinstallprompt listener and install banner.
// Dec 2026:  Unsaved-changes protection (F-01), fresh viewer per file (F-02),
//            Sign In on the home screen (F-22).

import React, { useState, useEffect, useRef } from 'react';
import HomeScreen from './components/HomeScreen';
import PDFViewer from './components/PDFViewer';
import AuthModal from './components/AuthModal';
import MyFilesModal from './components/MyFilesModal';
import UnsavedChangesDialog from './components/UnsavedChangesDialog';

function App() {
  // ── PDF state ─────────────────────────────────────────────────────────────
  // null means no PDF is open — show the home screen.
  const [pdfFile, setPdfFile]         = useState(null);   // URL to fetch from backend
  const [pdfName, setPdfName]         = useState('');     // Display name for the title bar
  const [pdfFilename, setPdfFilename] = useState('');     // Backend filename (UUID-prefixed)

  // ── Auth state (Phase 2.1) ────────────────────────────────────────────────
  const [currentUser, setCurrentUser]       = useState(null);         // { email, display_name } or null
  const [showAuthModal, setShowAuthModal]   = useState(false);
  const [authModalView, setAuthModalView]   = useState('signin');     // 'signin' | 'register'

  // ── My Files modal (Phase 2.2) ────────────────────────────────────────────
  const [showMyFilesModal, setShowMyFilesModal] = useState(false);

  // ── Unsaved-changes protection (F-01) ─────────────────────────────────────
  // viewerDirty: the open PDF has changes that haven't been saved yet.
  // pendingLeave: the action (close / open another file) waiting for the
  //   user's answer in the "Save your changes first?" dialog.
  // viewerSaveRef: PDFViewer puts its Save function here so the dialog's
  //   "Save my changes" button can save before leaving.
  const [viewerDirty, setViewerDirty]   = useState(false);
  const [pendingLeave, setPendingLeave] = useState(null);
  const [leaveSaving, setLeaveSaving]   = useState(false);
  const viewerSaveRef = useRef(null);

  // ── PWA install prompt ────────────────────────────────────────────────────
  // The browser fires 'beforeinstallprompt' when the app meets PWA criteria
  // and hasn't been installed yet. We capture the event so we can trigger
  // the native install dialog when the user clicks our "Install" button.
  const [installPrompt, setInstallPrompt]       = useState(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);

  // ── Top-of-screen success banner ──────────────────────────────────────────
  // Shows a green banner for 3 seconds after successful sign-in or registration.
  const [successBanner, setSuccessBanner] = useState('');
  const bannerTimerRef = useRef(null);

  // Helper: show a success banner for 3 seconds, then hide it
  const showSuccessBanner = (message) => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    setSuccessBanner(message);
    bannerTimerRef.current = setTimeout(() => setSuccessBanner(''), 3000);
  };

  // ── Hydrate auth state on first load ─────────────────────────────────────
  // Call GET /api/auth/me — if a session cookie already exists, restore the user.
  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((data) => {
        if (data.user_id) {
          // desktop: true = the home-PC app. There is no sign-in there; the
          // backend signs in one local user automatically (AccountControls then
          // shows only My Files).
          setCurrentUser({ email: data.email, display_name: data.display_name, desktop: !!data.desktop });
        }
      })
      .catch(() => {
        // Network error on startup — ignore; user will just be logged out
      });
  }, []);

  // ── Desktop app: tell the window whether there are unsaved changes ────────
  // The desktop window can't show the browser's "Leave site?" warning, so it
  // asks the backend instead when the user clicks the window's X.
  const isDesktop = !!(currentUser && currentUser.desktop);
  useEffect(() => {
    if (!isDesktop) return;
    fetch('/api/desktop/unsaved', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unsaved: !!(pdfFile && viewerDirty) }),
    }).catch(() => {});
  }, [isDesktop, pdfFile, viewerDirty]);

  // ── PWA install prompt listener ───────────────────────────────────────────
  useEffect(() => {
    const handleBeforeInstall = (e) => {
      // Prevent the browser's default mini-infobar
      e.preventDefault();
      // Save the event so we can trigger it from our own button
      setInstallPrompt(e);
      setShowInstallBanner(true);
    };

    const handleAppInstalled = () => {
      // Hide the banner once the user installs via any method
      setShowInstallBanner(false);
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    installPrompt.userChoice.then(() => {
      setInstallPrompt(null);
      setShowInstallBanner(false);
    });
  };

  // ── PDF handlers ──────────────────────────────────────────────────────────
  // Called by HomeScreen when the user successfully uploads a PDF.
  // filename = the unique name the backend assigned
  // originalName = the human-readable filename (e.g. "my-contract.pdf")
  const handlePdfLoaded = (filename, originalName) => {
    setPdfFile(`/api/pdf/${filename}`);
    setPdfName(originalName);
    setPdfFilename(filename);
  };

  // Run `action` now, or — if the open PDF has unsaved changes — ask first.
  const requestLeave = (action) => {
    if (pdfFile && viewerDirty) {
      setPendingLeave(() => action);
    } else {
      action();
    }
  };

  // "Save your changes first?" dialog answers
  const handleLeaveSave = async () => {
    const save = viewerSaveRef.current;
    setLeaveSaving(true);
    const saved = save ? await save() : false;
    setLeaveSaving(false);
    const action = pendingLeave;
    setPendingLeave(null);
    if (saved && action) { setViewerDirty(false); action(); }
  };
  const handleLeaveDiscard = () => {
    const action = pendingLeave;
    setPendingLeave(null);
    setViewerDirty(false);
    if (action) action();
  };

  // Called when the user clicks "Open a different file"
  const handleClose = () => {
    requestLeave(() => {
      setPdfFile(null);
      setPdfName('');
      setPdfFilename('');
      setViewerDirty(false);
    });
  };

  // ── Auth handlers ─────────────────────────────────────────────────────────
  const handleSignInClick = () => {
    setAuthModalView('signin');
    setShowAuthModal(true);
  };

  const handleSignOutClick = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // If the network call fails we still clear local state
    }
    setCurrentUser(null);
    setShowMyFilesModal(false);
  };

  // Called by AuthModal on successful login or registration
  const handleAuthSuccess = ({ email, display_name, message }) => {
    setCurrentUser({ email, display_name });
    showSuccessBanner(message);

    // If a PDF was already open before the user signed in, silently claim it so
    // it appears in My Files. Fire-and-forget — any failure is swallowed so the
    // login success flow is never interrupted or affected.
    if (pdfFilename) {
      fetch('/api/files/claim', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: pdfFilename, displayName: pdfName }),
      }).catch(() => {});
    }
  };

  // ── My Files handlers (Phase 2.2) ─────────────────────────────────────────
  // Called when the user clicks "Open" on a file in the My Files modal.
  // Closes the modal and opens the PDF in the viewer — identical to uploading.
  // Asks first if the currently open PDF has unsaved changes (F-01).
  const handleOpenFileFromLibrary = (storedFilename, originalName) => {
    setShowMyFilesModal(false);
    requestLeave(() => {
      setPdfFile(`/api/pdf/${storedFilename}`);
      setPdfName(originalName);
      setPdfFilename(storedFilename);
      setViewerDirty(false);
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 relative">

      {/* ── PWA install banner — full-width, top of screen ───────────────────
          Only appears when the browser signals the app can be installed.
          Dismissible with ✕. Disappears automatically after install.
      ── */}
      {showInstallBanner && (
        <div
          role="banner"
          className="fixed top-0 left-0 right-0 z-40 bg-blue-600 text-white px-4 py-3 shadow-md"
        >
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center gap-3">

            {/* Left: icon + message */}
            <div className="flex items-start gap-3 flex-1">
              {/* Download / install icon */}
              <svg
                className="w-5 h-5 flex-shrink-0 mt-0.5"
                fill="none" stroke="currentColor" viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <p className="text-base leading-snug">
                Install KindPDF on your device for quick access — works like a desktop app.
              </p>
            </div>

            {/* Right: Install button + dismiss */}
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={handleInstallClick}
                title="Install KindPDF as a desktop app"
                className="flex items-center gap-1.5 px-4 py-2 border-2 border-white text-white font-semibold text-base rounded-lg hover:bg-blue-700 transition-colors"
              >
                {/* Download icon */}
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Install
              </button>

              <button
                onClick={() => setShowInstallBanner(false)}
                title="Dismiss this message"
                aria-label="Dismiss install prompt"
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-blue-700 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ── Green success banner — floats above everything ─────────────────── */}
      {successBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-0 left-0 right-0 z-50 flex justify-center pt-4 px-4 pointer-events-none"
        >
          <div className="bg-green-600 text-white text-base font-semibold px-6 py-3 rounded-xl shadow-lg flex items-center gap-2 pointer-events-auto">
            {/* Checkmark icon */}
            <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
            {successBanner}
          </div>
        </div>
      )}

      {/* ── Main content: home screen or PDF viewer ───────────────────────── */}
      {pdfFile ? (
        <PDFViewer
          // key: a brand-new viewer for every file, so nothing (annotations,
          // undo history, search, selected tools) carries over from the last one (F-02)
          key={pdfFile}
          pdfUrl={pdfFile}
          pdfName={pdfName}
          pdfFilename={pdfFilename}
          onClose={handleClose}
          currentUser={currentUser}
          onSignInClick={handleSignInClick}
          onSignOutClick={handleSignOutClick}
          onMyFilesClick={() => setShowMyFilesModal(true)}
          onDirtyChange={setViewerDirty}
          saveRef={viewerSaveRef}
        />
      ) : (
        <HomeScreen
          onPdfLoaded={handlePdfLoaded}
          currentUser={currentUser}
          onSignInClick={handleSignInClick}
          onSignOutClick={handleSignOutClick}
          onMyFilesClick={() => setShowMyFilesModal(true)}
        />
      )}

      {/* ── "Save your changes first?" (F-01) ─────────────────────────────── */}
      <UnsavedChangesDialog
        isOpen={!!pendingLeave}
        isSaving={leaveSaving}
        onSave={handleLeaveSave}
        onDiscard={handleLeaveDiscard}
        onCancel={() => setPendingLeave(null)}
      />

      {/* ── Auth modal — rendered at root level, sits above everything ────── */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        initialView={authModalView}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* ── My Files modal — Phase 2.2 ────────────────────────────────────── */}
      <MyFilesModal
        isOpen={showMyFilesModal}
        onClose={() => setShowMyFilesModal(false)}
        onOpenFile={handleOpenFileFromLibrary}
      />
    </div>
  );
}

export default App;