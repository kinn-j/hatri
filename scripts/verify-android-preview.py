#!/usr/bin/env python3
"""Verify both Android preview packages contain the exact local Hatri bundle."""
import argparse
from pathlib import Path
from zipfile import ZipFile


def verify_package(package, staged, *, prefix, manifest, unsigned):
    with ZipFile(package) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)) or archive.testzip() is not None:
            raise ValueError(f'{package}: invalid or duplicate ZIP entries')
        if manifest not in names:
            raise ValueError(f'{package}: Android manifest missing')
        if unsigned and any(name.upper().startswith('META-INF/') and
                            name.upper().endswith(('.RSA', '.DSA', '.EC', '.SF'))
                            for name in names):
            raise ValueError(f'{package}: preview AAB must remain unsigned')
        files = {file.relative_to(staged).as_posix(): file for file in staged.rglob('*') if file.is_file()}
        required = {'index.html', 'auth.js', 'privacy.html', 'preferences.js', 'sw.js'}
        if not required <= files.keys():
            raise ValueError(f'Missing required staged assets: {required - files.keys()}')
        for name, source in files.items():
            if archive.read(prefix + name) != source.read_bytes():
                raise ValueError(f'{package}: packaged asset differs: {name}')
        html = archive.read(prefix + 'index.html').decode('utf-8')
        for flag in ('hatri-kitchen-backend', 'hatri-discussions-backend', 'hatri-activity-backend', 'hatri-media-backend'):
            if f'name="{flag}"' not in html:
                raise ValueError(f'{package}: missing Cloudflare preview flag: {flag}')
        if 'name="hatri-native-app" content="1"' not in html:
            raise ValueError(f'{package}: native OAuth popup prevention marker missing')
        for tab in ('recipes', 'reels', 'order', 'table'):
            if f'data-view="{tab}"' not in html:
                raise ValueError(f'{package}: missing shared navigation: {tab}')
        bundle = archive.read(prefix + 'auth.js').decode('utf-8')
        if not all(endpoint in bundle for endpoint in ('/community/explore', '/community/comments', '/launch/status')):
            raise ValueError(f'{package}: missing shared community code')
        for flag in ('hatri-account-deletion', 'hatri-app-check'):
            if f'name="{flag}"' in html:
                raise ValueError(f'{package}: unsupported production flag: {flag}')
    print(f'{package}: verified {len(files)} exact bundled assets')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('aab', type=Path)
    parser.add_argument('staged', type=Path)
    args = parser.parse_args()
    verify_package(args.apk, args.staged, prefix='assets/public/', manifest='AndroidManifest.xml', unsigned=False)
    verify_package(args.aab, args.staged, prefix='base/assets/public/', manifest='base/manifest/AndroidManifest.xml', unsigned=True)


if __name__ == '__main__':
    main()
