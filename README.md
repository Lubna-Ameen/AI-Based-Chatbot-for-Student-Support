# Student Support local development

Run both services from the repository root in separate terminals:

```powershell
# Terminal 1: API, using the existing server/.env configuration
npm.cmd start

# Terminal 2: React frontend
npm.cmd run start:client
```

The frontend runs at `http://localhost:3000` and calls the API at
`http://localhost:3002`. Wait for the API's database-ready and server-running
messages before signing in. Starting only the React frontend leaves login
requests without an API to receive them.

The development frontend may use port 3001 when port 3000 is occupied. Both
ports are explicitly allowed for `localhost` and `127.0.0.1` in development.
If `CLIENT_ORIGINS` is set in `server/.env`, it replaces these defaults; include
the exact frontend origin in that comma-separated list and restart the backend.
Production does not automatically add port 3001. No wildcard origins are used.

On Windows PowerShell, `npm.cmd` also works when execution policy blocks `npm.ps1`.
For backend development, use `npm.cmd run dev:server` instead of `npm.cmd start`.
It restarts the API when backend source files change. A backend launched with
`npm start` must be restarted after source or environment configuration changes.

## Research Prediction

The authenticated dashboard shows the student's own recorded academic indicators under
**AI Prediction**. Linked Dataset 1 demo accounts also see an attendance-based
risk estimate. The UCI examples are on a separate **External Research Data**
page. See the [research report and reproduction instructions](./research-prediction/README.md)
for the model, supported inputs, evaluation and UTAS validation limits.

## Student login investigation, 2026-11-08

The reported generic login error was reproduced with an existing DEMO account:
`POST http://localhost:3002/login` failed with `ECONNREFUSED`, with no HTTP
response. The frontend was running on port 3000, but no API process was listening
on port 3002. This prevented email lookup and password verification from running.
The existing `server-out.log` and `server-err.log` were dated 2026-05-14 and did
not describe a currently running server.

Starting the current `server/index.js` restored login. Current startup output
confirmed MongoDB connected to the existing Student database using the existing
direct Atlas fallback after the SRV attempt failed, followed by the API listening
on port 3002. No authentication implementation change or credential migration
was necessary.

Live verification confirmed:

- All 174 DEMO login accounts remain present.
- The tested existing account is found by its current university email.
- Its existing bcrypt hash accepts the existing password and rejects an invalid one.
- Valid login returns HTTP 200 and an HttpOnly session cookie with credentialed CORS.
- The resulting session can load the dashboard's `/student/me` endpoint, HTTP 200.
- Invalid password returns HTTP 401, `Invalid Password`, without a session cookie.
- Test logout succeeds. The tested account and linked academic data are unchanged.

Frontend regression tests cover navigation to `/student/dashboard` after success
and staying on `/login` with the API error after an invalid password. Native
browser verification was unavailable because browser automation could not verify
the current URL. Passwords, hashes, cookies, and database credentials are omitted
from verification output. Admin Login is unchanged.

Automated verification passed: `npm.cmd --prefix server test -- --runInBand
index.test.js` (42 tests) and `npm.cmd --prefix client test -- --run
src/App.test.js` (30 tests), including existing Admin Login coverage.

## Recurring login error: frontend on port 3001

The later failure was reproduced in Edge at `http://localhost:3001/login`.
DevTools Network/Console reported that the request to `localhost:3002/login`
was blocked by CORS: the preflight response had no
`Access-Control-Allow-Origin` header. A direct API login succeeded, while an
OPTIONS request from port 3001 returned HTTP 200 without CORS headers. Port
3000 returned the expected HTTP 204 preflight with credentialed CORS headers.
The running backend was current, MongoDB was connected through the existing
direct fallback, and no login POST reached authentication for the blocked browser
request. Profile field permissions did not cause this failure.

The explicit development allowlist now includes port 3001, shared with student
session validation. Login displays a connection message for network/CORS errors,
a service-unavailable message for server failures, and the credential error only
when an API response supplies it. Login exceptions no longer expose internal
error details to the client. No UI styling or Admin Login implementation changed.

Post-fix verification: Edge Network shows HTTP 200 for the real DEMO `/login`
request and `/student/me` from port 3001, and the browser redirects to
`/student/dashboard`. A separate real invalid-password request returns HTTP 401
without a session cookie. Read-only database checks confirm the current email and
bcrypt match, and before/after comparisons confirm the tested student document
and both official and DEMO academic records are unchanged. The existing direct
Atlas fallback connects successfully. Automated coverage passes: 94 backend tests
(`index.test.js` and `studentProfilePermissions.test.js`) and 34 frontend tests
(`src/App.test.js`), including existing Admin Login tests.
