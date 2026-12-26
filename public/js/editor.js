import { api, toast, relativeTime, initials, requireSession, ApiError, showFormError, setFieldErrors } from './api.js';

const params = new URLSearchParams(window.location.search);
const documentId = params.get('id');

const els = {
  title: document.getElementById('doc-title'),
  editor: document.getElementById('editor'),
  paper: document.getElementById('paper'),
  status: document.getElementById('save-status'),
  statusText: document.getElementById('save-text'),
  rolePill: document.getElementById('role-pill'),
  shareBtn: document.getElementById('share-btn'),
  toolbar: document.getElementById('toolbar'),
  blockSelect: document.getElementById('block-select'),
  workspace: document.getElementById('workspace'),
  panel: document.getElementById('panel'),
  panelTitle: document.getElementById('panel-title'),
  panelBody: document.getElementById('panel-body'),
  panelClose: document.getElementById('panel-close'),
  commentsBtn: document.getElementById('comments-btn'),
  versionsBtn: document.getElementById('versions-btn'),
  exportBtn: document.getElementById('export-btn'),
  exportMenu: document.getElementById('export-menu'),
  shareModal: document.getElementById('share-modal'),
  shareList: document.getElementById('share-list'),
  shareError: document.getElementById('share-error'),
  inviteForm: document.getElementById('invite-form'),
  inviteEmail: document.getElementById('invite-email'),
  inviteRole: document.getElementById('invite-role'),
  inviteSubmit: document.getElementById('invite-submit'),
};

const state = {
  document: null,
  role: null,
  canEdit: false,
  dirty: false,
  saving: false,
  pendingSave: false,
  saveTimer: null,
  lastSavedAt: null,
  panelMode: null,
  me: null,
};

/* ------------------------------------------------------------------ helpers */

function setStatus(mode, text) {
  els.status.dataset.state = mode;
  els.statusText.textContent = text;
}

function setTitle(title) {
  document.title = `${title} - Ajaia Docs`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/* ------------------------------------------------------------- paste cleanup */

const PASTE_ALLOWED = new Set(['P', 'DIV', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'A', 'HR', 'SPAN']);

function sanitizePastedHtml(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const walk = (node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) continue;
      if (child.nodeType !== Node.ELEMENT_NODE) { child.remove(); continue; }
      if (!PASTE_ALLOWED.has(child.tagName)) {
        const text = document.createTextNode(child.textContent || '');
        child.replaceWith(text);
        continue;
      }
      for (const attribute of Array.from(child.attributes)) {
        if (child.tagName === 'A' && attribute.name === 'href' && /^(https?:|mailto:)/i.test(attribute.value)) continue;
        child.removeAttribute(attribute.name);
      }
      if (child.tagName === 'A' && !child.getAttribute('href')) child.replaceWith(...Array.from(child.childNodes));
      walk(child);
    }
  };
  walk(template.content);
  return template.innerHTML;
}

/* -------------------------------------------------------------------- saving */

function markDirty() {
  if (!state.canEdit) return;
  state.dirty = true;
  setStatus('dirty', 'Unsaved changes');
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => save(), 900);
}

async function save({ silent = false } = {}) {
  if (!state.canEdit || !state.document) return;
  if (state.saving) { state.pendingSave = true; return; }
  if (!state.dirty && !silent) return;

  clearTimeout(state.saveTimer);
  state.saving = true;
  state.dirty = false;
  setStatus('saving', 'Saving…');

  const payload = {
    title: els.title.value.trim() || 'Untitled document',
    content_html: els.editor.innerHTML,
  };

  try {
    const { document: updated } = await api(`/documents/${state.document.id}`, { method: 'PATCH', body: payload });
    state.document.title = updated.title;
    state.document.content_html = updated.content_html;
    state.lastSavedAt = updated.updated_at;
    setStatus('saved', `Saved ${relativeTime(updated.updated_at)}`);
  } catch (error) {
    state.dirty = true;
    setStatus('error', 'Not saved');
    if (!silent) toast(error.message || 'Could not save. Your text is still here - try again.', 'error');
  } finally {
    state.saving = false;
    if (state.pendingSave) {
      state.pendingSave = false;
      if (state.dirty) save({ silent: true });
    }
  }
}

window.addEventListener('beforeunload', (event) => {
  if (!state.dirty && !state.saving) return;
  save({ silent: true });
  event.preventDefault();
  event.returnValue = '';
});

/* ------------------------------------------------------------------ toolbar */

function exec(command, value = null) {
  if (!state.canEdit) return;
  els.editor.focus();
  document.execCommand(command, false, value);
  refreshToolbarState();
  markDirty();
}

