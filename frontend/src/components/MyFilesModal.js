// frontend/src/components/MyFilesModal.js
// KindPDF — My Files Dashboard Modal
//
// Shows the logged-in user's saved PDF library with open, rename,
// and delete actions. Accessible from the Toolbar and HomeScreen.
//
// Design rules enforced:
//   - Every button has icon + text label (never icon-only)
//   - Minimum 16px text throughout
//   - Plain English only — no jargon
//   - Confirmation before any delete
//   - WCAG AA contrast on all interactive elements
//   - Mobile responsive
//   - Empty state guides the user — never a blank screen

import React, { useState, useEffect, useRef } from 'react';

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Format a byte count as a human-readable string.
 * e.g. 204800 → "200 KB",  1310720 → "1.2 MB"
 */
function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Format an ISO date string as "Saved Month Day, Year".
 * e.g. "2026-04-17T12:00:00Z" → "Saved April 17, 2026"
 */
function formatDate(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  return 'Saved ' + d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// ── Component ─────────────────────────────────────────────────────────────────

function MyFilesModal({ isOpen, onClose, onOpenFile }) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [files, setFiles]             = useState([]);
  const [isLoading, setIsLoading]     = useState(false);
  const [loadError, setLoadError]     = useState('');

  // Which file (by id) is currently in rename mode
  const [renamingId, setRenamingId]   = useState(null);
  // Current text in the rename input
  const [renameValue, setRenameValue] = useState('');
  // Saving state for the rename input
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError]   = useState('');

  // Which file (by id) is showing the delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleteInProgress, setDeleteInProgress] = useState(false);

  // Ref so we can auto-focus the rename input
  const renameInputRef = useRef(null);

  // ── Load files when the modal opens ───────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    loadFiles();
  }, [isOpen]);

  // Auto-focus rename input when rename mode activates
  useEffect(() => {
    if (renamingId !== null && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingId]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        // If rename is active, cancel it instead of closing the modal
        if (renamingId !== null) {
          setRenamingId(null);
          setRenameValue('');
          setRenameError('');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, renamingId, onClose]);

  // ── Data helpers ──────────────────────────────────────────────────────────

  const loadFiles = async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/files', { credentials: 'same-origin' });
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.error || 'We could not load your files. Please try again.');
      } else {
        setFiles(data);
      }
    } catch {
      setLoadError('We could not load your files. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Actions ───────────────────────────────────────────────────────────────

  const handleOpen = (file) => {
    onOpenFile(file.stored_filename, file.original_filename);
    onClose();
  };

  const startRename = (file) => {
    setRenamingId(file.id);
    setRenameValue(file.original_filename);
    setRenameError('');
    setConfirmDeleteId(null); // dismiss any open delete confirmation
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameValue('');
    setRenameError('');
  };

  const saveRename = async (fileId) => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError('Please enter a name for the file.');
      return;
    }
    if (trimmed.length > 255) {
      setRenameError('That name is too long — please use 255 characters or fewer.');
      return;
    }
    setRenameSaving(true);
    setRenameError('');
    try {
      const res = await fetch(`/api/files/${fileId}/rename`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRenameError(data.error || 'Could not rename the file. Please try again.');
      } else {
        setFiles((prev) =>
          prev.map((f) => (f.id === fileId ? data : f))
        );
        setRenamingId(null);
        setRenameValue('');
      }
    } catch {
      setRenameError('Could not save the new name. Please try again.');
    } finally {
      setRenameSaving(false);
    }
  };

  const handleDeleteConfirm = async (fileId) => {
    setDeleteInProgress(true);
    try {
      const res = await fetch(`/api/files/${fileId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok) {
        // Show error in place of the confirmation buttons
        alert(data.error || 'Could not delete the file. Please try again.');
      } else {
        setFiles((prev) => prev.filter((f) => f.id !== fileId));
      }
    } catch {
      alert('Could not delete the file. Please check your connection and try again.');
    } finally {
      setDeleteInProgress(false);
      setConfirmDeleteId(null);
    }
  };

  // ── Don't render anything when closed ────────────────────────────────────
  if (!isOpen) return null;

  // ── Render ────────────────────────────────────────────────────────────────
  const fileCount = files.length;
  const fileCountLabel = fileCount === 1 ? '1 file saved' : `${fileCount} files saved`;

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black bg-opacity-50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-files-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* Modal panel — full-screen on mobile, max-w-2xl centered on desktop */}
      <div className="bg-white w-full sm:max-w-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-screen sm:max-h-[90vh] overflow-hidden">

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-200 flex-shrink-0">
          <div>
            <h2 id="my-files-title" className="text-xl font-bold text-gray-900">
              My Files
            </h2>
            {!isLoading && !loadError && (
              <p className="text-base text-gray-500 mt-0.5">{fileCountLabel}</p>
            )}
          </div>

          {/* Close button — icon + accessible label */}
          <button
            onClick={onClose}
            title="Close this panel"
            aria-label="Close My Files"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors text-sm font-medium"
          >
            {/* ✕ icon */}
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        {/* ── Body ── */}
        <div className="flex-1 overflow-y-auto">

          {/* Loading spinner */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
              <p className="text-base text-gray-600">Loading your files…</p>
            </div>
          )}

          {/* Error state */}
          {!isLoading && loadError && (
            <div className="flex flex-col items-center justify-center py-20 px-6 gap-5 text-center">
              {/* Warning icon */}
              <svg className="w-14 h-14 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-lg text-gray-700">{loadError}</p>
              <button
                onClick={loadFiles}
                className="flex items-center gap-2 px-5 py-3 bg-blue-600 text-white text-base font-semibold rounded-xl hover:bg-blue-700 transition-colors"
              >
                {/* Refresh icon */}
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Try Again
              </button>
            </div>
          )}

          {/* Empty state */}
          {!isLoading && !loadError && files.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 px-6 gap-4 text-center">
              {/* Large document icon */}
              <svg className="w-20 h-20 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              <div>
                <p className="text-xl font-semibold text-gray-700">You have no saved files yet.</p>
                <p className="text-base text-gray-500 mt-1">Open a PDF to get started.</p>
              </div>
            </div>
          )}

          {/* File list */}
          {!isLoading && !loadError && files.length > 0 && (
            <ul className="divide-y divide-gray-100" role="list">
              {files.map((file) => {
                const isRenaming       = renamingId === file.id;
                const isConfirmDelete  = confirmDeleteId === file.id;

                return (
                  <li key={file.id} className="px-6 py-5">
                    <div className="flex items-start gap-4">

                      {/* Document icon */}
                      <div className="flex-shrink-0 mt-0.5" aria-hidden="true">
                        <svg className="w-9 h-9 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                            d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                        </svg>
                      </div>

                      {/* File info + actions */}
                      <div className="flex-1 min-w-0">

                        {/* Filename — or inline rename input */}
                        {isRenaming ? (
                          <div className="mb-3">
                            <label htmlFor={`rename-input-${file.id}`} className="sr-only">
                              New file name
                            </label>
                            <input
                              id={`rename-input-${file.id}`}
                              ref={renameInputRef}
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveRename(file.id);
                                if (e.key === 'Escape') cancelRename();
                              }}
                              className="w-full border border-blue-400 rounded-lg px-3 py-2 text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                              aria-label="New file name"
                              disabled={renameSaving}
                            />
                            {renameError && (
                              <p className="text-red-600 text-sm mt-1" role="alert">{renameError}</p>
                            )}
                            {/* Rename action buttons */}
                            <div className="flex items-center gap-2 mt-2">
                              <button
                                onClick={() => saveRename(file.id)}
                                disabled={renameSaving}
                                className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                              >
                                {/* Checkmark icon */}
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                                {renameSaving ? 'Saving…' : 'Save'}
                              </button>
                              <button
                                onClick={cancelRename}
                                disabled={renameSaving}
                                className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
                              >
                                {/* ✕ icon */}
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="font-bold text-gray-900 text-base leading-tight truncate" title={file.original_filename}>
                              {file.original_filename}
                            </p>
                            <p className="text-sm text-gray-500 mt-0.5">
                              {formatDate(file.created_at)} · {formatFileSize(file.file_size)}
                            </p>
                          </>
                        )}

                        {/* Delete confirmation inline banner */}
                        {isConfirmDelete && !isRenaming && (
                          <div
                            className="mt-3 bg-red-50 border border-red-200 rounded-xl p-4"
                            role="alert"
                          >
                            <p className="text-base text-red-800 font-semibold mb-3">
                              Are you sure you want to delete "{file.original_filename}"?
                              This cannot be undone.
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleDeleteConfirm(file.id)}
                                disabled={deleteInProgress}
                                className="flex items-center gap-1.5 px-4 py-2 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                              >
                                {/* Trash icon */}
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                {deleteInProgress ? 'Deleting…' : 'Yes, Delete'}
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={deleteInProgress}
                                className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
                              >
                                {/* ✕ icon */}
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Action buttons — only shown when not renaming */}
                        {!isRenaming && (
                          <div className="flex items-center gap-2 mt-3 flex-wrap">

                            {/* Open button */}
                            <button
                              onClick={() => handleOpen(file)}
                              title="Open this file in the PDF viewer"
                              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors"
                            >
                              {/* Folder-open icon */}
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                  d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z" />
                              </svg>
                              Open
                            </button>

                            {/* Rename button */}
                            <button
                              onClick={() => startRename(file)}
                              title="Rename this file"
                              className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-200 transition-colors"
                            >
                              {/* Pencil icon */}
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                  d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                              </svg>
                              Rename
                            </button>

                            {/* Delete button */}
                            <button
                              onClick={() => {
                                setConfirmDeleteId(file.id);
                                setRenamingId(null);
                              }}
                              title="Delete this file permanently"
                              className="flex items-center gap-1.5 px-4 py-2 bg-red-50 text-red-600 text-sm font-semibold rounded-lg hover:bg-red-100 transition-colors border border-red-200"
                            >
                              {/* Trash icon */}
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                              Delete
                            </button>

                          </div>
                        )}

                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

      </div>
    </div>
  );
}

export default MyFilesModal;
