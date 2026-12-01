# App Limit Approval Server Specification

## Purpose

This server supplies friend approval decisions for the Glacier prototype. It
supports app-limit weakening requests, focus-pause disable requests,
friend-control disable requests, pause-countdown weakening requests, and
five-task reward requests.

The server is a small, single-user service. It is not a production backend.
It should keep state in memory or in a local file/database. The client has no
authentication mechanism.

## Base URL

The current client sends requests to:

- `http://localhost:8000`
- Status requests are sent to `http://localhost:8000/status`

For phone testing, `localhost` must be changed to the approval server's actual
host address or the client must be given a configurable base URL. The server
itself should listen on `0.0.0.0:8000` unless the environment provides an
explicit port.

The server should support CORS for browser testing if it is reached directly
from the browser. A typical allowed origin is the Next.js dev server origin.

## General HTTP behavior

- `POST /` accepts a JSON request.
- `GET /status` queries a pending or decided request.
- JSON success responses use HTTP 200.
- HTTP 400 is used for malformed or unsupported JSON.
- HTTP 404 is used for a GET with no matching stored request.
- HTTP 409 is used only for conflicting duplicate identities, if the
  implementation uses a single record for multiple variants.
- HTTP 5xx is used for server failures.

Every `POST /` response should be an empty body or a JSON object. The client
treats any 2xx response as successful submission. The server must persist the
request before replying 2xx.

For `GET /status`, a network or non-2xx response means the client leaves the
request pending and records a status error. A 2xx JSON response with an exact
matching context and `status: "approved"` or `"rejected"` applies the
decision. Any mismatch or missing context leaves the request pending.

Status strings are case-insensitive. The server may return `approved`,
`rejected`, `pending`, `approve`, `reject`, or `denied`, but the status
recommendation is:

- `pending`
- `approved`
- `rejected`

## Request identity and idempotency

Repeated `POST` calls are expected because the client retries failed submission
up to five times.

The server must deduplicate by a stable request identity:

| Request type | Identity |
|---|---|
| App limit | `requestType + packageName + appName + currentLimit + targetLimit` |
| Focus pause | `requestType + packageName + appName + true/false pause transition` |
| Friend control | `requestType + currentEnabled + targetEnabled` |
| Pause countdown | `requestType + currentPauseSeconds + targetPauseSeconds` |
| Task reward | `requestType + cycleId + attemptId` |

Receiving the same identity repeatedly must not create a second request or
reset an existing decision. Receiving a request with the same primary key but
a different target/context may be stored as a separate request if supported,
but the status response must preserve exact context. The safest design is to
store one record per complete identity.

A request is considered submitted as soon as the POST has been durably stored
with status `pending`.

## 1. App-limit weakening request

### POST body

```json
{
  "requestType": "app_limit",
  "packageName": "com.instagram.android",
  "appName": "Instagram",
  "currentLimit": 60,
  "targetLimit": 90,
  "message": "App limit change request: Instagram. Current limit: 1h. Requested limit: 1h 30m."
}
```

Validation:

- `requestType` must equal `app_limit`.
- `packageName` must be a non-empty string.
- `appName` must be a non-empty string.
- `currentLimit` must be `null` or an integer in the range 5 through 240.
- `targetLimit` must be `null` or an integer in the range 5 through 240.
- `message` must be a string.
- The request must actually be a weakening change:
  - if `currentLimit` is `null`, it is not weakening;
  - if `targetLimit` is `null`, it is weakening;
  - otherwise, `targetLimit > currentLimit` is weakening.

Unknown fields may be ignored. Reject malformed values with HTTP 400.

`null` represents no limit.

### Status query

```text
GET /status?requestType=app_limit
  &packageName=com.instagram.android
  &appName=Instagram
  &currentLimit=1h
  &targetLimit=1h%2030m
```

The query parameters include human-readable values for `currentLimit` and
`targetLimit`. The server should prefer exact matching against stored numeric
or `null` values, not a formatted string. Implement matching with the numeric
values or a string-to-limit parser that maps `"No limit"` to `null`.

Required status response context:

```json
{
  "status": "approved",
  "requestType": "app_limit",
  "packageName": "com.instagram.android",
  "appName": "Instagram",
  "currentLimit": 60,
  "targetLimit": 90
}
```

All fields shown above are required for an approval or rejection decision. The
client intentionally does not accept approval if any of these are missing or
wrong:

- `requestType`
- `packageName`
- `appName`
- `targetLimit`

`targetLimit: null` is valid and must be returned exactly as JSON null.

For a pending record, return one of:

```json
{
  "status": "pending",
  "requestType": "app_limit",
  "packageName": "com.instagram.android",
  "appName": "Instagram",
  "currentLimit": 60,
  "targetLimit": 90
}
```

or return 404 when no matching record exists.

## 2. Focus-pause disable request

### POST body

```json
{
  "requestType": "focus_pause",
  "packageName": "com.instagram.android",
  "appName": "Instagram",
  "currentPauseEnabled": true,
  "targetPauseEnabled": false,
  "message": "Focus pause change request: Instagram. Current: pause enabled. Requested: pause disabled."
}
```

Validation:

- `requestType` must equal `focus_pause`.
- `packageName` must be a non-empty string.
- `appName` must be a non-empty string.
- `currentPauseEnabled` must be `true`.
- `targetPauseEnabled` must be `false`.
- `message` must be a string.

### Status query

```text
GET /status?requestType=focus_pause
  &packageName=com.instagram.android
  &appName=Instagram
  &currentPauseEnabled=true
  &targetPauseEnabled=false
```

Required status response:

