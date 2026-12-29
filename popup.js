// Brave only lets extensions save inside its download folder, so this setting
// is a folder name (or a path like "Memes/X") within it. It saves as you type.
const input = document.getElementById('folder');
const status = document.getElementById('status');

function parse(text) {
  const path = text.trim();
  if (/^[/~]/.test(path)) {
    return { error: 'Type only the folder name inside Brave\'s download folder. To change that folder itself, use the button below.' };
  }
  const parts = path.split('/').map((part) => part.trim()).filter(Boolean);
  if (parts.some((part) => /^\.|\.$|[<>:"|?*\\~]/.test(part))) {
    return { error: 'Folder names can\'t start or end with a dot, or use < > : " | ? * \\ ~' };
  }
  return { folder: parts.join('/') };
}

function show({ folder, error }) {
  status.className = error ? 'error' : '';
  status.textContent = error ?? `Saves to: ${['Brave\'s download folder', ...folder.split('/').filter(Boolean)].join(' › ')}`;
}

input.addEventListener('input', () => {
  const result = parse(input.value);
  show(result);
  if (!result.error) chrome.storage.local.set({ folder: result.folder });
});

// Extensions can't read Brave's download folder setting, but a finished download
// has its full path. Showing it makes a wrong folder obvious.
chrome.downloads.search({ state: 'complete', orderBy: ['-startTime'] }).then((items) => {
  const latest = items.find((item) => item.byExtensionId === chrome.runtime.id);
  if (!latest) return;
  const folder = latest.filename.replace(/\/[^/]+$/, '').replace(/^\/Users\/[^/]+/, '~');
  const last = document.getElementById('last');
  last.textContent = `Last video went to: ${folder}`;
  last.hidden = false;
});

document.getElementById('settings').addEventListener('click', () => {
  chrome.tabs.create({ url: 'brave://settings/downloads' });
});

chrome.storage.local.get({ folder: 'Vídeos' }).then(({ folder }) => {
  input.value = folder;
  show({ folder });
});
