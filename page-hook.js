// Runs inside X's own page (not the extension sandbox), because only there can
// we see X's data. It reads that data; it never changes it. Links come from two
// places: X's responses as they arrive, and the player itself when you click.
(() => {
  const SKIP = new Set(['_owner', '_store', '_reactInternals']); // React's links back to the whole app

  // Collect every object that carries video_info, nearest first.
  function findVideos(root, limit = Infinity) {
    const found = [];
    const queue = new Set([root]); // a Set also visits items added mid-loop, and never twice
    for (const node of queue) {
      if (limit-- <= 0) break;
      try {
        if (Array.isArray(node.video_info?.variants)) {
          found.push({ thumb: node.media_url_https, variants: node.video_info.variants });
          continue;
        }
        for (const [key, child] of Object.entries(node)) {
          if (!child || typeof child !== 'object' || SKIP.has(key)) continue;
          if (child instanceof Node || child === window) continue;
          queue.add(child);
        }
      } catch {
        // Unreadable object. Skip it.
      }
    }
    return found;
  }

  // --- 1. At click time: read the links from the player on screen ---

  function fiberOf(element) {
    for (let el = element; el; el = el.parentElement) {
      const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
      if (key) return el[key];
    }
  }

  // Walk outwards from the video and stop at the first level that has links.
  function findForMedia(media, id) {
    let fiber = fiberOf(media);
    for (let level = 0; fiber && level < 40; level++, fiber = fiber.return) {
      const props = fiber.memoizedProps;
      if (!props || typeof props !== 'object') continue;
      const found = findVideos(props, 5000);
      if (!found.length) continue;
      const exact = found.find((v) => id && v.thumb?.includes(id));
      if (exact) return exact;
      // Several different videos and no match: better no file than the wrong one.
      const distinct = new Set(found.map((v) => v.variants[0]?.url));
      return distinct.size === 1 ? found[0] : undefined;
    }
  }

  document.addEventListener('xvd:find', (event) => {
    const video = findForMedia(event.target, event.detail);
    if (video) document.dispatchEvent(new CustomEvent('xvd:found', { detail: JSON.stringify(video) }));
  });

  // --- 2. As X loads posts: note links from its responses ---

  function inspect(body) {
    try {
      // Cheap text check first, so responses without video are never parsed.
      if (typeof body === 'string') {
        if (!body.includes('"video_info"')) return;
        body = JSON.parse(body);
      }
      const videos = findVideos(body);
      if (videos.length) {
        document.dispatchEvent(new CustomEvent('xvd:videos', { detail: JSON.stringify(videos) }));
      }
    } catch {
      // Not plain JSON. The click-time lookup above covers this case.
    }
  }

  // Wait for a quiet moment so scrolling and rendering are never held up.
  const whenIdle = (fn) => requestIdleCallback(fn, { timeout: 500 });
  const isApi = (url) => /\/graphql\/|\/i\/api\//.test(String(url));

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (isApi(url)) {
      this.addEventListener('load', () => {
        const isText = this.responseType === '' || this.responseType === 'text';
        if (isText || this.responseType === 'json') {
          whenIdle(() => inspect(isText ? this.responseText : this.response));
        }
      }, { once: true });
    }
    return open.call(this, method, url, ...rest);
  };

  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const result = originalFetch.apply(this, args);
    if (isApi(args[0]?.url ?? args[0])) {
      result
        .then((res) => res.clone().text())
        .then((text) => whenIdle(() => inspect(text)))
        .catch(() => {});
    }
    return result;
  };
})();
