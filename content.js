// Adds the button to each video and turns a click into a download request.
const videos = new Map(); // thumbnail id -> { thumb, variants }

// If a newer version is on disk, the extension restarts itself. This page has only
// just opened, so refreshing it once to load the new code loses nothing.
chrome.runtime.sendMessage({ pageOpened: true }).then((reply) => {
  if (reply?.updating) setTimeout(() => location.reload(), 1000);
}).catch(() => {});

const ICONS = {
  idle: 'M12 3v11m0 0 4.5-4.5M12 14 7.5 9.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  busy: 'M12 3a9 9 0 1 0 9 9',
  done: 'm5 12.5 4.5 4.5L19 7.5',
  error: 'M12 6v7m0 4v.5',
};

// The thumbnail id is the one thing both X's data and the page share, so it
// ties a video on screen to its links, even in quotes and multi-video posts.
function thumbId(url) {
  return url?.match(/pbs\.twimg\.com\/(?:\w+_thumb|media)\/([^/.?]+)/)?.[1];
}

function currentId(player) {
  const fromVideo = thumbId(player.querySelector('video')?.poster);
  if (fromVideo) return fromVideo;
  const ids = [...player.querySelectorAll('img')].map((img) => thumbId(img.src));
  return ids.find((id) => videos.has(id)) ?? ids.find(Boolean);
}

document.addEventListener('xvd:videos', (event) => {
  for (const video of JSON.parse(event.detail)) {
    const id = thumbId(video.thumb);
    if (id) videos.set(id, video);
  }
  scheduleScan();
});

function setState(button, state, message) {
  button.dataset.state = state;
  button.title = message;
  button.setAttribute('aria-label', message);
  button.querySelector('path').setAttribute('d', ICONS[state]);
}

// Ask page-hook.js to read the links from the player itself. Events run
// immediately, so the answer is already here when dispatchEvent returns.
function askPage(player, id) {
  let video;
  const onFound = (event) => { video = JSON.parse(event.detail); };
  document.addEventListener('xvd:found', onFound);
  const media = player.querySelector('video') ?? player.querySelector('img');
  media?.dispatchEvent(new CustomEvent('xvd:find', { bubbles: true, detail: id }));
  document.removeEventListener('xvd:found', onFound);
  return video;
}

async function onClick(event) {
  // Stop X from also treating this as a click on the post or the player.
  event.preventDefault();
  event.stopPropagation();

  const button = event.currentTarget;
  if (button.dataset.state === 'busy') return;

  // Read at click time: X can reuse one player element for different videos.
  const player = button.parentElement;
  const id = currentId(player);
  button.dataset.video = id ?? '';
  setState(button, 'busy', 'Downloading…');
  try {
    const reply = await chrome.runtime.sendMessage({
      id: id ?? '',
      video: videos.get(id) ?? askPage(player, id),
    });
    if (reply?.error) setState(button, 'error', reply.error);
  } catch {
    setState(button, 'error', 'Extension was updated. Reload this page.');
  }
}

// The background script reports back when the file has really finished saving.
chrome.runtime.onMessage.addListener(({ id, error }) => {
  for (const button of document.querySelectorAll('.xvd-button[data-state="busy"]')) {
    if (button.dataset.video !== id) continue;
    setState(button, error ? 'error' : 'done', error ?? 'Saved. Click to download again.');
  }
});

function addButton(player) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'xvd-button';
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>';
  setState(button, 'idle', 'Download video');
  button.addEventListener('click', onClick);
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'keydown']) {
    button.addEventListener(type, (event) => event.stopPropagation());
  }
  if (getComputedStyle(player).position === 'static') player.style.position = 'relative';
  player.append(button);
}

// X runs two page designs. The older one labels its player "videoPlayer"; the
// newer one has no such labels but wraps each player in a role="group" box.
function findPlayer(media) {
  const player = media.closest('[data-testid="videoPlayer"], [role="group"]');
  if (media.tagName === 'VIDEO') return player ?? media.offsetParent;
  // Autoplay off: only a still image exists. Skip it unless it is a video's.
  return /_thumb\//.test(media.src) || videos.has(thumbId(media.src)) ? player : null;
}

function scan() {
  for (const media of document.querySelectorAll('video, img[src*="pbs.twimg.com/"]')) {
    const player = findPlayer(media);
    if (!player) continue;
    const button = player.querySelector('.xvd-button');
    if (!button) {
      addButton(player);
    } else if (button.dataset.video && button.dataset.video !== currentId(player)) {
      delete button.dataset.video;
      setState(button, 'idle', 'Download video');
    }
  }
}

// X adds posts constantly while scrolling. Batch to at most one scan per frame.
let queued = false;
function scheduleScan() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    scan();
  });
}
new MutationObserver(scheduleScan).observe(document, { childList: true, subtree: true });
