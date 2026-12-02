// rotateAnnotations.js — keep annotations attached to the page content when a
// page is turned (B-09).
//
// Annotations are stored in "view space": PDF points at zoom 1, measured on the
// page exactly as it is shown on screen (including its rotation). When the user
// turns a page by 90°, 180° or 270°, every annotation on that page has to move
// so it stays on the same words. These helpers do that move.
//
// Text boxes, sticky notes and signatures keep their size and stay upright;
// only their position follows the page. Highlights, underlines, cross-outs and
// drawings are turned with the page.

// Move one point by a clockwise turn of `delta` degrees.
// w, h = size of the page as shown BEFORE the turn.
export function rotatePoint(x, y, w, h, delta) {
  switch (delta) {
    case 90:  return { x: h - y, y: x };
    case 180: return { x: w - x, y: h - y };
    case 270: return { x: y,     y: w - x };
    default:  return { x, y };
  }
}

// Turn an {x, y, w, h} rectangle and return its new bounding rectangle.
function rotateRect(r, w, h, delta) {
  const corners = [
    rotatePoint(r.x,       r.y,       w, h, delta),
    rotatePoint(r.x + r.w, r.y + r.h, w, h, delta),
  ];
  const xs = corners.map(c => c.x);
  const ys = corners.map(c => c.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { ...r, x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

// Move a box that stays upright (text box, signature): turn its centre point.
function moveUprightBox(ann, boxW, boxH, w, h, delta) {
  const c = rotatePoint(ann.x + boxW / 2, ann.y + boxH / 2, w, h, delta);
  return { ...ann, x: c.x - boxW / 2, y: c.y - boxH / 2 };
}

// Same size estimate the backend uses when it writes a text box into the PDF.
function textBoxSize(ann) {
  const fontSize = ann.fontSize || 14;
  const lines = (ann.text || '').split('\n');
  const maxChars = Math.max(1, ...lines.map(l => l.length));
  return {
    w: Math.max(maxChars * fontSize * 0.55 + 16, 80),
    h: lines.length * fontSize * 1.4 + 10,
  };
}

export function rotateAnnotation(ann, w, h, delta) {
  switch (ann.type) {
    case 'highlight':
    case 'underline':
    case 'strikethrough':
      return { ...ann, rects: (ann.rects || []).map(r => rotateRect(r, w, h, delta)) };
    case 'pen':
      return { ...ann, points: (ann.points || []).map(p => ({ ...p, ...rotatePoint(p.x, p.y, w, h, delta) })) };
    case 'textbox': {
      const size = textBoxSize(ann);
      return moveUprightBox(ann, size.w, size.h, w, h, delta);
    }
    case 'signature':
      return moveUprightBox(ann, ann.width || 200, ann.height || 80, w, h, delta);
    case 'sticky':
      return { ...ann, ...rotatePoint(ann.x, ann.y, w, h, delta) };
    default:
      return ann;
  }
}

/**
 * Apply page turns to a whole annotation undo history (past, present, future),
 * so Undo / Redo keep working on the turned page.
 *
 * changes    — { pageNum: { from, to } } extra rotation before / after (degrees)
 * pageDims   — { pageNum: { width, height, rotate } } at zoom 1, rotation 0,
 *              where `rotate` is the rotation the PDF file itself already has
 */
export function rotateAnnotationHistory(history, changes, pageDims) {
  const turnSnapshot = snapshot => {
    if (!snapshot) return snapshot;
    let next = snapshot;
    Object.entries(changes).forEach(([page, { from, to }]) => {
      const list = snapshot[page];
      const dims = pageDims[page];
      if (!list || !list.length || !dims) return;
      const delta = ((to - from) % 360 + 360) % 360;
      if (!delta) return;
      const shownTurn = ((dims.rotate || 0) + from) % 360;
      const sideways  = shownTurn % 180 !== 0;
      const w = sideways ? dims.height : dims.width;
      const h = sideways ? dims.width  : dims.height;
      if (next === snapshot) next = { ...snapshot };
      next[page] = list.map(ann => rotateAnnotation(ann, w, h, delta));
    });
    return next;
  };
  return {
    past:    history.past.map(turnSnapshot),
    present: turnSnapshot(history.present),
    future:  history.future.map(turnSnapshot),
  };
}
