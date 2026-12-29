// Brave only lets extensions save inside its download folder, so this setting
// is a folder name (or a path like "Memes/X") within it. It saves as you type.
const input = document.getElementById('folder');
const status = document.getElementById('status');

function parse(text) {
  let path = text.trim();
  // Accept a pasted full path when it points inside Downloads.
  if (/^[/~]/.test(path)) {
    const inside = path.match(/^(?:~|\/Users\/[^/]+)\/Downloads(?:\/(.*))?$/);
    if (!inside) return { error: 'Brave only lets extensions save inside its download folder. To save somewhere else, change the location in brave://settings/downloads.' };
    path = inside[1] ?? '';
  }
  const parts = path.split('/').map((part) => part.trim()).filter(Boolean);
  if (parts.some((part) => /^\.|\.$|[<>:"|?*\\~]/.test(part))) {
    return { error: 'Folder names can\'t start or end with a dot, or use < > : " | ? * \\ ~' };
  }
  return { folder: parts.join('/') };
}

function show({ folder, error }) {
  status.className = error ? 'error' : '';
  status.textContent = error ?? `Saves to: ${['Download folder', ...folder.split('/').filter(Boolean)].join(' › ')}`;
}

input.addEventListener('input', () => {
  const result = parse(input.value);
  show(result);
  if (!result.error) chrome.storage.local.set({ folder: result.folder });
});

chrome.storage.local.get({ folder: 'X Videos' }).then(({ folder }) => {
  input.value = folder;
  show({ folder });
});