function refreshToolbarState() {
  const selection = window.getSelection();
  const inside = selection && selection.anchorNode && els.editor.contains(selection.anchorNode);
  for (const button of els.toolbar.querySelectorAll('[data-cmd]')) {
    const command = button.dataset.cmd;
    let active = false;
    try { active = document.queryCommandState(command); } catch { active = false; }
    button.classList.toggle('is-active', Boolean(active) && Boolean(inside));
  }
  let block = 'p';
  try {
    const value = (document.queryCommandValue('formatBlock') || '').toLowerCase();
    if (['h1', 'h2', 'h3', 'blockquote', 'pre'].includes(value)) block = value;
  } catch { /* keep paragraph */ }
  els.blockSelect.value = block;
}

els.toolbar.addEventListener('mousedown', (event) => {
  // Keep the text selection when a toolbar button is pressed.
  if (event.target.closest('button')) event.preventDefault();
});

els.toolbar.addEventListener('click', (event) => {
  const button = event.target.closest('[data-cmd]');
  if (!button) return;
  exec(button.dataset.cmd);
});

els.blockSelect.addEventListener('change', () => {
  const value = els.blockSelect.value;
  exec('formatBlock', `<${value}>`);
});

document.getElementById('link-btn').addEventListener('click', () => {
  if (!state.canEdit) return;
  const selection = window.getSelection();
  const selected = selection ? selection.toString().trim() : '';
  const url = window.prompt('Link address (https://…)', 'https://');
  if (!url) return;
  if (!/^https?:\/\//i.test(url) && !/^mailto:/i.test(url)) {
    toast('Links must start with http://, https:// or mailto:', 'error');
    return;
  }
  if (selected) {
    exec('createLink', url);
  } else {
    exec('insertHTML', `<a href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(url)}</a>`);
  }
});

document.getElementById('clear-btn').addEventListener('click', () => {
  if (!state.canEdit) return;
  els.editor.focus();
  document.execCommand('removeFormat');
  document.execCommand('formatBlock', '<p>');
  markDirty();
});

els.editor.addEventListener('input', markDirty);
els.editor.addEventListener('keyup', refreshToolbarState);
els.editor.addEventListener('mouseup', refreshToolbarState);
document.addEventListener('selectionchange', () => {
  const selection = window.getSelection();
  if (selection && selection.anchorNode && els.editor.contains(selection.anchorNode)) refreshToolbarState();
});

els.editor.addEventListener('paste', (event) => {
  if (!state.canEdit) { event.preventDefault(); return; }
  const html = event.clipboardData?.getData('text/html');
  const text = event.clipboardData?.getData('text/plain');
  event.preventDefault();
  if (html) {
    exec('insertHTML', sanitizePastedHtml(html));
  } else if (text) {
    exec('insertText', text);
  }
});

els.editor.addEventListener('drop', (event) => {
  if (!state.canEdit) event.preventDefault();
});

els.title.addEventListener('input', () => {
  setTitle(els.title.value.trim() || 'Untitled document');
  markDirty();
});
els.title.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); els.editor.focus(); }
});

document.addEventListener('keydown', (event) => {
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.key.toLowerCase() === 's') {
    event.preventDefault();
    save();
  }
});

/* -------------------------------------------------------------------- share */

async function loadShares() {
  const { shares } = await api(`/documents/${state.document.id}`);
  renderShares(shares);
}

function renderShares(shares) {
  els.shareList.replaceChildren();
  if (!shares.length) {
    const p = document.createElement('p');
    p.style.cssText = 'color:#64748b;font-size:13.5px;margin:0 0 6px';
    p.textContent = 'Only you can open this document right now.';
    els.shareList.appendChild(p);
    return;
  }
  for (const share of shares) {
    const row = document.createElement('div');
    row.className = 'share-row';
    row.innerHTML = `
      <span class="avatar">${escapeHtml(initials(share.name))}</span>
      <div class="who">
        <div class="name">${escapeHtml(share.name)}</div>
        <div class="email">${escapeHtml(share.email)}</div>
      </div>
      <select class="select" data-user="${escapeHtml(share.user_id)}" aria-label="Permission for ${escapeHtml(share.name)}">
        <option value="editor"${share.role === 'editor' ? ' selected' : ''}>Can edit</option>
        <option value="viewer"${share.role === 'viewer' ? ' selected' : ''}>Can view</option>
      </select>
      <button class="btn btn-sm btn-danger" data-remove="${escapeHtml(share.user_id)}">Remove</button>`;
    els.shareList.appendChild(row);
  }
}

