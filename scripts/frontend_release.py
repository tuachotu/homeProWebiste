"""HomePro static release utility. Plan and build are offline with respect to AWS."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import urllib.request

SITE = "https://home-pro.tech"
ENTRY = "index.html"
TYPES = {".js": "text/javascript", ".css": "text/css", ".html": "text/html",
         ".svg": "image/svg+xml", ".png": "image/png"}
ROOT_FILES = {ENTRY, "favicon.png", "favicon.svg", "vite.svg"}
KEYS = ["VITE_FIREBASE_" + k for k in ("API_KEY", "APP_ID", "PROJECT_ID", "AUTH_DOMAIN")]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def valid(key):
    return key in ROOT_FILES or bool(re.fullmatch(
        r"assets/[a-zA-Z0-9_-]+-[a-zA-Z0-9_-]{8}\.(?:js|css|png|svg)", key))


def save(folder, manifest):
    raw = json.dumps(manifest, indent=2, sort_keys=True).encode()
    (folder / "manifest.json").write_bytes(raw)
    return digest(raw)


def load(folder):
    raw = (folder / "manifest.json").read_bytes()
    manifest = json.loads(raw)
    files = manifest["files"]
    require(ENTRY in files, "No index.html")
    for key, meta in files.items():
        require(valid(key), "Unexpected object name")
        file = folder / "site" / key
        require(file.resolve().is_relative_to(folder.resolve()) and not file.is_symlink(),
                "Invalid artifact path")
        require(digest(file.read_bytes()) == meta["sha256"], "Checksum mismatch: " + key)
    html = (folder / "site" / ENTRY).read_text()
    refs = re.findall(r'(?:href|src)="/([^"]+)"', html)
    require(any(k.endswith(".js") for k in refs) and set(refs) <= files.keys(),
            "Missing local HTML dependencies")
    return manifest, digest(raw)


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def build(folder, envfile, revision):
    require(re.fullmatch("[0-9a-f]{40}", revision), "Use a full Git SHA")
    require(git("rev-parse", "HEAD") == revision, "Wrong frontend revision")
    require(not git("status", "--porcelain"), "Use a clean checkout")
    require(not folder.exists(), "Use a new output directory")
    require(not any(Path(f).exists() for f in [".env", ".env.production", ".env.production.local"]),
            "Use an isolated checkout without extra environment files")
    config = {}
    for line in envfile.read_text().splitlines():
        key, sep, val = line.partition("=")
        if sep and key in KEYS:
            require(key not in config, "Duplicate Firebase setting")
            config[key] = val.strip().strip("'").strip('"')
    require(all(re.fullmatch(r"[A-Za-z0-9_.:-]+", config.get(k, "")) for k in KEYS),
            "Supply all four Firebase web settings")
    require(config[KEYS[0]].startswith("AIza") and ":web:" in config[KEYS[1]],
            "Invalid web configuration")
    require(not Path(".env.local").exists(), "Keep the web config outside this checkout")
    env = {k: v for k, v in os.environ.items() if not k.startswith(("VITE_", "AWS_"))}
    env.update(config)
    subprocess.run(["npm", "run", "build"], env=env, check=True)
    files = {}
    sources = {}
    for file in Path("dist").rglob("*"):
        require(not file.is_symlink(), "Unexpected symlink")
        if file.is_dir():
            continue
        key = file.relative_to("dist").as_posix()
        require(valid(key), "Unapproved build output: " + key)
        data = file.read_bytes()
        sources[key] = data
        files[key] = dict(sha256=digest(data), ContentType=TYPES[file.suffix],
                          CacheControl="public,max-age=31536000,immutable"
                          if key.startswith("assets/") else "no-cache, max-age=0")
    js = b"".join(data for k, data in sources.items() if k.endswith(".js"))
    require(all(v.encode() in js for v in config.values()) and
            b"https://home-owners.tech/api" in js and b"localhost:2107" not in js,
            "Production configuration missing or incorrect")
    require(not any(b"PRIVATE KEY-----" in d for d in sources.values()), "Private key detected")
    folder.mkdir(parents=True)
    for key, data in sources.items():
        path = folder / "site" / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    save(folder, dict(kind="release", revision=revision, files=files))
    plan(folder)


def plan(folder):
    manifest, fingerprint = load(folder)
    print(manifest["kind"], manifest.get("revision", ""), "manifest SHA256", fingerprint)
    for key in ordered(manifest["files"]):
        print(" ", key, manifest["files"][key]["sha256"][:12])
    print("Offline inspection only. No AWS calls.")


def ordered(files):
    return sorted(files, key=lambda k: (k == ENTRY, not k.startswith("assets/"), k))


def aws(*args):
    command = ["aws", "--region", "us-east-1", "--no-cli-pager", "--output", "json", *args]
    result = subprocess.run(command, check=True, capture_output=True, text=True)
    return json.loads(result.stdout or "{}")


class Target:
    def __init__(self, bucket, distribution):
        self.bucket = bucket
        self.distribution = distribution

    def check(self):
        cfg = aws("cloudfront", "get-distribution", "--id", self.distribution)["Distribution"]
        conf = cfg["DistributionConfig"]
        origins = conf["Origins"]["Items"]
        require(cfg["Status"] == "Deployed" and conf["Enabled"] and
                "home-pro.tech" in conf["Aliases"]["Items"] and len(origins) == 1 and
                origins[0]["DomainName"] == self.bucket + ".s3.us-east-1.amazonaws.com" and
                not origins[0]["OriginPath"] and conf["DefaultRootObject"] == ENTRY,
                "Unexpected distribution or origin")

    def inventory(self):
        result = aws("s3api", "list-objects-v2", "--bucket", self.bucket)
        keys = {o["Key"]: o["ETag"] for o in result.get("Contents", [])}
        require(ENTRY in keys and all(map(valid, keys)), "Unexpected bucket contents")
        return keys

    def download(self, key, path, etag):
        return aws("s3api", "get-object", "--bucket", self.bucket, "--key", key,
                   "--if-match", etag, str(path))

    def put(self, key, path, meta, etag):
        args = ["--if-match", etag] if etag else ["--if-none-match", "*"]
        for prop, option in [("ContentType","--content-type"), ("CacheControl","--cache-control"),
                             ("ContentEncoding","--content-encoding"), ("ContentDisposition","--content-disposition"),
                             ("ContentLanguage","--content-language"), ("Expires","--expires")]:
            if meta.get(prop):
                args.extend([option, meta[prop]])
        if meta.get("Metadata"):
            args.extend(["--metadata", json.dumps(meta["Metadata"])])
        checksum = base64.b64encode(bytes.fromhex(meta["sha256"])).decode()
        result = aws("s3api", "put-object", "--bucket", self.bucket, "--key", key,
                     "--body", str(path), "--checksum-sha256", checksum, *args)
        require(result.get("ChecksumSHA256") == checksum, "Upload verification failed: " + key)
        return result["ETag"]

    def invalidate(self):
        job = aws("cloudfront", "create-invalidation", "--distribution-id", self.distribution,
                  "--paths", "/*")["Invalidation"]["Id"]
        print("Invalidation", job, flush=True)
        aws("cloudfront", "wait", "invalidation-completed", "--distribution-id",
            self.distribution, "--id", job)


def snapshot(target, folder):
    target.check()
    keys = target.inventory()
    folder.mkdir(parents=True, exist_ok=False)
    files = {}
    for key, etag in keys.items():
        path = folder / "site" / key
        path.parent.mkdir(exist_ok=True, parents=True)
        info = target.download(key, path, etag)
        require(not info.get("WebsiteRedirectLocation") and not info.get("TagCount"),
                "Redirect or tags require manual review")
        meta = {k: info[k] for k in ("ContentType", "ContentEncoding", "ContentLanguage",
                "CacheControl", "ContentDisposition", "Expires", "Metadata") if k in info}
        files[key] = dict(meta, sha256=digest(path.read_bytes()), etag=etag)
    require(keys == target.inventory(), "Origin changed during backup")
    save(folder, dict(kind="backup", bucket=target.bucket, distribution=target.distribution,
                      files=files))
    return load(folder)[1]


def changes(target, release, backup, rollback):
    new, new_id = load(release)
    old, old_id = load(backup)
    require(new["kind"] == "release" and old["kind"] == "backup" and
            (old["bucket"], old["distribution"]) == (target.bucket, target.distribution),
            "Wrong release, backup or destination")
    target.check()
    current = target.inventory()
    before, after = old["files"], new["files"]
    require(before.keys() <= current.keys() <= before.keys() | after.keys(),
            "Unexpected object list, stop and inspect")
    if not rollback:
        require(current == {k: v["etag"] for k, v in before.items()},
                "Origin changed since snapshot. Review before proceeding.")
    wanted = before if rollback else after
    writes = []
    with tempfile.TemporaryDirectory() as temp:
        for key in ordered(current.keys() | wanted.keys()):
            if key not in current:
                writes.append(key)
                continue
            tmp = Path(temp) / "object"
            target.download(key, tmp, current[key])
            actual = digest(tmp.read_bytes())
            prior = before.get(key, {}).get("sha256")
            following = after.get(key, {}).get("sha256")
            require(actual == prior or (rollback and actual == following),
                    "Unexpected live content: " + key)
            if key not in wanted or actual == wanted[key]["sha256"]:
                continue
            require(not key.startswith("assets/"), "Asset key collision: " + key)
            writes.append(key)
    return writes, current, wanted, new_id, old_id


def publish(target, release, backup, rollback, confirmation):
    keys, baseline, files, release_id, backup_id = changes(target, release, backup, rollback)
    operation = "rollback" if rollback else "deploy"
    print(operation, target.bucket, target.distribution, "writes in order:", keys)
    print("Retain all other files. Invalidate /* and verify.")
    required = operation + ":" + release_id + ":" + backup_id
    if not confirmation:
        print("Read-only preview. Confirmation identifier:", required)
        return
    require(confirmation == required, "Confirmation mismatch")
    directory = backup if rollback else release
    for key in keys:
        if key == ENTRY:
            require(target.inventory() == baseline, "Origin changed before index publication")
        path = directory / "site" / key
        require(digest(path.read_bytes()) == files[key]["sha256"], "Local file changed")
        baseline[key] = target.put(key, path, files[key], baseline.get(key))
        print("Verified upload", key, flush=True)
    target.invalidate()
    verify(files)


def verify(files):
    for route in ["/", "/admin", "/homes", "/product", "/team"] + [
            "/" + k for k in files if k != ENTRY]:
        key = ENTRY if route in ("/", "/admin", "/homes", "/product", "/team") else route[1:]
        with urllib.request.urlopen(SITE + route, timeout=20) as response:
            require(response.url == SITE + route and response.status == 200 and
                    digest(response.read()) == files[key]["sha256"], "CDN mismatch: " + route)
    print("Verified public shell, deep links and assets.")


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("action", choices=["build", "plan", "snapshot", "deploy", "rollback", "verify"])
    parser.add_argument("folder", type=Path, help="Local release folder, or backup folder for snapshot/verify")
    parser.add_argument("--config", type=Path)
    parser.add_argument("--revision")
    parser.add_argument("--backup", type=Path)
    parser.add_argument("--bucket")
    parser.add_argument("--distribution")
    parser.add_argument("--confirm", help="Exact identifier from preview, only after separate approval")
    args = parser.parse_args()
    if args.action in ("snapshot", "build"):
        require(not args.folder.resolve().is_relative_to(Path.cwd().resolve()),
                "Keep release artifacts and backups outside the checkout")
    if args.action == "plan":
        plan(args.folder)
    elif args.action == "build":
        require(args.config and args.revision, "Supply --config and --revision")
        build(args.folder, args.config, args.revision)
    elif args.action == "verify":
        verify(load(args.folder)[0]["files"])
    else:
        require(args.bucket and args.distribution, "Specify both AWS targets")
        target = Target(args.bucket, args.distribution)
        if args.action == "snapshot":
            print("Verified backup SHA256", snapshot(target, args.folder))
        else:
            require(args.backup, "Supply --backup")
            publish(target, args.folder, args.backup, args.action == "rollback", args.confirm)


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as exc:
        print("Command failed:", *exc.cmd[:1], "exit", exc.returncode,
              "Stop and inspect current state before retrying.", file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError, KeyError) as exc:
        sys.exit("Stopped: " + str(exc))
