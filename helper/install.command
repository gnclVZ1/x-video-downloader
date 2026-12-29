#!/usr/bin/python3 -I
"""Double-click to install the Mac helper. Run it again if you move this folder."""
import argparse
import hashlib
import importlib.util
import json
import os
import shutil

NAME = 'com.xvideodownloader.helper'
HERE = os.path.dirname(os.path.realpath(__file__))
SUPPORT = os.path.expanduser('~/Library/Application Support')
HELPER_DIR = f'{SUPPORT}/X Video Downloader'
HOSTS_DIR = f'{SUPPORT}/Google/Chrome/NativeMessagingHosts'  # on a Mac, Brave reads Chrome's folder

parser = argparse.ArgumentParser(description='Install the X Video Downloader helper.')
parser.add_argument('--folder', help='where to save videos (asks if left out)')
args = parser.parse_args()

# Brave derives the id of an unpacked extension from its folder path. Naming that
# id below means no other extension is allowed to use the helper.
digest = hashlib.sha256(os.path.dirname(HERE).encode()).hexdigest()[:32]
extension_id = ''.join(chr(ord('a') + int(c, 16)) for c in digest)

os.makedirs(HELPER_DIR, exist_ok=True)
host_path = os.path.join(HELPER_DIR, 'host.py')
shutil.copyfile(os.path.join(HERE, 'host.py'), host_path)
os.chmod(host_path, 0o755)

spec = importlib.util.spec_from_file_location('host', host_path)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
folder = args.folder and os.path.realpath(os.path.expanduser(args.folder))
folder = folder or host.load_folder() or host.choose_folder()
if not folder or not os.path.isdir(folder):
    raise SystemExit('\nNo folder chosen, so nothing was set up. Open this file again to retry.')
host.save_folder(folder)

os.makedirs(HOSTS_DIR, exist_ok=True)
with open(f'{HOSTS_DIR}/{NAME}.json', 'w', encoding='utf-8') as f:
    json.dump({
        'name': NAME,
        'description': 'Saves X videos to the folder you choose',
        'path': host_path,
        'type': 'stdio',
        'allowed_origins': [f'chrome-extension://{extension_id}/'],
    }, f, indent=2)

print(f'\nDone. X videos will be saved to:\n  {folder}\n\nReload X in Brave. You can close this window.')
