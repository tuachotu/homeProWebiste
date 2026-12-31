# HomePro frontend releases

The [public frontend](https://home-pro.tech/) serves a Vite build through CloudFront and a private S3 origin. The utility is manual. Run commands from the root of a clean checkout. Use Python 3.10+, Node.js 22.12+ and npm. Cloud operations require AWS CLI v2 with conditional S3 PutObject support. Keep credentials, target identifiers, Firebase settings, snapshots and build artifacts outside the repository.

## Prepare and inspect locally

Use the reviewed full commit SHA and a fresh checkout. Set `WEB_CONFIG` to an external file containing the four plain key=value lines from [.env.example](.env.example), populated with Firebase Web App values. Vite embeds these in browser code. Never use a service account, token or password. Remove local environment overrides by using an isolated checkout.

```sh
npm ci
npm run lint
python3 -B scripts/test_frontend_release.py
python3 -B scripts/frontend_release.py build "$RELEASE" --revision "$REVISION" --config "$WEB_CONFIG"
python3 -B scripts/frontend_release.py plan "$RELEASE"
```

Set `RELEASE` to a new absolute directory outside the checkout before running the commands. The build checks HEAD, bundle configuration and asset names. The offline plan checks file digests and HTML references. Record the manifest SHA-256 and compare it with the reviewed artifact. Run the [browser regression suite](tasks/031-admin.md) separately.

## Read-only cloud preview

Use a trusted AWS profile in the intended account and verify the account privately. Set `BUCKET` and `DISTRIBUTION` from the approved deployment inventory. Set `BACKUP` to a new private directory outside the checkout. Only one operator should publish at a time.

```sh
python3 -B scripts/frontend_release.py snapshot "$BACKUP" --bucket "$BUCKET" --distribution "$DISTRIBUTION"
python3 -B scripts/frontend_release.py plan "$BACKUP"
python3 -B scripts/frontend_release.py deploy "$RELEASE" --backup "$BACKUP" --bucket "$BUCKET" --distribution "$DISTRIBUTION"
```

The snapshot downloads the current files and serving metadata. It checks for changes during download. Keep an independent copy of the backup and both manifest fingerprints. This is a static content backup and does not capture infrastructure or permissions.

Without `--confirm`, deploy and rollback only preview changes. Review the exact destination, revision, ordered writes and proposed CloudFront invalidation. Stop on unexpected objects, changed content or a missing backup. A preview identifier is a consistency check. Anyone with the files can reproduce it, so it does not grant permission.

## Approved publication only

Obtain explicit approval immediately before any production change for the exact object writes and one CloudFront invalidation of `/*`. Only after approval, repeat the reviewed deploy preview with `--confirm` followed by the full deploy identifier it printed. The utility rechecks the snapshot, conditionally writes changed assets, publishes index.html last, retains old assets and waits for invalidation. It then compares public content with the candidate.

If a command times out, inspect the current objects and invalidation status before retrying. An upload or invalidation may already have succeeded. Repeat only the read-only verification when appropriate.

```sh
python3 -B scripts/frontend_release.py verify "$RELEASE"
```

Check the desktop and mobile homepage, role options, waitlist destination, Product and Team. Check signed-out redirects from /admin and /homes without submitting credentials.

## Rollback

Use the exact original pair of folders. Preview first.

```sh
python3 -B scripts/frontend_release.py rollback "$RELEASE" --backup "$BACKUP" --bucket "$BUCKET" --distribution "$DISTRIBUTION"
```

Stop if a newer release or unrecognized file is present. If only new hashed files were uploaded and the original homepage is still live, restoration may be unnecessary. Keep both generations of assets.

Obtain separate explicit approval for the listed restoration writes and invalidation immediately before rollback. Only then repeat the rollback preview with `--confirm` and the full rollback identifier. The utility restores changed original files, retains newer assets, invalidates the cache and verifies the previous site. Recheck independently with `python3 -B scripts/frontend_release.py verify "$BACKUP"`. Preserve both folders if verification fails.