```json
{
  "status": "approved",
  "requestType": "focus_pause",
  "packageName": "com.instagram.android",
  "appName": "Instagram",
  "currentPauseEnabled": true,
  "targetPauseEnabled": false
}
```

The client requires every field to exactly match the pending request before
accepting approval or rejection.

## 3. Friend-control disable request

### POST body

```json
{
  "requestType": "friend_control",
  "currentEnabled": true,
  "targetEnabled": false,
  "message": "Friend control change request: Current: enabled. Requested: disabled."
}
```

Validation:

- `requestType` must equal `friend_control`.
- `currentEnabled` must be `true`.
- `targetEnabled` must be `false`.
- `message` must be a string.

The server stores the request as pending for friend review. A successful POST
only acknowledges receipt; it does not disable friend-controlled restrictions.

### Status query

```text
GET /status?requestType=friend_control
  &currentEnabled=true
  &targetEnabled=false
```

Required status response:

```json
{
  "status": "approved",
  "requestType": "friend_control",
  "currentEnabled": true,
  "targetEnabled": false
}
```

The client must require exact `requestType`, `currentEnabled`, and
`targetEnabled` matches before accepting approval or rejection.

## 4. Pause-countdown weakening request

Shortening the pause countdown weakens the interruption restriction. When
friend-controlled restrictions are enabled, the client submits a request and
keeps the existing duration until approval.

### POST body

```json
{
  "requestType": "pause_countdown",
  "currentPauseSeconds": 30,
  "targetPauseSeconds": 20,
  "message": "Pause countdown change request. Current duration: 30 seconds. Requested duration: 20 seconds."
}
```

Validation:

- `requestType` must equal `pause_countdown`.
- `currentPauseSeconds` and `targetPauseSeconds` must be integer multiples of
  five between 5 and 300, inclusive.
- `targetPauseSeconds` must be less than `currentPauseSeconds`.
- `message` must be a string.

### Status query

```text
GET /status?requestType=pause_countdown
  &currentPauseSeconds=30
  &targetPauseSeconds=20
```

Required status response:

```json
{
  "status": "approved",
  "requestType": "pause_countdown",
  "currentPauseSeconds": 30,
  "targetPauseSeconds": 20
}
```

The client requires the request type and both durations to exactly match the
pending request before accepting approval or rejection.

## 5. Five-task reward request

### POST body

```json
{
  "requestType": "task_reward",
  "cycleId": "daily-2026-12-01",
  "attemptId": "attempt-1",
  "completedTaskCount": 5,
  "message": "Reward request: all five daily tasks completed."
}
```

Validation:

- `requestType` must equal `task_reward`.
- `cycleId` must be a non-empty string.
- `attemptId` must be a non-empty string.
- `completedTaskCount` must equal the number `5`.
- `message` must be a string.

### Status query

```text
GET /status?requestType=task_reward
  &cycleId=daily-2026-12-01
  &attemptId=attempt-1
  &completedTaskCount=5
```

Required status response:

```json
{
  "status": "approved",
  "requestType": "task_reward",
  "cycleId": "daily-2026-12-01",
  "attemptId": "attempt-1"
}
```

The client requires exact `requestType`, `cycleId`, and `attemptId` matches
before accepting approval or rejection.

Approval means the server has authorized granting the reward. The client owns
the durable idempotency marker: it should persist `rewarded: true` after the
reward is granted. The server must keep an approved decision stable even if
the client polls repeatedly.

## Decision lifecycle

Each record must have one of these states:

- `pending`
- `approved`
- `rejected`

State transitions should be:

- New request: `pending`.
- A repeated POST for an existing complete identity: preserve the current
  decision.
- Rejected: stay `rejected`.
- Approved: stay `approved`.
- No automatic expiry is required by the client.

No client request should grant the change directly. The client waits for
`approved` and only then applies the app limit, disables focus pause, shortens
the pause countdown, disables friend control, or grants the task reward.

## Review interface

The server should provide a simple operator mechanism to set a stored request
to `approved` or `rejected`. For a prototype, this may be:

- a local admin page;
- CLI commands; or
- direct writes to a local database.

The mechanism should select the exact request and update only that record.
Approval of one app/package must not approve other package names.

## Persistence

Persist at least:

```text
request type
exact identity fields
status
submitted timestamp
decided timestamp, if decided
raw message
```

The server should survive restart. Restarting must not turn approved or
rejected requests back into pending.

## Client polling

The client polls pending records approximately every 15 seconds and after the
app returns to the foreground. The client may also invoke one manual status
retry.

The server should return quickly and avoid requiring a session or cookie.
Status GET calls are safe and idempotent.

## Minimum acceptance tests

1. POST an app-limit request; verify one record is created with `pending`.
2. Repeat the exact POST; verify no duplicate record is created and no status
   is reset.
3. Return an app-limit status with approval and wrong package name; client
   must remain pending.
4. Return an app-limit status with approval and wrong app name; client must
   remain pending.
5. Return an app-limit status with approval and wrong target; client must
   remain pending.
6. Return approval with exact package, app name, and target; client must apply
   the target.
7. Return `targetLimit: null` and exact context; client must accept removal of
   the limit.
8. Reject an app-limit target of 4 or 241 with HTTP 400.
9. POST a focus-pause request; approve only exact package and app context.
10. POST a task reward; repeated status polls remain approved after approval.
11. Repeated task reward POSTs do not create duplicate rewards or reset
    `approved` to `pending`.
12. Restart the server and verify decisions remain persisted.
13. POST a friend-control disable request; verify friend control remains
    enabled until the exact request is approved.
14. POST a pause-countdown weakening request; verify a shorter duration does
    not apply before approval.
15. Return a pause-countdown status with a mismatched duration; the client
    must remain pending, then apply the exact approved target.
