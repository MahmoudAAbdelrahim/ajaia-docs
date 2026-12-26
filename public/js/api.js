// Shared browser helpers: API calls, toasts, small formatting utilities.
export class ApiError extends Error {
  constructor(message, fields = null, status = 0) {
    super(message);
    this.fields = fields;
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, headers = {}, raw = null } = {}) {
  const options = { method, credentials: 'same-origin', headers: { ...headers } };
  if (raw !== null) {
    options.body = raw;
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const type = response.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await response.json().catch(() => null) : null;
  if (!response.ok) {
    const message = payload?.error?.message || `Request failed (${response.status}).`;
    throw new ApiError(message, payload?.error?.fields || null, response.status);
  }
  return payload;
}

export function toast(message, kind = 'info') {
  const stack = document.getElementById('toasts');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${kind === 'error' ? 'is-error' : kind === 'success' ? 'is-success' : ''}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3200);
}

export function relativeTime(iso) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function initials(name) {
  return (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase() || '?';
}

export function setFieldErrors(form, fields) {
  form.querySelectorAll('[data-error-for]').forEach((node) => { node.textContent = ''; });
  form.querySelectorAll('.is-invalid').forEach((node) => node.classList.remove('is-invalid'));
  if (!fields) return;
  for (const [key, message] of Object.entries(fields)) {
    const slot = form.querySelector(`[data-error-for="${key}"]`);
    if (slot) slot.textContent = message;
    const input = form.querySelector(`[name="${key}"]`);
    if (input) input.classList.add('is-invalid');
  }
}

export function showFormError(container, message) {
  container.textContent = message || '';
  container.classList.toggle('is-visible', Boolean(message));
}

/** Redirect to the sign-in page when there is no session; resolves with the user otherwise. */
export async function requireSession() {
  try {
    const { user } = await api('/auth/me');
    if (!user) throw new Error('no session');
    return user;
  } catch {
    window.location.replace('/index.html');
    return null;
  }
}

export async function signOut() {
  try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
  window.location.replace('/index.html');
}
