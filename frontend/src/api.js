// frontend/src/api.js
// KindPDF — one safe way to call the backend (review F-11).
//
// apiFetch() never throws. It always resolves to:
//   { ok, status, data, error }
//   - data:  parsed JSON, or a Blob when options.expect === 'blob'
//   - error: a plain-English message ready to show the user (null when ok)
//
// It also copes with responses that are NOT JSON (for example the web
// server's "413 file too big" page or an HTML error page), which used to make
// the app wrongly say "Could not connect to KindPDF".

const STATUS_MESSAGES = {
  401: 'Please sign in again.',
  403: 'You do not have permission to do that.',
  404: 'That item could not be found. Please open the file again.',
  413: 'That file is too big. The largest file KindPDF can open is 50 MB.',
  500: 'Something went wrong on our side. Please try again.',
  502: 'KindPDF is not responding right now. Please try again in a moment.',
  503: 'KindPDF is not responding right now. Please try again in a moment.',
  504: 'KindPDF took too long to respond. Please try again.',
};

export const NETWORK_ERROR_MESSAGE =
  "KindPDF can't reach its server right now. Please check that KindPDF is running and your internet is connected, then try again.";

/**
 * @param {string} url
 * @param {object} options  fetch options, plus:
 *   expect: 'json' (default) | 'blob'
 *   json:   object to send as a JSON body (sets the Content-Type header)
 */
export async function apiFetch(url, options = {}) {
  const { expect = 'json', json, headers = {}, ...rest } = options;
  const init = { credentials: 'same-origin', ...rest, headers: { ...headers } };
  if (json !== undefined) {
    init.method = init.method || 'POST';
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  }

  let response;
  try {
    response = await fetch(url, init);
  } catch (_) {
    return { ok: false, status: 0, data: null, error: NETWORK_ERROR_MESSAGE };
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (response.ok) {
    try {
      if (expect === 'blob') return { ok: true, status: response.status, data: await response.blob(), error: null };
      return { ok: true, status: response.status, data: isJson ? await response.json() : null, error: null };
    } catch (_) {
      return { ok: false, status: response.status, data: null, error: STATUS_MESSAGES[500] };
    }
  }

  // Error: prefer the server's own plain-English message when it sent JSON.
  let data = null;
  if (isJson) {
    try { data = await response.json(); } catch (_) { /* not valid JSON */ }
  }
  const error = (data && data.error) || STATUS_MESSAGES[response.status] ||
    'Something went wrong. Please try again.';
  return { ok: false, status: response.status, data, error };
}

/** Header that unlocks a password-protected PDF on the backend (review B-01). */
export function pdfPasswordHeaders(password) {
  return password ? { 'X-PDF-Password': encodeURIComponent(password) } : {};
}
