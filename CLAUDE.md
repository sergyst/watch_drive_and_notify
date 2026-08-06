# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Google Apps Script (not a Node.js app) that polls a Google Drive folder
for newly added video files and sends a WhatsApp notification via Meta's
WhatsApp Business Cloud API when one appears. There is no server and no
build step — the script runs entirely inside Google's Apps Script runtime
on a time-driven trigger.

## Commands

- `clasp push` — upload `src/` to the linked Apps Script project.
- `clasp open-script` — open the project in the Apps Script web editor
  (older clasp versions used `clasp open`).
- `clasp login` — authenticate clasp with Google (one-time, per machine).
- `clasp pull` — fetch the project's current server-side content back into
  `src/`. Needed after any edits made directly in the Apps Script web
  editor, to keep the local repo/git in sync.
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
    recorded check time, and calls `notifyNewVideo()` for each. Takes no
    arguments — this is the function to select and Run in the editor, not
    `notifyNewVideo()` (which needs a `file` argument only
    `checkForNewVideos()` supplies).
  - `sendWhatsAppTemplate(fileName, fileUrl)` — makes the raw Cloud API
    call (`UrlFetchApp.fetch` to `graph.facebook.com`) with a Bearer token.
    Always sends a template message (`type: 'template'`) — see the
    WhatsApp template constraint below for why there's no freeform-text
    path.
  - `createTrigger()` / `deleteTriggers()` — manage the time-driven trigger
    that calls `checkForNewVideos()` every `POLL_INTERVAL_MINUTES` (5).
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
`META_PHONE_NUMBER_ID`, `META_ACCESS_TOKEN`, `META_RECIPIENT_NUMBER`,
`META_TEMPLATE_NAME`. `sendWhatsAppTemplate()` validates all four are
present and throws with the specific missing names if not.

### WhatsApp template constraint to keep in mind

WhatsApp requires all business-initiated messages to use a pre-approved
template — unlike Twilio, there is no freeform-text fallback within a
session window at all on the Cloud API, so `sendWhatsAppTemplate()` always
sends `type: 'template'`. The default `hello_world` template (fixed
content, no variables) works out of the box for testing but can't carry
the filename/link; any other configured template name gets the video's
filename and Drive URL filled into its first two body variables (`{{1}}`,
`{{2}}`) via `template.components`. See README.md for how to create a
custom template and for the permanent-access-token setup (the token from
Meta's "Get started" flow expires in ~24h, too short for a persistent
trigger).

## Git branches

- `main` — mainline.
- `twilio` — snapshot of the last Twilio-based implementation, kept before
  switching to Meta's Cloud API. Twilio's sandbox requires a paid account
  upgrade to create Content Templates, which blocked reliable delivery
  (freeform text is rejected outside a 24h session window, error 21654).
- `meta` — the Meta WhatsApp Cloud API implementation (current `main`
  content originates here once merged).
