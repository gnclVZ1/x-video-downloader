#!/usr/bin/python3 -I
"""Mac helper: saves a video from X straight into the folder you chose.

Brave starts this for the extension, passes one JSON message on stdin, and reads
one JSON reply from stdout (the "native messaging" protocol). It then exits.
"""
import json
import os
import secrets
import struct
import subprocess
import sys
from urllib.parse import urlparse

CONFIG = os.path.join(os.path.dirname(os.path.realpath(__file__)), 'config.json')

CHOOSE = '''on run argv
  activate
  return POSIX path of (choose folder with prompt "Where should X videos be saved?" default location (POSIX file (item 1 of argv)))
end run'''


def load_folder():
    try:
        with open(CONFIG, encoding='utf-8') as f:
            return json.load(f)['folder']
    except (OSError, ValueError, KeyError):
        return None


def save_folder(folder):
    with open(CONFIG, 'w', encoding='utf-8') as f:
        json.dump({'folder': folder}, f, ensure_ascii=False)


def choose_folder():
    """Show the normal macOS folder window. Returns None if it is cancelled."""
    start = load_folder()
    if not start or not os.path.isdir(start):
        start = os.path.expanduser('~')
    result = subprocess.run(['/usr/bin/osascript', '-e', CHOOSE, start], capture_output=True, text=True)
    path = result.stdout.strip()
    return (path.rstrip('/') or '/') if result.returncode == 0 and path else None


def save_video(url):
    # Only ever fetch X's own video files, whatever the message says.
    parts = urlparse(url)
    if parts.scheme != 'https' or parts.netloc != 'video.twimg.com' or not parts.path.endswith('.mp4'):
        return {'error': 'That is not an X video link.'}
    folder = load_folder()
    if not folder or not os.path.isdir(folder):
        return {'error': f'Folder not found: {folder}. Click the extension icon to choose one.'}

    name = secrets.token_hex(6)
    partial = os.path.join(folder, f'.{name}.part')  # hidden until it is complete
    final = os.path.join(folder, f'{name}.mp4')
    try:
        result = subprocess.run(
            ['/usr/bin/curl', '--fail', '--silent', '--show-error', '--proto', '=https',
             '--connect-timeout', '15', '--speed-limit', '1000', '--speed-time', '30',
             '--output', partial, '--url', url],
            capture_output=True, text=True)
        if result.returncode != 0:
            return {'error': f'Download failed ({result.stderr.strip() or result.returncode})'}
        os.rename(partial, final)
        return {'path': final}
    finally:
        if os.path.exists(partial):
            os.remove(partial)


def handle(message):
    action = message.get('action')
    if action == 'save':
        return save_video(str(message.get('url')))
    if action == 'choose':
        folder = choose_folder()
        if folder:
            save_folder(folder)
        return {'folder': load_folder()}
    if action == 'status':
        return {'folder': load_folder()}
    return {'error': 'Unknown request.'}


def main():
    size = struct.unpack('=I', sys.stdin.buffer.read(4))[0]
    message = json.loads(sys.stdin.buffer.read(size))
    try:
        reply = handle(message)
    except OSError as e:
        reply = {'error': f'Could not save: {e.strerror}'}
    data = json.dumps(reply).encode()
    sys.stdout.buffer.write(struct.pack('=I', len(data)) + data)
    sys.stdout.buffer.flush()


if __name__ == '__main__':
    main()
