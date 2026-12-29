// Picks the best file and hands it to Brave's own download manager.

function bestMp4(video) {
  return video?.variants
    .filter((v) => v.content_type === 'video/mp4' && v.url.startsWith('https://video.twimg.com/'))
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0]?.url;
}

// A random name such as "X Videos/7f3a9c02be14.mp4", in the folder set in the popup.
async function filePath() {
  const { folder } = await chrome.storage.local.get({ folder: 'X Videos' });
  const name = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
  return `${folder ? `${folder}/` : ''}${name}.mp4`;
}

async function download({ id, video }, tabId) {
  if (!video) return { error: 'Could not find this video\'s link. Reload the page and try again.' };
  const url = bestMp4(video);
  if (!url) return { error: 'X offers no MP4 for this one (probably a live stream).' };

  const downloadId = await chrome.downloads.download({
    url,
    filename: await filePath(),
    saveAs: false,
  });
  // Session storage, because Brave may put this script to sleep mid-download.
  await chrome.storage.session.set({ [downloadId]: { id, tabId } });
  const [item] = await chrome.downloads.search({ id: downloadId });
  if (item && item.state !== 'in_progress') await report(downloadId, item.state, item.error);
  return {};
}

async function report(downloadId, state, reason) {
  const key = String(downloadId);
  const job = (await chrome.storage.session.get(key))[key];
  if (!job) return; // some other download, not ours
  await chrome.storage.session.remove(key);
  const error = state === 'complete' ? undefined : `Download failed (${reason ?? 'interrupted'})`;
  chrome.tabs.sendMessage(job.tabId, { id: job.id, error }).catch(() => {});
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  download(message, sender.tab.id).then(sendResponse, (e) => sendResponse({ error: e.message }));
  return true; // keeps the reply channel open while we work
});

chrome.downloads.onChanged.addListener(({ id, state, error }) => {
  if (state && state.current !== 'in_progress') report(id, state.current, error?.current);
});
