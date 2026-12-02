// frontend/src/components/UnsavedChangesDialog.js
// KindPDF — "You have unsaved changes" dialog (review F-01).
//
// Shown before anything that would throw away the user's work: closing the
// file, opening a different file, etc. Three clear choices:
//   1. Save my changes  — saves, then continues
//   2. Don't save       — continues and discards the changes
//   3. Cancel           — stays on the current file
//
// Props: isOpen, isSaving, onSave, onDiscard, onCancel

import React, { useEffect } from 'react';

function UnsavedChangesDialog({ isOpen, isSaving = false, onSave, onDiscard, onCancel }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = e => { if (e.key === 'Escape' && !isSaving) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSaving, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="unsaved-title"
      onClick={() => { if (!isSaving) onCancel(); }}
    >
      <div className="bg-white rounded-xl shadow-2xl p-6 mx-4 max-w-md w-full" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3 mb-3">
          <span className="text-2xl mt-0.5" aria-hidden="true">💾</span>
          <h2 id="unsaved-title" className="text-lg font-semibold text-gray-900">
            Save your changes first?
          </h2>
        </div>
        <p className="text-base text-gray-700 mb-6 leading-relaxed">
          You have changes to this PDF that are not saved yet — like signatures, notes,
          highlights, filled-in form fields or page changes. If you leave without saving,
          they will be lost.
        </p>

        <div className="flex flex-col sm:flex-row-reverse gap-3">
          <button
            onClick={onSave}
            disabled={isSaving}
            autoFocus
            title="Save a copy of this PDF with your changes, then continue"
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-base font-medium transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
            </svg>
            {isSaving ? 'Saving…' : 'Save my changes'}
          </button>
          <button
            onClick={onDiscard}
            disabled={isSaving}
            title="Leave without saving — your changes will be lost"
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-base font-medium transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            Don't save
          </button>
          <button
            onClick={onCancel}
            disabled={isSaving}
            title="Stay on this file"
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-base font-medium transition-colors disabled:opacity-60 sm:mr-auto"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default UnsavedChangesDialog;
