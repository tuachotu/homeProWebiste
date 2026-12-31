"""No network. Simulate S3 and CloudFront for publication and recovery tests."""
from contextlib import redirect_stdout
import io
from pathlib import Path
import tempfile
import sys
import unittest
from unittest.mock import patch

import frontend_release as tool

OLD = "assets/index-11111111.js"
NEW = "assets/index-22222222.js"


def page(asset):
    return ('<script src="/' + asset + '"></script>').encode()


class MemoryOrigin:
    bucket, distribution = "fixture", "test"

    def __init__(self):
        self.objects = {tool.ENTRY: page(OLD), OLD: b"old"}
        self.log = []

    def check(self):
        pass

    def inventory(self):
        return {k: tool.digest(v) for k, v in self.objects.items()}

    def download(self, key, path, etag):
        if self.inventory()[key] != etag:
            raise ValueError("drift")
        path.write_bytes(self.objects[key])
        return {"ContentType": tool.TYPES[Path(key).suffix]}

    def put(self, key, path, meta, previous):
        if self.inventory().get(key) != previous:
            raise ValueError("conditional write failed")
        self.objects[key] = path.read_bytes()
        self.log.append(key)
        return self.inventory()[key]

    def invalidate(self):
        self.log.append("invalidate")



class ReleaseTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.target = MemoryOrigin()
        self.backup = Path(folder.name) / "backup"
        self.release = Path(folder.name) / "release"
        self.bid = tool.snapshot(self.target, self.backup)
        files = {}
        for key, data in [(tool.ENTRY, page(NEW)), (NEW, b"new")]:
            path = self.release / "site" / key
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            files[key] = {"sha256": tool.digest(data)}
        self.rid = tool.save(self.release, {"kind": "release", "files": files})
        self.token = self.rid + ":" + self.bid

    def run_action(self, rollback=False, confirm=True):
        token = ("rollback:" if rollback else "deploy:") + self.token
        with patch.object(tool, "verify") as verify, redirect_stdout(io.StringIO()):
            tool.publish(self.target, self.release, self.backup, rollback, token if confirm else None)
            self.assertEqual(verify.called, confirm)

    def test_preview_is_read_only(self):
        self.run_action(confirm=False)
        self.run_action(True, False)
        self.assertEqual(self.target.log, [])

    def test_restore_retains_both_generations(self):
        self.run_action()
        self.assertEqual(self.target.log, [NEW, tool.ENTRY, "invalidate"])
        self.run_action(True)
        self.assertEqual(self.target.log[-2:], [tool.ENTRY, "invalidate"])
        self.assertEqual(self.target.objects[tool.ENTRY], page(OLD))
        self.assertIn(NEW, self.target.objects)
        self.assertIn(OLD, self.target.objects)

    def test_incomplete_upload(self):
        self.target.objects[NEW] = b"new"
        self.run_action(True)
        self.assertEqual(self.target.log, ["invalidate"])
        self.assertEqual(self.target.objects[tool.ENTRY], page(OLD))

    def test_modified_live_index(self):
        self.target.objects[tool.ENTRY] = b"other release"
        for rollback in [True, False]:
            with self.assertRaises(ValueError):
                self.run_action(rollback)
        self.assertEqual(self.target.log, [])

    def test_changed_backup(self):
        (self.backup / "site" / OLD).write_bytes(b"corrupt")
        with self.assertRaises(ValueError):
            self.run_action()
        self.assertFalse(self.target.log)

    def test_wrong_approval(self):
        self.token = "other"
        with self.assertRaises(ValueError):
            self.run_action()
        self.assertFalse(self.target.log)

    def test_snapshot_inside_checkout_is_rejected_before_aws(self):
        with patch.object(sys, "argv", ["tool", "snapshot", "private-backup",
                                        "--bucket", "fixture", "--distribution", "test"]), \
             patch.object(tool, "aws") as aws:
            with self.assertRaisesRegex(ValueError, "outside the checkout"):
                tool.main()
            aws.assert_not_called()

    def test_changed_candidate(self):
        (self.release / "site" / NEW).write_bytes(b"unexpected")
        with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
            self.run_action()
        self.assertFalse(self.target.log)

    def test_unsafe_key(self):
        for key in (".env.local", "assets/../index.html", "assets/config.js.map", "/tmp/test"):
            self.assertFalse(tool.valid(key))

    def test_upload_guards(self):
        import base64
        sha = tool.digest(b"new")
        checksum = base64.b64encode(bytes.fromhex(sha)).decode()
        with patch.object(tool, "aws", return_value={"ETag":"ok", "ChecksumSHA256":checksum}) as fake:
            target = tool.Target("fixture", "test")
            for etag, guard in [(None,"--if-none-match"), ('"previous"', "--if-match")]:
                target.put(NEW, self.release / "site" / NEW, {"sha256":sha}, etag)
                self.assertIn(guard, fake.call_args.args)
                self.assertIn("--checksum-sha256", fake.call_args.args)


if __name__ == "__main__":
    unittest.main()
