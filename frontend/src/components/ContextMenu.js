// frontend/src/components/ContextMenu.js
// KindPDF — right-click menu for things the user has added to the page
// (text, notes, signatures, drawings): Cut / Copy / Paste / Edit / Delete.
//
// Props:
//   x, y     — where the menu opens (screen coordinates of the right-click)
//   items    — [{ key, label, icon, shortcut, onClick, danger, disabled }]
//   onClose  — called when the menu should close (click outside, Esc, scroll)
//
// Every item has an icon AND a text label (design rule 1). Keyboard: ↑ ↓ to move,
// Enter to choose, Esc to close.

import React, { useEffect, useRef, useState } from 'react';

const ICONS = {
  cut: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" />
      <path strokeLinecap="round" d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12" />
    </svg>
  ),
  copy: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  ),
  paste: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
    </svg>
  ),
  edit: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  ),
  delete: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14z" />
    </svg>
  ),
};

export default function ContextMenu({ x, y, items, onClose }) {
  const menuRef = useRef(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [focusIdx, setFocusIdx] = useState(-1);

  // Keep the menu on screen
  useEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
      top:  Math.max(8, Math.min(y, window.innerHeight - r.height - 8)),
    });
  }, [x, y]);

  // Close on click outside, Esc, scroll or window resize
  useEffect(() => {
    const onDown = e => { if (menuRef.current && !menuRef.current.contains(e.target)) onClose(); };
    const onKey = e => {
      const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter(i => i >= 0);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        if (!enabled.length) return;
        const at = enabled.indexOf(focusIdx);
        const next = e.key === 'ArrowDown'
          ? enabled[(at + 1) % enabled.length]
          : enabled[(at - 1 + enabled.length) % enabled.length];
        setFocusIdx(next);
      } else if (e.key === 'Enter' && focusIdx >= 0) {
        e.preventDefault(); e.stopPropagation();
        items[focusIdx].onClick(); onClose();
      }
    };
    const onScroll = () => onClose();
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [items, focusIdx, onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Actions"
      className="fixed z-[100] min-w-[180px] bg-white border border-gray-200 rounded-xl shadow-2xl py-1.5"
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={e => e.preventDefault()}
    >
      {items.map((item, i) => (
        <button
          key={item.key}
          role="menuitem"
          disabled={item.disabled}
          onMouseEnter={() => setFocusIdx(i)}
          onClick={() => { if (!item.disabled) { item.onClick(); onClose(); } }}
          className={`w-full flex items-center gap-3 px-3.5 py-2 text-left text-base transition-colors ${
            item.disabled
              ? 'text-gray-300 cursor-not-allowed'
              : item.danger
              ? `text-red-600 ${focusIdx === i ? 'bg-red-50' : ''}`
              : `text-gray-800 ${focusIdx === i ? 'bg-blue-50' : ''}`
          }`}
        >
          {ICONS[item.icon]}
          <span className="flex-1">{item.label}</span>
          {item.shortcut && <span className="text-sm text-gray-400">{item.shortcut}</span>}
        </button>
      ))}
    </div>
  );
}
