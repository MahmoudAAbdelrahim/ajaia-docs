import { api, toast, relativeTime, initials, requireSession, signOut, ApiError } from './api.js';

const ownedGrid = document.getElementById('owned-grid');
const sharedGrid = document.getElementById('shared-grid');
const ownedCount = document.getElementById('owned-count');
const sharedCount = document.getElementById('shared-count');
const importInput = document.getElementById('import-input');
const importBtn = document.getElementById('import-btn');
const newDocBtn = document.getElementById('new-doc-btn');
const userChip = document.getElementById('user-chip');
const userMenu = document.getElementById('user-menu');

let user = null;

function docCard(doc, { shared = false } = {}) {
  const card = document.createElement('a');
  card.className = 'doc-card';
  card.href = `/doc.html?id=${encodeURIComponent(doc.id)}`;

  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = doc.title || 'Untitled document';

  const preview = document.createElement('div');
  preview.className = 'preview';
  preview.textContent = doc.preview || 'No content yet';

  const meta = document.createElement('div');
  meta.className = 'meta';
  const updated = document.createElement('span');
  updated.textContent = `Edited ${relativeTime(doc.updated_at)}`;
  meta.appendChild(updated);

  if (shared) {
    const dot = document.createElement('span'); dot.className = 'dot'; meta.appendChild(dot);
    const owner = document.createElement('span');
    owner.textContent = doc.owner?.name ? `${doc.owner.name}` : 'Shared';
    meta.appendChild(owner);
    const role = document.createElement('span');
    role.className = `pill ${doc.role === 'editor' ? 'pill-editor' : 'pill-viewer'}`;
    role.textContent = doc.role === 'editor' ? 'Can edit' : 'Can view';
    meta.appendChild(role);
  } else if (doc.share_count > 0) {
    const dot = document.createElement('span'); dot.className = 'dot'; meta.appendChild(dot);
    const sharedPill = document.createElement('span');
    sharedPill.className = 'pill pill-owner';
    sharedPill.textContent = `${doc.share_count} ${doc.share_count === 1 ? 'person' : 'people'}`;
    meta.appendChild(sharedPill);
  }

  card.append(title, preview, meta);
  return card;
}

function emptyState(title, body) {
  const wrap = document.createElement('div');
  wrap.className = 'empty';
  wrap.style.gridColumn = '1 / -1';
  wrap.innerHTML = `
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>
    </svg>`;
  const strong = document.createElement('strong');
  strong.textContent = title;
  const p = document.createElement('p');
  p.textContent = body;
  wrap.append(strong, p);
  return wrap;
}

async function load() {
  try {
    const data = await api('/documents');
    ownedCount.textContent = String(data.owned.length);
    sharedCount.textContent = String(data.shared.length);

    ownedGrid.replaceChildren();
    if (data.owned.length === 0) {
      ownedGrid.appendChild(emptyState('No documents yet', 'Create your first document, or import a .txt, .md or .docx file to keep editing it here.'));
    } else {
      data.owned.forEach((doc) => ownedGrid.appendChild(docCard(doc)));
    }

    sharedGrid.replaceChildren();
    if (data.shared.length === 0) {
      sharedGrid.appendChild(emptyState('Nothing shared with you yet', 'When someone shares a document with your email, it shows up here.'));
    } else {
      data.shared.forEach((doc) => sharedGrid.appendChild(docCard(doc, { shared: true })));
    }
  } catch (error) {
    toast(error.message || 'Could not load your documents.', 'error');
  }
}

newDocBtn.addEventListener('click', async () => {
  newDocBtn.disabled = true;
  try {
    const { document: doc } = await api('/documents', { method: 'POST', body: {} });
    window.location.href = `/doc.html?id=${doc.id}`;
  } catch (error) {
    toast(error.message, 'error');
    newDocBtn.disabled = false;
  }
});

importBtn.addEventListener('click', () => importInput.click());

importInput.addEventListener('change', async () => {
  const file = importInput.files?.[0];
  if (!file) return;
  const allowed = ['txt', 'md', 'markdown', 'docx'];
  const ext = file.name.split('.').pop().toLowerCase();
  if (!allowed.includes(ext)) {
    toast('Choose a .txt, .md or .docx file.', 'error');
    importInput.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    toast('That file is larger than the 5 MB limit.', 'error');
    importInput.value = '';
    return;
  }
  importBtn.disabled = true;
  importBtn.textContent = 'Importing…';
  try {
    const buffer = await file.arrayBuffer();
    const { document: doc } = await api('/import', {
      method: 'POST',
      raw: buffer,
      headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name) },
    });
    toast(`Imported "${doc.title}".`, 'success');
    window.location.href = `/doc.html?id=${doc.id}`;
  } catch (error) {
    toast(error instanceof ApiError ? error.message : 'The import failed. Try again.', 'error');
    importBtn.disabled = false;
    importBtn.textContent = 'Import';
  } finally {
    importInput.value = '';
  }
});

userChip.addEventListener('click', (event) => {
  event.stopPropagation();
  userMenu.hidden = !userMenu.hidden;
});
document.addEventListener('click', () => { userMenu.hidden = true; });
document.getElementById('logout-btn').addEventListener('click', () => signOut());

(async () => {
  user = await requireSession();
  if (!user) return;
  document.getElementById('user-avatar').textContent = initials(user.name);
  document.getElementById('user-name').textContent = user.name.split(' ')[0];
  document.getElementById('menu-name').textContent = user.name;
  document.getElementById('menu-email').textContent = user.email;
  load();
})();
