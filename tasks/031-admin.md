# Task 031 review

The starting site had public marketing routes only. The new sign-in screen uses its monochrome styling, type and logo. See [setup](../README.md) and [contract](../SPEC.md).

## Repeatable local checks

Run from the repository root after npm ci. Leave port 3011 free. The test starts and stops Vite with synthetic web configuration. Browser traffic to Firebase and the backend is intercepted. The optional browser tooling stays outside the application dependencies.

```sh
npm run lint
npm run build
npm audit --omit=dev
QA_DIR=$(mktemp -d)
npm install --prefix "$QA_DIR" playwright-core@1.66.1
"$QA_DIR/node_modules/.bin/playwright-core" install chromium --only-shell
NODE_PATH="$QA_DIR/node_modules" node tests/admin.cjs
```

Set QA_SCREENSHOTS to a local output directory to capture the synthetic review images.

## Unified login follow-up

The local Vite server on port 3000 served the unified login after restart. Chromium confirmed the signed-out redirect from /admin, default Home Owner selection and disabled Expert option. No real credentials were submitted.

The isolated browser suite checks both role selections and mismatches, assigned versus unassigned homes, homeowner self-registration, administrator onboarding, photo covers, inventory fields, free text, zero and nonzero emergency lists, location display, photo fallback and sticky mobile access. The suite simulates deletion and does not write to live services.

The Scala #030 contract lists homes linked through home_owners. No separate administrator assignment endpoint or owner names on home rows were found. Creating a home for another person links that owner only. The admin directory still uses the backend's AD-wide user listing. The server needs to enforce any narrower directory policy. Support for a selected home remains unavailable.

## Original administrator baseline

- Build, lint and Chromium checks passed. Production dependency audit returned zero reported vulnerabilities.
- Synthetic checks covered public navigation, failed and successful sign-in, exact role gating, sign-out, token expiry, empty and failed lists, registration by UID, home creation, item creation and detail, both multipart photo flows, simulated deletion, denied owner access and mobile rendering. Upload fixtures use the site icon.
- Local Scala returned 401 for anonymous login. GET preflights for login, users, homes, photos and support and POST preflights for users, homes and photos accepted http://localhost:3000. DELETE preflights for home and item returned 500. All five GET preflights with Origin https://home-pro.tech returned 500 against local Scala. No production requests were made.
- Live Firebase sign-in, authenticated persistence and object storage remain unverified. Use an approved test identity and web app configuration. Check that an AD account can list homeowners, that a non-admin cannot enter, and that home access follows the linked owner. Use isolated test records for any approved writes.
- Cross-owner inventory and photos, home-linked support, property metadata readback and browser deletion need backend work. Production CORS is a release blocker.
