// frontend/src/components/AccountControls.js
// KindPDF — Sign In / account buttons, shared by the viewer Toolbar and the
// Home screen (review F-22) so the two can never drift apart.
//
// Signed out: "Sign In" button (person icon + label).
// Signed in:  initials circle, display name, "My Files" and "Sign Out" buttons.
// Markup and styling are unchanged from the original Toolbar version.

import React from 'react';

// Derive a 1–2 letter avatar from display_name or email prefix
export function getInitials(user) {
  const name = user.display_name || user.email.split('@')[0];
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

// The label shown next to the avatar (display name or email prefix)
export function getDisplayLabel(user) {
  return user.display_name || user.email.split('@')[0];
}

function AccountControls({ currentUser, onSignInClick, onSignOutClick, onMyFilesClick }) {
  if (!currentUser) {
    /* Logged-out state: subtle Sign In button */
    return (
      <button
        onClick={onSignInClick}
        title="Sign in or create a free account to save your files"
        aria-label="Sign in to KindPDF"
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors text-sm font-medium"
      >
        {/* Person icon */}
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        <span>Sign In</span>
      </button>
    );
  }

  /* Desktop app (home PC): no accounts — just My Files, always available */
  if (currentUser.desktop) {
    return (
      <button
        onClick={onMyFilesClick}
        title="View and open your saved PDF files"
        aria-label="My Files"
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors text-sm font-medium"
      >
        {/* Folder icon */}
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
        </svg>
        <span>My Files</span>
      </button>
    );
  }

  /* Logged-in state: avatar circle + display name + My Files + Sign Out */
  return (
    <div className="flex items-center gap-2">
      {/* Avatar circle with user initials */}
      <div
        className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0"
        aria-hidden="true"
        title={currentUser.email}
      >
        <span className="text-white text-sm font-bold select-none">
          {getInitials(currentUser)}
        </span>
      </div>

      {/* Display name (hidden on very small screens) */}
      <span className="hidden md:block text-sm font-medium text-gray-700 max-w-[120px] truncate"
        title={getDisplayLabel(currentUser)}>
        {getDisplayLabel(currentUser)}
      </span>

      {/* My Files button (Phase 2.2) */}
      <button
        onClick={onMyFilesClick}
        title="View and open your saved PDF files"
        aria-label="My Files"
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors text-sm font-medium"
      >
        {/* Folder icon */}
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
        </svg>
        <span className="hidden sm:inline">My Files</span>
      </button>

      {/* Sign Out button */}
      <button
        onClick={onSignOutClick}
        title="Sign out of your account"
        aria-label="Sign out"
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors text-sm font-medium"
      >
        {/* Door-exit icon */}
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
        </svg>
        <span className="hidden sm:inline">Sign Out</span>
      </button>
    </div>
  );
}

export default AccountControls;
