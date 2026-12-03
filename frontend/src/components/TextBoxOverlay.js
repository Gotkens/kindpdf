// frontend/src/components/TextBoxOverlay.js
// KindPDF — Text Box HTML overlay component.
//
// Renders a draggable, editable text box directly on the PDF page.
//
// Modes:
//   isNewlyPlaced  — starts immediately in edit mode
//   isSelected     — shows a blue selection border; toolbar controls apply to this box
//   display mode   — shows styled text; drag to move, double-click (or right-click →
//                    Edit) to edit; with the Add Text tool active, one click edits
//   edit mode      — typing happens right on the page (Dec 2026): no box, no Done
//                    button — the text looks exactly as it will be saved, with a
//                    blinking cursor. Clicking elsewhere or Enter finishes
//                    (Shift+Enter = new line), Esc cancels, an empty box disappears.

import React, { useState, useRef, useEffect, useCallback } from 'react';

// CSS font stacks for every font name exposed in the UI
export const FONT_FAMILY_MAP = {
  'Arial':                  'Arial, Helvetica, sans-serif',
  'Helvetica':              '"Helvetica Neue", Helvetica, Arial, sans-serif',
  'Times New Roman':        '"Times New Roman", Times, serif',
  'Georgia':                'Georgia, "Times New Roman", serif',
  'Verdana':                'Verdana, Geneva, Tahoma, sans-serif',
  'Tahoma':                 'Tahoma, Geneva, sans-serif',
  'Trebuchet MS':           '"Trebuchet MS", Helvetica, sans-serif',
  'Impact':                 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif',
  'Comic Sans MS':          '"Comic Sans MS", "Comic Sans", cursive',
  'Courier New':            '"Courier New", Courier, monospace',
  'Palatino Linotype':      '"Palatino Linotype", "Book Antiqua", Palatino, serif',
  'Garamond':               'Garamond, "Times New Roman", serif',
  'Arial Black':            '"Arial Black", "Arial Bold", Gadget, sans-serif',
  'Century Gothic':         '"Century Gothic", CenturyGothic, AppleGothic, sans-serif',
  'Calibri':                'Calibri, Candara, Segoe, "Segoe UI", Optima, Arial, sans-serif',
  'Cambria':                'Cambria, "Hoefler Text", "Liberation Serif", Times, serif',
  'Gill Sans MT':           '"Gill Sans MT", "Gill Sans", "Gill Sans Nova", Calibri, sans-serif',
  'Franklin Gothic Medium': '"Franklin Gothic Medium", "Arial Narrow Bold", Arial, sans-serif',
  'Lucida Sans':            '"Lucida Sans", "Lucida Grande", "Lucida Sans Unicode", sans-serif',
  'Segoe UI':               '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif',
  // Legacy values kept for backward compatibility with annotations saved in older format
  'sans-serif': 'Arial, Helvetica, sans-serif',
  'serif':      '"Times New Roman", Times, serif',
  'monospace':  '"Courier New", Courier, monospace',
  'cursive':    '"Comic Sans MS", cursive',
};

