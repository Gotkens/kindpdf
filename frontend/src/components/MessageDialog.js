// frontend/src/components/MessageDialog.js
// KindPDF — simple message box that replaces the browser's alert() (review F-12).
//
// Props:
//   isOpen   {bool}
//   title    {string}  short heading, e.g. "Could not save your PDF"
//   message  {string}  plain-English explanation
//   tone     {'error' | 'success' | 'info'}  (default 'info')
//   onClose  {fn}      called by the OK button, Escape, or a click outside

import React, { useEffect } from 'react';

const TONES = {
  error:   { icon: '⚠️', ring: 'bg-red-100' },
  success: { icon: '✅', ring: 'bg-green-100' },
  info:    { icon: 'ℹ️', ring: 'bg-blue-100' },
};

function MessageDialog({ isOpen, title, message, tone = 'info', onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const t = TONES[tone] || TONES.info;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="message-dialog-title"
      aria-describedby="message-dialog-body"
      onClick={onClose}
    >
      <div className="bg-white rounded-xl shadow-2xl p-6 mx-4 max-w-sm w-full" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3 mb-3">
          <span className={`w-9 h-9 rounded-full ${t.ring} flex items-center justify-center flex-shrink-0 text-lg`} aria-hidden="true">
            {t.icon}
          </span>
          <h2 id="message-dialog-title" className="text-lg font-semibold text-gray-900 mt-1">{title}</h2>
        </div>
        <p id="message-dialog-body" className="text-base text-gray-700 mb-6 leading-relaxed">{message}</p>
        <div className="flex justify-end">
          <button
            onClick={onClose}
            autoFocus
            title="Close this message"
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-base font-medium transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

export default MessageDialog;
