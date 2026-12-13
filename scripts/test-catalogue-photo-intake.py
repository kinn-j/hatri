import importlib.util
import json
import os
import tempfile
import unittest
import zipfile
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from subprocess import CompletedProcess
from unittest.mock import patch

import catalogue_photo_intake as intake

# The legacy fixture entry point sets its own working directory at import.
cwd = Path.cwd()
try:
    spec = importlib.util.spec_from_file_location("cleanup", Path(__file__).with_name("catalogue-cleanup.py"))
    cleanup = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cleanup)
finally:
    os.chdir(cwd)


class PhotoIntakeTest(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.archive = root / "catalogue-archive.json"
        self.archive.write_text('{"format":1,"verified_commit":"prior","images":[]}\n', encoding="utf-8")
        self.source = root / "staged"
        (self.source / "images").mkdir(parents=True)
        self.photos = {
            "images/a-dish.webp": b"test bytes for the first photo",
            "images/b-dish.webp": b"test bytes for the second photo",
        }
        for path, data in self.photos.items():
            (self.source / path).write_bytes(data)
        self.endpoint = "https://" + "a" * 32 + ".r2.cloudflarestorage.com"
        self.objects = {}
        self.commands = []
        self.invalid_key = None
        self.enterContext(patch.object(intake, "check_webp"))
        self.enterContext(patch.object(intake, "s3", side_effect=self.s3))
        self.enterContext(redirect_stdout(StringIO()))

    def s3(self, endpoint, operation, *args):
        self.assertEqual(endpoint, self.endpoint)
        self.assertEqual(args[args.index("--bucket") + 1], "hatri-catalogue")
        key = args[args.index("--key") + 1]
        self.commands.append((operation, key))
        if operation == "put-object":
            self.assertEqual(args[args.index("--if-none-match") + 1], "*")
            if key in self.objects:
                return CompletedProcess([], 1, "", "Error (PreconditionFailed)")
            self.objects[key] = Path(args[args.index("--body") + 1]).read_bytes()
        else:
            self.assertEqual(operation, "get-object")
            data = b"corrupt" if key == self.invalid_key else self.objects[key]
            Path(args[-1]).write_bytes(data)
        return CompletedProcess([], 0, "", "")

    def add(self, *paths):
        return intake.add_photos(self.archive, self.source, paths, self.endpoint)

    def snapshot(self):
        return json.loads(self.archive.read_bytes())

    def test_only_records_verified_originals_and_can_repeat(self):
        self.assertEqual(self.add(*reversed(self.photos)), 2)
        manifest = self.snapshot()
        self.assertEqual(manifest["verified_commit"], "prior")
        self.assertEqual([row["path"] for row in manifest["images"]], list(self.photos))
        for row in manifest["images"]:
            intake.validate_row(row)
            self.assertEqual(self.objects[row["key"]], self.photos[row["path"]])

        self.commands.clear()
        self.assertEqual(self.add(*self.photos), 0)
        self.assertEqual([command for command, _ in self.commands], ["get-object", "get-object"])
        self.assertEqual(self.snapshot(), manifest)

    def test_failed_readback_leaves_archive_unchanged_and_retry_reuses_objects(self):
        second = list(self.photos)[1]
        self.invalid_key = intake.object_key(second, intake.digest(self.source / second))
        before = self.archive.read_bytes()
        with self.assertRaisesRegex(ValueError, "read-back checksum or size mismatch"):
            self.add(*self.photos)
        self.assertEqual(self.archive.read_bytes(), before)
        self.assertEqual(len(self.objects), 2)
        self.invalid_key = None
        self.assertEqual(self.add(*self.photos), 2)

    def test_path_conflicts_and_invalid_paths_do_not_upload(self):
        path = next(iter(self.photos))
        self.assertEqual(self.add(path), 1)
        (self.source / path).write_bytes(b"different bytes")
        self.commands.clear()
        with self.assertRaisesRegex(ValueError, "different bytes"):
            self.add(path)
        with self.assertRaisesRegex(ValueError, "Invalid new WebP catalogue path"):
            self.add("images/../outside.webp")
        self.assertEqual(self.commands, [])

    def test_r2_artifact_reuses_only_checksummed_photos(self):
        self.add(*self.photos)
        rows = self.snapshot()["images"]
        archive = self.archive.parent / "fixtures.zip"
        with zipfile.ZipFile(archive, "w") as z:
            for name, data in self.photos.items():
                z.writestr(name, data)
        verified = cleanup.read_artifact_images(archive, rows)
        self.assertEqual(verified, self.photos)
        with patch.object(cleanup, "download") as public:
            self.assertEqual(cleanup.fixture_original(rows[0], verified), self.photos[rows[0]["path"]])
            public.assert_not_called()
        with zipfile.ZipFile(archive, "w") as z:
            row = rows[0]
            z.writestr(row["path"], b"x" * row["bytes"])
        with self.assertRaisesRegex(RuntimeError, "Checksum mismatch"):
            cleanup.read_artifact_images(archive, rows)

    def test_fixture_reader_can_read_original_before_the_worker_knows_path(self):
        self.assertEqual(self.add(*self.photos), 2)
        row = self.snapshot()["images"][0]
        env = {"HATRI_R2_ENDPOINT": self.endpoint,
               "AWS_ACCESS_KEY_ID": "fixture-id", "AWS_SECRET_ACCESS_KEY": "fixture-key"}
        with patch.dict(os.environ, env, clear=True), patch.object(cleanup, "download") as public:
            self.assertEqual(cleanup.fixture_original(row), self.photos[row["path"]])
            public.assert_not_called()
            with self.assertRaisesRegex(ValueError, "Invalid catalogue archive row"):
                cleanup.fixture_original(dict(row, key="private/media"))
        with patch.dict(os.environ, {}, clear=True), patch.object(cleanup, "download", return_value=b"published"):
            self.assertEqual(cleanup.fixture_original(row), b"published")


if __name__ == "__main__":
    unittest.main()
