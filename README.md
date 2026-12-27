# Family Tree

An interactive family archive for GitHub Pages. Opening the complete invitation loads the tree automatically, with no account or password prompt. The bare site opens a locked welcome screen. Use the **full private link** supplied by the owner, or paste the invitation into the welcome screen. A recent browser with JavaScript and HTTPS is required.

Explore the tree, open a profile or search for a name. The timeline, artifacts, places and summary share a family filter. Click a document to open the larger image. The downloads menu includes the illustrated book, chart, family data and research files for the whole family. Edits to personal notes stay in the browser. Export your notes before changing devices or clearing browser data.

## Hosting

Use **Settings → Pages → Deploy from a branch → main → / (root)** if Pages is available on the account. This is a static site. The site loads the encrypted library from Pages and additional encrypted media from a pinned revision of the archive-media branch in this repository. Only the browser holding the invitation can decrypt these files. The invitation is never sent in media requests. The repository and the welcome page can be public. Keep the invitation, private key and original unencrypted files outside Git. Only add encrypted family records to this repository.

Public files include the reader, these instructions, the recovery program and encrypted data. The library, images and embedded downloads are protected with AES-256-GCM. The browser decrypts the library first and requests individual encrypted packets when you open exhibits or downloads. The key is in the URL fragment, which browsers omit from HTTP requests. The reader uses no trackers.

**Anyone who has the complete invitation can read and save everything.** Never paste the invitation into an issue, commit, chat with link previews or public page. Keep a separate secure copy of the key. Treat browser history and synced tabs as sensitive. Use a trusted browser, trust the site owner and limit who can modify the site. Removing a link does not withdraw copies that someone has already kept.

## Offline recovery

With Python 3.10+ and the Python `cryptography` package installed, use a complete clone with both the main and archive-media history. If you have a single-branch clone, first run `git fetch origin archive-media`. You can also pass `--media-dir /path/to/media-checkout` with a separate copy of that branch. Preserve its history alongside main when backing up the site.

```sh
python3 rebuild.py --check
python3 rebuild.py --output ../private-family-archive.html
```

Paste the private link when prompted. The first command checks every packet and verifies the reconstructed HTML against the original SHA-256 digest. The second writes the complete, **unencrypted** HTML file outside this checkout. Store that file securely. Use `--key-file` only with a local private invitation file outside the checkout. Never commit recovered files or keys.
