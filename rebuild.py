"""Authenticate all archive files and optionally restore a self-contained, private HTML copy."""
import argparse
import base64
import functools
import getpass
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
import subprocess

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'v1'


def parse_key(path):
    if path:
        source = path.resolve()
        if source.is_relative_to(ROOT):
            raise ValueError("Keep keys outside the checkout.")
        raw = source.read_bytes()
        if len(raw) == 32:
            return raw
        text = raw.decode()
    else:
        text = getpass.getpass("Private link or key (hidden): ")
    match = re.search(r'(?:#key=|^\s*)([A-Za-z0-9_-]{43})(?:\s|$)', text)
    if not match:
        raise ValueError("Missing private key.")
    return base64.urlsafe_b64decode(match[1] + '=')


def encoded(value):
    s = json.dumps(value, ensure_ascii=False, separators=(',', ':'))
    return s.replace('<', r'\u003c').replace('>', r'\u003e').encode()


def verify(key, output=None, media_dir=None):
    extra=set()
    revision=''
    box = AESGCM(key)
    nonces = {}
    verified = set()

    @functools.lru_cache(maxsize=48)
    def packet(name):
        if not re.fullmatch(r'library|[0-9a-f]{30}', name):
            raise ValueError("Invalid packet name.")
        if name not in extra:
            raw = (DATA / (name + '.bin')).read_bytes()
        elif media_dir is not None:
            raw = (media_dir / (name + '.bin')).read_bytes()
        else:
            try:
                raw = subprocess.check_output(['git', '-C', str(ROOT), 'show', revision + ':' + name + '.bin'], stderr=subprocess.DEVNULL)
            except (FileNotFoundError, subprocess.CalledProcessError) as exc:
                raise ValueError('Fetch the archive-media branch, or supply its checkout with --media-dir.') from exc
        iv = raw[:12]
        if nonces.setdefault(iv, name) != name:
            raise ValueError("Duplicate nonce.")
        data = box.decrypt(iv, raw[12:], name.encode())
        if name != 'library' and hashlib.sha256(data).hexdigest()[:30] != name:
            raise ValueError("Invalid packet content.")
        verified.add(name + '.bin')
        return data

    archive = json.loads(gzip.decompress(packet('library')))
    revision = archive.get('mediaRevision', '')
    extra.update(archive.get('additional', []))
    if extra and not re.fullmatch(r'[a-f0-9]{40}',revision):
        raise ValueError('Invalid supplemental revision.')
    digest = hashlib.sha256()
    size = 0

    def emit(data):
        nonlocal size
        digest.update(data)
        size += len(data)
        if output is not None:
            output.write(data)

    def deliver(group, make_record):
        emit(b'{')
        for i, (label, record) in enumerate(group.items()):
            if i:
                emit(b',')
            emit(encoded(label) + b':')
            emit(encoded(make_record(record)))
        emit(b'}')

    def picture(record):
        media = {}
        for variant, (index, start, count, width, height) in record.items():
            raw = packet(archive['blocks'][index])[start:start + count]
            if len(raw) != count or width <= 0 or height <= 0:
                raise ValueError("Incomplete image.")
            media[variant] = base64.b64encode(raw).decode()
        return media

    def document(record):
        pieces = [packet(block) for block in record['chunks']]
        if 'ranges' in record:
            segments = []
            for i, offset, count in record['ranges']:
                if i < 0 or i >= len(pieces) or count <= 0 or offset < 0 or offset + count > len(pieces[i]):
                    raise ValueError("Invalid attachment fragment.")
                segments.append(memoryview(pieces[i])[offset:offset + count])
            raw = b''.join(segments)
        else:
            raw = b''.join(pieces)
        if len(raw) != record['size']:
            raise ValueError("Incomplete attachment.")
        return {'filename': record['filename'], 'val': base64.b64encode(raw).decode()}

    emit(archive['head'].encode())
    deliver(archive['media'], picture)
    emit(archive['middle'].encode())
    deliver(archive['documents'], document)
    emit(archive['tail'].encode())
    if digest.hexdigest() != archive['sha'] or size != archive['size']:
        raise ValueError("The original HTML checksum did not match.")
    if verified != ({f.name for f in DATA.iterdir()} | {n+'.bin' for n in extra}):
        raise ValueError("Unexpected or missing files in the encrypted directory.")
    print(f"Verified {len(verified)} authenticated files, {len(archive['media'])} exhibits, "
          f"{len(archive['documents'])} downloads and {size} HTML bytes.")
    print("SHA-256", digest.hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', action='store_true', help='Verify without saving private material.')
    mode.add_argument('--output', type=Path, help='New offline HTML file outside this repository.')
    parser.add_argument('--key-file', type=Path, help='Local invitation file outside this repository.')
    parser.add_argument('--media-dir', type=Path, help='Optional checkout of the encrypted archive-media branch.')
    args = parser.parse_args()
    key = parse_key(args.key_file)
    if args.check:
        return verify(key, media_dir=args.media_dir)
    dst = args.output.resolve()
    if dst.is_relative_to(ROOT) or dst.exists() or dst.suffix.lower() != '.html':
        raise ValueError("Use a new .html filename outside this checkout.")
    temp = tempfile.NamedTemporaryFile(dir=dst.parent, delete=False)
    try:
        with temp:
            verify(key, temp, args.media_dir)
        os.link(temp.name, dst)
    finally:
        Path(temp.name).unlink(missing_ok=True)
    print("Restored a private, unencrypted HTML copy. Keep it off public servers.")


if __name__ == '__main__':
    try:
        main()
    except InvalidTag:
        raise SystemExit("Authentication failed. Check the key and the archive files.")
    except ValueError as error:
        raise SystemExit(str(error))