els.shareBtn.addEventListener('click', async () => {
  els.shareModal.hidden = false;
  showFormError(els.shareError, '');
  try { await loadShares(); } catch (error) { toast(error.message, 'error'); }
});

document.getElementById('share-close').addEventListener('click', () => { els.shareModal.hidden = true; });
els.shareModal.addEventListener('click', (event) => {
  if (event.target === els.shareModal) els.shareModal.hidden = true;
});

els.shareList.addEventListener('change', async (event) => {
  const select = event.target.closest('select[data-user]');
  if (!select) return;
  try {
    const { shares } = await api(`/documents/${state.document.id}/shares/${select.dataset.user}`, {
      method: 'PATCH',
      body: { role: select.value },
    });
    renderShares(shares);
    toast('Permission updated.', 'success');
  } catch (error) {
    toast(error.message, 'error');
  }
});

els.shareList.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-remove]');
  if (!button) return;
  button.disabled = true;
  try {
    await api(`/documents/${state.document.id}/shares/${button.dataset.remove}`, { method: 'DELETE' });
    await loadShares();
    toast('Access removed.', 'success');
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
  }
});

els.inviteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  showFormError(els.shareError, '');
  els.inviteSubmit.disabled = true;
  try {
    const { shares } = await api(`/documents/${state.document.id}/shares`, {
      method: 'POST',
      body: { email: els.inviteEmail.value, role: els.inviteRole.value },
    });
    renderShares(shares);
    els.inviteEmail.value = '';
    toast('Shared.', 'success');
  } catch (error) {
    showFormError(els.shareError, error.message);
  } finally {
    els.inviteSubmit.disabled = false;
  }
});

/* ----------------------------------------------------------------- comments */

async function openPanel(mode) {
  if (state.panelMode === mode) { closePanel(); return; }
  state.panelMode = mode;
  els.panel.hidden = false;
  els.workspace.classList.add('with-panel');
  els.commentsBtn.classList.toggle('is-active', mode === 'comments');
  els.versionsBtn.classList.toggle('is-active', mode === 'versions');
  els.panelTitle.textContent = mode === 'comments' ? 'Comments' : 'Version history';
  els.panelBody.replaceChildren();
  if (mode === 'comments') await renderComments();
  else await renderVersions();
}

function closePanel() {
  state.panelMode = null;
  els.panel.hidden = true;
  els.workspace.classList.remove('with-panel');
  els.commentsBtn.classList.remove('is-active');
  els.versionsBtn.classList.remove('is-active');
}

els.commentsBtn.addEventListener('click', () => openPanel('comments'));
els.versionsBtn.addEventListener('click', () => openPanel('versions'));
els.panelClose.addEventListener('click', closePanel);

