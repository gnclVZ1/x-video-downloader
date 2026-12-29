// Picks the best file and saves it: through the Mac helper if it is installed
// (any folder, no Save window), otherwise through Brave's download manager.

const HELPER = 'com.xvideodownloader.helper';

function bestMp4(video) {
  return video?.variants
    .filter((v) => v.content_type === 'video/mp4' && v.url.startsWith('https://video.twimg.com/'))
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0]?.url;
}

// --- Mac helper ---

// Resolves to the helper's reply, or to { missing: true } if it isn't installed.
// An open port also stops Brave from putting this script to sleep mid-download.
function askHelper(message) {
  return new Promise((resolve) => {
    const port = chrome.runtime.connectNative(HELPER);
    port.onMessage.addListener((reply) => {
      resolve(reply);
      port.disconnect();
    });
    port.onDisconnect.addListener(() => {
      const reason = chrome.runtime.lastError?.message ?? 'no reply';
      resolve(/not found|forbidden/i.test(reason) ? { missing: true } : { error: `Helper problem: ${reason}` });
    });
    port.postMessage(message);
  });
}

// --- Brave's download manager ---

// A random name such as "Vídeos/7f3a9c02be14.mp4", in the folder set in the popup.
async function filePath() {
  const { folder } = await chrome.storage.local.get({ folder: 'Vídeos' });
  const name = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
  return `${folder ? `${folder}/` : ''}${name}.mp4`;
}

async function downloadWithBrave(url, id, tabId) {
  const downloadId = await chrome.downloads.download({
    url,
    filename: await filePath(),
    saveAs: false,
  });
  // Session storage, because Brave may put this script to sleep mid-download.
  await chrome.storage.session.set({ [downloadId]: { id, tabId } });
  const [item] = await chrome.downloads.search({ id: downloadId });
  if (item && item.state !== 'in_progress') await report(downloadId, item.state, item.error);
}

async function report(downloadId, state, reason) {
  const key = String(downloadId);
  const job = (await chrome.storage.session.get(key))[key];
  if (!job) return; // some other download, not ours
  await chrome.storage.session.remove(key);
  let error;
  if (reason === 'USER_CANCELED') {
    // Usually Brave's own Save window, which extensions are not able to skip.
    error = 'Cancelled. To save without a window, click the extension icon and open Brave\'s download settings.';
  } else if (state !== 'complete') {
    error = `Download failed (${reason ?? 'interrupted'})`;
  }
  notify(job.tabId, job.id, error);
}

chrome.downloads.onChanged.addListener(({ id, state, error }) => {
  if (state && state.current !== 'in_progress') report(id, state.current, error?.current);
});

// --- Requests from the page and the popup ---

// Tell the page a video finished, so its button shows a tick or an error.
function notify(tabId, id, error) {
  chrome.tabs.sendMessage(tabId, { id, error }).catch(() => {});
}

async function download({ id, video }, tabId) {
  if (!video) return { error: 'Could not find this video\'s link. Reload the page and try again.' };
  const url = bestMp4(video);
  if (!url) return { error: 'X offers no MP4 for this one (probably a live stream).' };

  const reply = await askHelper({ action: 'save', url });
  if (reply.missing) await downloadWithBrave(url, id, tabId);
  else notify(tabId, id, reply.error);
  return {};
}

// Brave keeps running the old code after the files on disk change. Each time an
// X page opens, compare versions and restart the extension if there is a new one.
async function hasNewerVersion() {
  const res = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' });
  const { version } = await res.json();
  return version !== chrome.runtime.getManifest().version;
}

// One-time setup: the "ask where to save" switch lives on this page.
chrome.runtime.onInstalled.addListener(async () => {
  const { setupShown } = await chrome.storage.local.get('setupShown');
  if (setupShown) return;
  await chrome.storage.local.set({ setupShown: true });
  chrome.tabs.create({ url: 'brave://settings/downloads' });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.pageOpened) {
    hasNewerVersion().catch(() => false).then((updating) => {
      sendResponse({ updating });
      if (updating) setTimeout(() => chrome.runtime.reload(), 100);
    });
  } else if (message.helper) {
    askHelper({ action: message.helper }).then(sendResponse);
  } else {
    download(message, sender.tab.id).then(sendResponse, (e) => sendResponse({ error: e.message }));
  }
  return true; // keeps the reply channel open while we work
});
