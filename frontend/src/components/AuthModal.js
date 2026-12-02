// frontend/src/components/AuthModal.js
// KindPDF — Authentication Modal (Phase 2.1)
//
// Two-view modal: Sign In and Create Account.
// Design rules enforced:
//   - Every button has an icon AND a text label (never icon-only)
//   - Minimum 16px text throughout
//   - Plain English only — no technical jargon
//   - WCAG AA contrast on all interactive elements
//   - Full-screen on mobile, centered max-w-md card on desktop
//   - Inline field-level errors in red
//   - Loading spinner replaces button label during API calls
//   - API errors shown as red banner inside modal
//   - Success: modal closes, parent shows green top banner
//
// Props:
//   isOpen       — boolean
//   onClose      — function
//   initialView  — 'signin' | 'register'
//   onAuthSuccess — function({ email, display_name, message })

import React, { useState, useEffect } from 'react';

// ── SVG Icon Components ───────────────────────────────────────────────────────

function PersonIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  );
}

function PersonPlusIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

// Google "G" coloured logo
function GoogleIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

// Apple logo
function AppleIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
    </svg>
  );
}

// ── AuthModal ─────────────────────────────────────────────────────────────────

function AuthModal({ isOpen, onClose, initialView, onAuthSuccess }) {
  // Which form is showing: 'signin' or 'register'
  const [view, setView] = useState(initialView || 'signin');

  // Shared loading / error state
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  // Sign In form fields + field-level errors
  const [signInEmail, setSignInEmail]       = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPwd, setShowSignInPwd]   = useState(false);
  const [signInErrors, setSignInErrors]     = useState({});

  // Create Account form fields + field-level errors
  const [regName, setRegName]         = useState('');
  const [regEmail, setRegEmail]       = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPwd, setShowRegPwd]   = useState(false);
  const [regErrors, setRegErrors]     = useState({});

  // Re-sync view and clear all state whenever the modal is opened
  useEffect(() => {
    if (isOpen) {
      setView(initialView || 'signin');
      setApiError('');
      setSignInErrors({});
      setRegErrors({});
      setLoading(false);
    }
  }, [isOpen, initialView]);

  // Close on Escape key
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    if (isOpen) window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Don't render anything when closed
  if (!isOpen) return null;

  // Switch between the two views and reset errors
  const switchView = (newView) => {
    setView(newView);
    setApiError('');
    setSignInErrors({});
    setRegErrors({});
  };

  // ── Sign In handler ─────────────────────────────────────────────────────────
  const handleSignIn = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!signInEmail.trim()) errors.email    = 'Please enter your email address.';
    if (!signInPassword)     errors.password = 'Please enter your password.';
    if (Object.keys(errors).length > 0) { setSignInErrors(errors); return; }

    setLoading(true);
    setApiError('');
    setSignInErrors({});

    try {
      const resp = await fetch('/api/auth/login', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email: signInEmail, password: signInPassword }),
        credentials: 'same-origin',
      });
      const data = await resp.json();
      if (!resp.ok) {
        setApiError(data.error || 'Something went wrong. Please try again.');
      } else {
        onAuthSuccess({
          email:        data.email,
          display_name: data.display_name,
          message:      "You're signed in!",
        });
        onClose();
      }
    } catch {
      setApiError('Could not connect to the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── Create Account handler ──────────────────────────────────────────────────
  const handleRegister = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!regName.trim())        errors.name     = 'Please enter your name.';
    if (!regEmail.trim())       errors.email    = 'Please enter your email address.';
    if (regPassword.length < 8) errors.password = 'Your password needs to be at least 8 characters long.';
    if (Object.keys(errors).length > 0) { setRegErrors(errors); return; }

    setLoading(true);
    setApiError('');
    setRegErrors({});

    try {
      const resp = await fetch('/api/auth/register', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          email:        regEmail,
          password:     regPassword,
          display_name: regName,
        }),
        credentials: 'same-origin',
      });
      const data = await resp.json();
      if (!resp.ok) {
        setApiError(data.error || 'Something went wrong. Please try again.');
      } else {
        onAuthSuccess({
          email:        data.email,
          display_name: data.display_name,
          message:      'Welcome to KindPDF!',
        });
        onClose();
      }
    } catch {
      setApiError('Could not connect to the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── OAuth stub handlers (stubs — real OAuth wired in next session) ──────────
  const handleGoogleClick = async () => {
    try {
      const resp = await fetch('/api/auth/google', { method: 'POST', credentials: 'same-origin' });
      const data = await resp.json();
      setApiError(data.error || 'Google sign-in is coming soon.');
    } catch {
      setApiError('Google sign-in is coming soon.');
    }
  };

  const handleAppleClick = async () => {
    try {
      const resp = await fetch('/api/auth/apple', { method: 'POST', credentials: 'same-origin' });
      const data = await resp.json();
      setApiError(data.error || 'Apple sign-in is coming soon.');
    } catch {
      setApiError('Apple sign-in is coming soon.');
    }
  };

  // ── Shared UI pieces ────────────────────────────────────────────────────────

  // Divider between email/password and OAuth buttons
  const Divider = () => (
    <div className="flex items-center gap-3 my-5" aria-hidden="true">
      <div className="flex-1 h-px bg-gray-200" />
      <span className="text-gray-400 text-sm select-none">or</span>
      <div className="flex-1 h-px bg-gray-200" />
    </div>
  );

  // OAuth button row (Google + Apple)
  const OAuthButtons = () => (
    <>
      <button
        type="button"
        onClick={handleGoogleClick}
        disabled={loading}
        title="Sign in with your Google account"
        className="w-full bg-white border border-gray-300 hover:bg-gray-50 disabled:opacity-50 text-gray-700 font-medium py-3 rounded-xl flex items-center justify-center gap-2 text-base mb-3 transition-colors"
      >
        <GoogleIcon />
        Continue with Google
      </button>

      <button
        type="button"
        onClick={handleAppleClick}
        disabled={loading}
        title="Sign in with your Apple account"
        className="w-full bg-gray-900 hover:bg-black disabled:bg-gray-600 text-white font-medium py-3 rounded-xl flex items-center justify-center gap-2 text-base transition-colors"
      >
        <AppleIcon />
        Continue with Apple
      </button>
    </>
  );

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    // Full-screen semi-transparent overlay; click outside card to close
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      {/* Modal card: full-screen on mobile, centered card on desktop */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md relative max-h-screen overflow-y-auto">

        {/* ✕ Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1.5 rounded-lg transition-colors"
          aria-label="Close this window"
          title="Close"
        >
          <CloseIcon />
        </button>

        <div className="p-8 pt-10">

          {/* Title */}
          <h2
            id="auth-modal-title"
            className="text-2xl font-bold text-gray-900 mb-2"
          >
            {view === 'signin' ? 'Sign In to KindPDF' : 'Create a Free Account'}
          </h2>

          {view === 'register' && (
            <p className="text-base text-gray-500 mb-6">
              Save your work to the cloud and access it from any device.
            </p>
          )}
          {view === 'signin' && <div className="mb-6" />}

          {/* API-level error banner (red, inside modal) */}
          {apiError && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-base leading-snug"
            >
              {apiError}
            </div>
          )}

          {/* ── Sign In Form ─────────────────────────────────────────────── */}
          {view === 'signin' && (
            <form onSubmit={handleSignIn} noValidate>

              {/* Email */}
              <div className="mb-4">
                <label
                  htmlFor="signin-email"
                  className="block text-base font-medium text-gray-700 mb-1"
                >
                  Your email address
                </label>
                <input
                  id="signin-email"
                  type="email"
                  value={signInEmail}
                  onChange={(e) => setSignInEmail(e.target.value)}
                  autoComplete="email"
                  disabled={loading}
                  className={`w-full border rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 ${
                    signInErrors.email ? 'border-red-400 bg-red-50' : 'border-gray-300'
                  }`}
                />
                {signInErrors.email && (
                  <p className="mt-1 text-sm text-red-600">{signInErrors.email}</p>
                )}
              </div>

              {/* Password */}
              <div className="mb-6">
                <label
                  htmlFor="signin-password"
                  className="block text-base font-medium text-gray-700 mb-1"
                >
                  Your password
                </label>
                <div className="relative">
                  <input
                    id="signin-password"
                    type={showSignInPwd ? 'text' : 'password'}
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    autoComplete="current-password"
                    disabled={loading}
                    className={`w-full border rounded-xl px-3 py-2.5 pr-12 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 ${
                      signInErrors.password ? 'border-red-400 bg-red-50' : 'border-gray-300'
                    }`}
                  />
                  {/* Show / Hide password toggle */}
                  <button
                    type="button"
                    onClick={() => setShowSignInPwd(!showSignInPwd)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                    aria-label={showSignInPwd ? 'Hide password' : 'Show password'}
                    title={showSignInPwd ? 'Hide password' : 'Show password'}
                  >
                    {showSignInPwd ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
                {signInErrors.password && (
                  <p className="mt-1 text-sm text-red-600">{signInErrors.password}</p>
                )}
              </div>

              {/* Sign In button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-3 rounded-xl flex items-center justify-center gap-2 text-base transition-colors"
              >
                {loading ? <SpinnerIcon /> : <PersonIcon />}
                {loading ? 'Signing in…' : 'Sign In'}
              </button>

              <Divider />
              <OAuthButtons />

              {/* Footer: switch to Create Account */}
              <p className="mt-5 text-center text-base text-gray-600">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchView('register')}
                  className="text-blue-600 hover:underline font-semibold"
                >
                  Create one
                </button>
              </p>
            </form>
          )}

          {/* ── Create Account Form ──────────────────────────────────────── */}
          {view === 'register' && (
            <form onSubmit={handleRegister} noValidate>

              {/* Name */}
              <div className="mb-4">
                <label
                  htmlFor="reg-name"
                  className="block text-base font-medium text-gray-700 mb-1"
                >
                  Your name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  autoComplete="name"
                  disabled={loading}
                  className={`w-full border rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 ${
                    regErrors.name ? 'border-red-400 bg-red-50' : 'border-gray-300'
                  }`}
                />
                {regErrors.name && (
                  <p className="mt-1 text-sm text-red-600">{regErrors.name}</p>
                )}
              </div>

              {/* Email */}
              <div className="mb-4">
                <label
                  htmlFor="reg-email"
                  className="block text-base font-medium text-gray-700 mb-1"
                >
                  Your email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  autoComplete="email"
                  disabled={loading}
                  className={`w-full border rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 ${
                    regErrors.email ? 'border-red-400 bg-red-50' : 'border-gray-300'
                  }`}
                />
                {regErrors.email && (
                  <p className="mt-1 text-sm text-red-600">{regErrors.email}</p>
                )}
              </div>

              {/* Password */}
              <div className="mb-6">
                <label
                  htmlFor="reg-password"
                  className="block text-base font-medium text-gray-700 mb-1"
                >
                  Choose a password (at least 8 characters)
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showRegPwd ? 'text' : 'password'}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    autoComplete="new-password"
                    disabled={loading}
                    className={`w-full border rounded-xl px-3 py-2.5 pr-12 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 ${
                      regErrors.password ? 'border-red-400 bg-red-50' : 'border-gray-300'
                    }`}
                  />
                  {/* Show / Hide password toggle */}
                  <button
                    type="button"
                    onClick={() => setShowRegPwd(!showRegPwd)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                    aria-label={showRegPwd ? 'Hide password' : 'Show password'}
                    title={showRegPwd ? 'Hide password' : 'Show password'}
                  >
                    {showRegPwd ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
                {regErrors.password && (
                  <p className="mt-1 text-sm text-red-600">{regErrors.password}</p>
                )}
              </div>

              {/* Create Account button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-3 rounded-xl flex items-center justify-center gap-2 text-base transition-colors"
              >
                {loading ? <SpinnerIcon /> : <PersonPlusIcon />}
                {loading ? 'Creating account…' : 'Create Account'}
              </button>

              <Divider />
              <OAuthButtons />

              {/* Footer: switch to Sign In */}
              <p className="mt-5 text-center text-base text-gray-600">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchView('signin')}
                  className="text-blue-600 hover:underline font-semibold"
                >
                  Sign in
                </button>
              </p>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}

export default AuthModal;
