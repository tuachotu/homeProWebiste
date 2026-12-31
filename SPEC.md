# HomePro role-based access

The login page is at `/`. The homepage combines the HomePro branding, login and a separate waitlist link. Product, Team and the pitch deck retain their routes. Signed-out visits to protected routes redirect to login.

## Access

The selector defaults to Home Owner. Expert is disabled. The selected role is a tab-scoped preference. Firebase email/password sign-in supplies an ID token for GET /api/users/login. The selected role must match an exact entry in the returned comma-separated roleType. Sign out to change roles. A 401 triggers one forced refresh and retry. Continued rejection ends the session.

- Home Owner (HO) opens /homes. My Homes shows only the authenticated user's links with role owner. Registration for self omits userId.
- Admin (AD) opens /admin. All Homes pages through the HO directory and combines each homeowner’s returned homes by home ID. It shows available homeowner names and links to homeowner-scoped details. Failed lookups trigger an incomplete-list warning. Homes without a listed homeowner cannot be discovered through the current per-user API. The separate /admin/owners directory supports onboarding. The profile shows all homes returned for the selected homeowner. Routes under /admin/owners/:ownerId/:homeId use that homeowner’s list, including after a refresh. Each operation remains subject to API authorization.
- Home details resolve the ID against the role-specific list before requesting inventory or photos. The backend still enforces access independently. It receives a Firebase token and does not scope a multi-role account to the selected UI role.

## Shared home details

Overview, Inventory, Photos and Support share a sticky Emergency Items link. The count comes from stats.emergency_items. The shortcut sends emergency=true to the paginated inventory endpoint, including when the count is zero. Items show available photos and readable attributes. Opening an item preserves the filter and page.

The Postman examples define optional appliance brand, model, purchase date and warranty, utility control location, type and size, and room size, window count and flooring. Other types use plain text stored under description inside the existing data object. This is a frontend convention. Structured values display as labels, lists and text.

## Data and permissions

- GET /api/users filters by HO in pages of 25. POST /api/users registers an existing enabled identity using firebaseUid. GET /api/users/{id} retrieves the profile.
- GET /api/homes uses userId. POST /api/homes supplies userId, name and optional address and metadata.type. The current service permits one home. The list returns ownership and counts but omits metadata.
- GET and POST /api/homes/{id}/items require home access. The list uses limit and offset. Creation sends name, itemType, isEmergency and optionally a JSON object encoded as a string in data.
- GET and POST /api/photos require ownership and exactly one of homeId or homeItemId. Uploads use the multipart photo field. The service provides signed display URLs.
- Home and item DELETE actions require explicit confirmation and backend authorization. Current CORS restrictions prevent browser deletion. No update endpoints were confirmed.
- Administrator status alone does not grant inventory or photo access. The support API cannot retrieve or create requests for a selected home. The interface explains this limitation and sends no support operations.

The [Postman collection](https://github.com/tuachotu/HomrProPostmanCollection/blob/ff69050340882936a3f38b2ef94c6193b9408b66/HomePro_API.postman_collection.json) documents baseline operations. The onboarding routes require the companion #030 changes, reviewed separately from that published revision.