async function renderComments() {
  try {
    const { comments } = await api(`/documents/${state.document.id}/comments`);
    els.panelBody.replaceChildren();

    const composer = document.createElement('form');
    composer.style.cssText = 'display:grid;gap:8px';
    composer.innerHTML = `
      <textarea class="textarea" id="comment-body" placeholder="Leave a comment for the people on this document…" maxlength="2000"></textarea>
      <button class="btn btn-primary btn-sm" type="submit" style="justify-self:start">Comment</button>`;
    composer.addEventListener('submit', async (event) => {
      event.preventDefault();
      const body = composer.querySelector('#comment-body').value.trim();
      if (!body) return;
      try {
        await api(`/documents/${state.document.id}/comments`, { method: 'POST', body: { body } });
        await renderComments();
        toast('Comment added.', 'success');
      } catch (error) {
        toast(error.message, 'error');
      }
    });
    els.panelBody.appendChild(composer);

    if (!comments.length) {
      const p = document.createElement('p');
      p.style.cssText = 'color:#94a3b8;font-size:13.5px;margin:6px 0 0';
      p.textContent = 'No comments yet.';
      els.panelBody.appendChild(p);
      return;
    }

    for (const comment of comments) {
      const item = document.createElement('div');
      item.className = `comment${comment.resolved ? ' is-resolved' : ''}`;
      const canModify = state.me && (comment.author_id === state.me.id || state.role === 'owner');
      item.innerHTML = `
        <div class="who">
          <span class="avatar">${escapeHtml(initials(comment.author_name))}</span>
          <span class="name">${escapeHtml(comment.author_name)}</span>
          <span class="when">${escapeHtml(relativeTime(comment.created_at))}</span>
        </div>
        <div class="body">${escapeHtml(comment.body)}</div>
        <div class="actions"></div>`;
      const actions = item.querySelector('.actions');
      if (canModify) {
        const resolve = document.createElement('button');
        resolve.textContent = comment.resolved ? 'Reopen' : 'Resolve';
        resolve.addEventListener('click', async () => {
          try {
            await api(`/comments/${comment.id}`, { method: 'PATCH', body: { resolved: !comment.resolved } });
            await renderComments();
          } catch (error) { toast(error.message, 'error'); }
        });
        const remove = document.createElement('button');
        remove.textContent = 'Delete';
        remove.addEventListener('click', async () => {
          try {
            await api(`/comments/${comment.id}`, { method: 'DELETE' });
            await renderComments();
          } catch (error) { toast(error.message, 'error'); }
        });
        actions.append(resolve, remove);
      }
      els.panelBody.appendChild(item);
    }
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function renderVersions() {
  try {
    const { versions } = await api(`/documents/${state.document.id}/versions`);
    els.panelBody.replaceChildren();
    if (!versions.length) {
      const p = document.createElement('p');
      p.style.cssText = 'color:#94a3b8;font-size:13.5px;margin:6px 0 0';
      p.textContent = 'No versions yet. A snapshot is kept when you save (at most one per minute).';
      els.panelBody.appendChild(p);
      return;
    }
    for (const version of versions) {
      const item = document.createElement('button');
      item.className = 'version';
      item.type = 'button';
      item.innerHTML = `
        <span class="when">${escapeHtml(relativeTime(version.created_at))}${version.saved_by ? ` · ${escapeHtml(version.saved_by)}` : ''}</span>
        <span class="preview">${escapeHtml(version.title)} — ${escapeHtml(version.preview || 'empty')}</span>`;
      item.addEventListener('click', async () => {
        if (!state.canEdit) { toast('This document is read-only for you.', 'error'); return; }
        if (!window.confirm(`Restore the version from ${relativeTime(version.created_at)}? The current text is saved as a version first.`)) return;
        try {
          const { document: restored } = await api(`/documents/${state.document.id}/versions/${version.id}/restore`, { method: 'POST' });
          els.editor.innerHTML = restored.content_html;
          els.title.value = restored.title;
          setTitle(restored.title);
          state.document = { ...state.document, ...restored };
          state.dirty = false;
          setStatus('saved', 'Restored');
          toast('Version restored.', 'success');
        } catch (error) {
          toast(error.message, 'error');
        }
      });
      els.panelBody.appendChild(item);
    }
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------- export */

els.exportBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  els.exportMenu.hidden = !els.exportMenu.hidden;
});
document.addEventListener('click', () => { els.exportMenu.hidden = true; });

els.exportMenu.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-export]');
  if (!button) return;
  els.exportMenu.hidden = true;
  const format = button.dataset.export;
  if (format === 'print') { window.print(); return; }
  if (state.dirty) await save({ silent: true });
  const response = await fetch(`/documents/${state.document.id}/export?format=${format}`, { credentials: 'same-origin' });
  if (!response.ok) { toast('Export failed. Try again.', 'error'); return; }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (state.document.title || 'document').replace(/[^\w\-. ]+/g, '').trim().replace(/\s+/g, '-') || 'document';
  link.href = url;
  link.download = `${safeName}.${format === 'md' ? 'md' : 'html'}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

/* --------------------------------------------------------------------- load */

function applyReadOnly() {
  const editable = state.canEdit;
  els.editor.setAttribute('contenteditable', editable ? 'true' : 'false');
  els.paper.classList.toggle('readonly', !editable);
  els.title.readOnly = !editable;
  els.toolbar.hidden = !editable;
  els.rolePill.hidden = state.role === 'owner';
  els.rolePill.className = `pill ${state.role === 'editor' ? 'pill-editor' : 'pill-viewer'}`;
  els.rolePill.textContent = state.role === 'editor' ? 'You can edit' : 'Read only';
  els.shareBtn.hidden = state.role !== 'owner';
}

async function load() {
  if (!documentId) { window.location.replace('/app.html'); return; }
  try {
    const { document: doc, permissions } = await api(`/documents/${documentId}`);
    state.document = doc;
    state.role = doc.role;
    state.canEdit = Boolean(permissions.can_edit);
    els.title.value = doc.title;
    setTitle(doc.title);
    els.editor.innerHTML = doc.content_html || '';
    applyReadOnly();
    setStatus('saved', `Saved ${relativeTime(doc.updated_at)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      els.title.value = 'Document not found';
      setStatus('error', 'Not found');
      els.editor.innerHTML = '<p>This document does not exist, or it was not shared with you.</p>';
      return;
    }
    toast(error.message || 'Could not open this document.', 'error');
    setStatus('error', 'Could not load');
  }
}

(async () => {
  state.me = await requireSession();
  if (!state.me) return;
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* optional */ }
  await load();
  refreshToolbarState();
})();
