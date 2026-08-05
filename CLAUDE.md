# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Google Apps Script (not a Node.js app) that polls a Google Drive folder
for newly added video files and sends a WhatsApp notification via the
Twilio API when one appears. There is no server and no build step — the
script runs entirely inside Google's Apps Script runtime on a time-driven
trigger.

## Commands

- `clasp push` — upload `src/` to the linked Apps Script project.
- `clasp open-script` — open the project in the Apps Script web editor
  (older clasp versions used `clasp open`).
- `clasp login` — authenticate clasp with Google (one-time, per machine).
- There is no local build, lint, or test runner. Code changes are verified
  by pushing and running functions from the Apps Script editor (or via
  `clasp run <functionName>` if the project has an associated GCP project
  with the Apps Script API enabled).
- `.clasp.json` (containing the real `scriptId`) is gitignored and
  per-developer — see `.clasp.json.example` for its shape and README.md for
  how to generate it with `clasp create`.

## Architecture

- `src/Code.js` — the entire application logic, in a handful of top-level
  functions:
  - `checkForNewVideos()` — the trigger entry point. Lists files in the
    watched folder, filters to video mime types created after the last
    recorded check time, and calls `notifyNewVideo()` for each.
  - `sendWhatsAppMessage(body)` — makes the raw Twilio REST call
    (`UrlFetchApp.fetch`) using Basic Auth built from the Account SID/Auth
    Token. Sends a plain free-text `Body` — see the WhatsApp/Twilio
    constraint below for the limitation that comes with that.
  - `createTrigger()` / `deleteTriggers()` — manage the time-driven trigger
    that calls `checkForNewVideos()` every `POLL_INTERVAL_MINUTES` (10).
    Run `createTrigger()` manually once after deploying; it's idempotent
    (clears existing triggers before creating a new one).
- `src/appsscript.json` — the Apps Script manifest. No explicit
  `oauthScopes` are declared; Apps Script auto-detects the scopes it needs
  (Drive read, external HTTP requests, trigger management) from the APIs
  the code actually calls (`DriveApp`, `UrlFetchApp`, `ScriptApp`).

### Dedup / state model

There's no per-file processed-ID tracking. Instead, a single
`LAST_CHECK_TIME` Script Property is compared against each file's
`getDateCreated()`, and updated to the run's start time after each pass.
This means a file is safe to re-scan repeatedly (no duplicate-tracking
data structure to maintain) but relies on Drive's creation timestamp being
monotonic relative to script run order.

### Configuration

All configuration lives in Script Properties (Project Settings > Script
Properties in the Apps Script editor), not in code: `FOLDER_ID`,
`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`,
`TWILIO_WHATSAPP_TO`. `sendWhatsAppMessage()` validates all four Twilio
properties are present and throws with the specific missing names if not.

### WhatsApp/Twilio constraint to keep in mind

WhatsApp requires an approved Content Template for business-initiated
messages sent outside a 24-hour session window (i.e. whenever the recipient
hasn't messaged in recently) — Twilio rejects a plain free-text `Body` with
error 21654 in that case. Creating a Content Template requires a paid
(upgraded) Twilio account, which this project intentionally avoids, so
`sendWhatsAppMessage()` sticks with plain `Body` text. The practical
consequence: if the recipient hasn't messaged the sandbox number within the
last 24 hours when a new video is detected, that notification is silently
dropped (logged via `console.error`, nothing else). See README.md for the
sandbox join-code flow and the session-window workaround.
