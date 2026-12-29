# X Video Downloader

A small Brave extension that adds a download button to every video on X (Twitter).
One click saves the best-quality MP4, straight from the feed. No need to open the post.

## Install

1. Download this repository (**Code > Download ZIP**) and unzip it, or clone it.
2. Open `brave://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Brave's download settings open once by themselves. There, turn off **Ask where to save each file before
   downloading**. Otherwise Brave opens a Save window on every click.
5. Reload any X tabs that were already open.

Keep the folder where it is, and keep Developer mode on: Brave runs the extension from
there, and disables it otherwise. To update, replace
the files and reload X. The extension notices the new version and restarts itself.

## Use

- Click the round button in the top-right corner of a video. It spins while
  downloading and turns green once the file is saved. If it turns red, hover
  over it to see why.
- Files get a random name, such as `7f3a9c02be14.mp4`.
- Click the extension's icon in the toolbar to choose the folder. The default is
  `Vídeos`, and paths such as `Memes/X` work too.

Brave only lets extensions save inside its download folder. To save somewhere
else, change **Location** in `brave://settings/downloads`. The popup shows the full
path of the last saved video, so you can check where files are going.

## How it works

X already sends the browser direct MP4 links with each post. The extension reads
those links from the page, picks the highest bitrate, and passes it to Brave's
download manager. It uses no third-party service and collects no data.

| File | Role |
| --- | --- |
| `page-hook.js` | Runs in X's page and finds the video links |
| `content.js`, `button.css` | Add the button and handle clicks |
| `background.js` | Picks the best file and starts the download |
| `popup.html`, `popup.js` | Folder setting |

## Limits

- Live streams can't be downloaded, because X offers no MP4 for them.
- If X changes how its page works, the extension may need an update.

Only download videos you have the right to save.
