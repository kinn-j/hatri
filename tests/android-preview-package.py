"""Exercise the Android package verifier with synthetic ZIPs, not fake builds."""
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location('verify_android_preview', Path(__file__).resolve().parents[1] / 'scripts/verify-android-preview.py')
verifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verifier)


class PreviewPackageTest(unittest.TestCase):
    def test_exact_assets_and_rejected_modifications(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            staged = root / 'staged'
            staged.mkdir()
            html = '<meta name="hatri-native-app" content="1">' + ''.join(f'<meta name="{name}">' for name in ('hatri-kitchen-backend', 'hatri-discussions-backend', 'hatri-activity-backend', 'hatri-media-backend'))
            html += ''.join(f'<button data-view="{tab}"></button>' for tab in ('recipes','reels','order','table'))
            for name in ('index.html', 'auth.js', 'privacy.html', 'preferences.js', 'sw.js'):
                (staged / name).write_text(html if name == 'index.html' else '/community/explore /community/comments /launch/status' if name == 'auth.js' else name)
            for prefix, manifest, unsigned in [('assets/public/', 'AndroidManifest.xml', False), ('base/assets/public/', 'base/manifest/AndroidManifest.xml', True)]:
                package = root / 'test.zip'
                def build(*, changed=False, signed=False, missing=False):
                    with ZipFile(package, 'w') as archive:
                        archive.writestr(manifest, 'test manifest')
                        for file in staged.iterdir():
                            if missing and file.name == 'privacy.html':
                                continue
                            archive.writestr(prefix + file.name, 'changed' if changed and file.name == 'auth.js' else file.read_text())
                        if signed:
                            archive.writestr('META-INF/PREVIEW.RSA', 'signature')
                def verify():
                    verifier.verify_package(package, staged, prefix=prefix, manifest=manifest, unsigned=unsigned)
                build()
                verify()
                build(changed=True)
                with self.assertRaisesRegex(ValueError, 'packaged asset differs'):
                    verify()
                build(missing=True)
                with self.assertRaises(KeyError):
                    verify()
                (staged / 'index.html').write_text(html.replace('data-view="reels"', 'data-view="missing"'))
                build()
                with self.assertRaisesRegex(ValueError, 'missing shared navigation'):
                    verify()
                (staged / 'index.html').write_text(html)
                if unsigned:
                    build(signed=True)
                    with self.assertRaisesRegex(ValueError, 'must remain unsigned'):
                        verify()


if __name__ == '__main__':
    unittest.main()