export default function TextBoxOverlay({
  ann,                 // { id, x, y, text, fontSize, fontFamily, color }
  scale,
  onDelete,
  onUpdate,            // called with { x, y } | { text } | { fontFamily } etc.
  onSelect,            // called when box is clicked (not dragging)
  onContextMenu,       // (event) => void — right-click menu (Cut / Copy / Edit / Delete)
  isSelected,
  isNewlyPlaced,       // if true, start immediately in edit mode
  editOnClick,         // Add Text tool active: a single click starts editing
  editRequest,         // changes (e.g. a counter) when the parent asks to edit this box
  eraserActive,
  interactionDisabled, // disable pointer events when a non-eraser tool is active
}) {
  const [isEditing, setIsEditing]   = useState(isNewlyPlaced || false);
  const [editText, setEditText]     = useState(ann.text || '');
  const [hovered, setHovered]       = useState(false);
  const containerRef      = useRef(null);
  const textareaRef       = useRef(null);
  const isDraggingRef     = useRef(false);
  const localPosRef       = useRef({ x: ann.x, y: ann.y });
  const isEditingRef      = useRef(isEditing);
  const editTextRef       = useRef(editText);

  useEffect(() => { isEditingRef.current = isEditing; }, [isEditing]);
  useEffect(() => { editTextRef.current = editText; }, [editText]);

  // Sync position when parent changes ann (e.g. undo)
  useEffect(() => {
    localPosRef.current = { x: ann.x, y: ann.y };
    if (containerRef.current && !isDraggingRef.current) {
      containerRef.current.style.left = `${ann.x * scale}px`;
      containerRef.current.style.top  = `${ann.y * scale}px`;
    }
  }, [ann.x, ann.y, scale]);

  // Sync edit text when parent changes ann.text (e.g. undo)
  useEffect(() => {
    if (!isEditing) setEditText(ann.text || '');
  }, [ann.text, isEditing]);

  // Put the cursor after the last letter (like clicking at the end of a line).
  const focusAtEnd = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.focus();
    const end = ta.value.length;
    ta.setSelectionRange(end, end);
  }, []);

  useEffect(() => { if (isEditing) focusAtEnd(); }, [isEditing, focusAtEnd]);

  // The parent asked to edit this box (right-click → Edit).
  useEffect(() => {
    if (!editRequest) return;
    setEditText(ann.text || '');
    setIsEditing(true);
    setTimeout(focusAtEnd, 0);
  }, [editRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  // After the font, size, colour or Bold/Italic/Underline changes from the toolbar
  // while typing, give the cursor back so the user can keep typing.
  useEffect(() => {
    if (isEditingRef.current) setTimeout(focusAtEnd, 0);
  }, [ann.fontSize, ann.fontFamily, ann.color, ann.isBold, ann.isItalic, ann.isUnderline, focusAtEnd]);

  // ── Finish / cancel editing ──────────────────────────────────────
  const commitEdit = useCallback(() => {
    if (!isEditingRef.current) return;
    isEditingRef.current = false;
    setIsEditing(false);
    const text = editTextRef.current.replace(/\s+$/, '');   // drop trailing spaces / lines
    if (!text.trim()) onDelete();
    else if (text !== ann.text) onUpdate({ text });
  }, [ann.text, onDelete, onUpdate]);

  const cancelEdit = useCallback(() => {
    isEditingRef.current = false;
    setIsEditing(false);
    setEditText(ann.text || '');
    if (!ann.text) onDelete();
  }, [ann.text, onDelete]);

  // Clicking anywhere else finishes the text — except the toolbar's text style
  // controls (font, size, colour, B / I / U; marked data-text-style-controls), which
  // the user may set before or while typing. Save, Undo, tools etc. finish it first.
  useEffect(() => {
    if (!isEditing) return;
    const onDocMouseDown = e => {
      if (textareaRef.current && textareaRef.current.contains(e.target)) return;
      if (e.target.closest && e.target.closest('[data-text-style-controls]')) return;
      commitEdit();
    };
    document.addEventListener('mousedown', onDocMouseDown, true);
    return () => document.removeEventListener('mousedown', onDocMouseDown, true);
  }, [isEditing, commitEdit]);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); cancelEdit(); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitEdit(); }   // Shift+Enter = new line
  };

  const handleBlur = (e) => {
    // Focus moved to the text style controls: keep editing (cursor comes back after).
    if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-text-style-controls]')) return;
    // No new focus target = a mouse click on something that can't take focus, or the
    // window lost focus (Alt+Tab). Mouse clicks are judged by the click watcher above.
    if (!e.relatedTarget) return;
    commitEdit();   // keyboard (Tab) or another field took the focus
  };

  // ── Drag to move / click to select or edit ───────────────────────
  const handleMouseDown = useCallback((e) => {
    if (e.button !== 0) return;                      // right-click → context menu only
    if (eraserActive) { onDelete(); return; }
    if (isEditing) return; // let clicks fall through to the textarea
    e.preventDefault();
    e.stopPropagation();
    isDraggingRef.current = false;
    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startX      = localPosRef.current.x;
    const startY      = localPosRef.current.y;

    const onMouseMove = (moveEvt) => {
      const dx = (moveEvt.clientX - startMouseX) / scale;
      const dy = (moveEvt.clientY - startMouseY) / scale;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) isDraggingRef.current = true;
      if (isDraggingRef.current && containerRef.current) {
        localPosRef.current = { x: startX + dx, y: startY + dy };
        containerRef.current.style.left = `${localPosRef.current.x * scale}px`;
        containerRef.current.style.top  = `${localPosRef.current.y * scale}px`;
      }
    };
    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup',   onMouseUp);
      if (isDraggingRef.current) {
        onUpdate({ x: localPosRef.current.x, y: localPosRef.current.y });
      } else {
        if (onSelect) onSelect();
        if (editOnClick) { setEditText(ann.text || ''); setIsEditing(true); }
      }
      isDraggingRef.current = false;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup',   onMouseUp);
  }, [eraserActive, isEditing, scale, onDelete, onUpdate, onSelect, editOnClick, ann.text]);

  const handleDoubleClick = (e) => {
    if (eraserActive) return;
    e.stopPropagation();
    setEditText(ann.text || '');
    setIsEditing(true);
  };

  const handleContextMenu = (e) => {
    if (isEditing || eraserActive || !onContextMenu) return;   // native menu while typing
    e.preventDefault();
    e.stopPropagation();
    if (onSelect) onSelect();
    onContextMenu(e);
  };

  // ── Styles (identical while typing and when finished) ────────────
  const cssFontFamily = FONT_FAMILY_MAP[ann.fontFamily] || ann.fontFamily || 'Arial, Helvetica, sans-serif';
  const fontSize      = (ann.fontSize || 14) * scale;
  const color         = ann.color || '#1a1a1a';
  const fontWeight    = ann.isBold ? 'bold' : 'normal';
  const textDecoration = ann.isUnderline ? 'underline' : 'none';
  const fontStyle      = ann.isItalic ? 'italic' : 'normal';   // F-23
  const textStyle = {
    fontSize, fontFamily: cssFontFamily, fontWeight, textDecoration, fontStyle, color,
    lineHeight: 1.4, margin: 0, whiteSpace: 'pre',
  };

  // Size the typing area to exactly fit the text (plus room for the cursor).
  const lines = (editText || '').split('\n');
  const measure = measureCtx();
  measure.font = `${fontStyle} ${fontWeight} ${fontSize}px ${cssFontFamily}`;
  const textW = Math.max(...lines.map(l => measure.measureText(l).width), 0);
  const editW = Math.ceil(textW + fontSize * 0.6);
  const editH = Math.ceil(lines.length * fontSize * 1.4);

  return (
    <div
      ref={containerRef}
      className="absolute z-20"
      style={{
        left: ann.x * scale,
        top:  ann.y * scale,
        pointerEvents: interactionDisabled ? 'none' : 'auto',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={handleContextMenu}
    >
      {isEditing ? (
        // ── Typing right on the page ─────────────────────────────
        <textarea
          ref={textareaRef}
          value={editText}
          onChange={e => setEditText(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          onClick={e => e.stopPropagation()}
          onMouseDown={e => e.stopPropagation()}
          aria-label="Type your text"
          wrap="off"
          spellCheck
          className="block bg-transparent border-0 outline-none resize-none overflow-hidden"
          style={{
            ...textStyle,
            padding: '2px 4px',          // same as the finished text below
            width: editW + 8,
            height: editH + 4,
            boxSizing: 'border-box',
            caretColor: color,
          }}
        />
      ) : (
        // ── Display mode ─────────────────────────────────────────
        <div
          className={`relative px-1 py-0.5 rounded transition-all select-none ${
            editOnClick ? 'cursor-text' : 'cursor-move'
          } ${
            eraserActive
              ? 'outline outline-2 outline-red-400 bg-red-50 bg-opacity-60 cursor-crosshair'
              : isSelected
              ? 'outline outline-2 outline-blue-500 shadow-sm'
              : hovered
              ? 'outline outline-1 outline-blue-200'
              : ''
          }`}
          onMouseDown={handleMouseDown}
          onDoubleClick={handleDoubleClick}
          onClick={e => e.stopPropagation()}  // prevent page-container deselect on same click
          title={
            eraserActive
              ? 'Click to delete this text'
              : editOnClick
              ? 'Click to change this text'
              : 'Click to select · Drag to move · Double-click to change the text · Right-click for more'
          }
        >
          <p style={{ ...textStyle, pointerEvents: 'none' }}>
            {ann.text || ' ' /* non-breaking space keeps height */}
          </p>

          {/* ✕ delete button — visible on hover or when selected */}
          {(hovered || isSelected) && !eraserActive && (
            <button
              onMouseDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); onDelete(); }}
              title="Delete this text box"
              aria-label="Delete text box"
              className="absolute -top-2.5 -right-2.5 w-5 h-5 flex items-center justify-center rounded-full bg-gray-200 hover:bg-red-100 hover:text-red-600 text-gray-500 text-sm shadow transition-colors z-30"
              style={{ lineHeight: 1 }}
            >
              ✕
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// One shared off-screen canvas for measuring text widths.
let _measureCtx = null;
function measureCtx() {
  if (!_measureCtx) _measureCtx = document.createElement('canvas').getContext('2d');
  return _measureCtx;
}
