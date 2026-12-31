# Administrator application

The public routes retain their original content. The Admin link opens a separate lazy-loaded React Router area at `/admin`. Homeowner, home and item URLs use application IDs. Item detail uses the selected inventory page.

## Access

Firebase email/password sign-in persists for the browser tab. The client sends a Firebase ID token as a bearer token to GET /api/users/login. Only an exact AD entry in the comma-separated roleType opens the directory. A 401 triggers one forced refresh and retry. Continued rejection ends the session. The backend authorizes each operation independently.

## Data and permissions

- GET /api/users filters by HO in pages of 25. POST /api/users registers an existing enabled identity using firebaseUid. GET /api/users/{id} retrieves the profile.
- GET /api/homes uses userId. POST /api/homes supplies userId, name and optional address and metadata.type. The current service permits one home. The list returns ownership and counts but omits metadata.
- GET and POST /api/homes/{id}/items require home access. The list uses limit and offset. Creation sends name, itemType, isEmergency and optionally a JSON object encoded as a string in data.
- GET and POST /api/photos require ownership and exactly one of homeId or homeItemId. Uploads use the multipart photo field. The service provides signed display URLs.
- Home and item DELETE actions require explicit confirmation and backend authorization. Current CORS restrictions prevent browser deletion. No update endpoints were confirmed.
- Administrator status alone does not grant inventory or photo access. The support API cannot retrieve or create requests for a selected home. The interface explains this limitation and sends no support operations.

The [Postman collection](https://github.com/tuachotu/HomrProPostmanCollection/blob/ff69050340882936a3f38b2ef94c6193b9408b66/HomePro_API.postman_collection.json) documents baseline operations. The onboarding routes require the companion #030 changes, reviewed separately from that published revision.
