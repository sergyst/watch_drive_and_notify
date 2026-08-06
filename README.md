# watch_drive_and_notify

Google Apps Script that watches a Google Drive folder for newly added video
files and sends a WhatsApp notification (via Meta's WhatsApp Business Cloud
API) when one appears.

## How it works

`checkForNewVideos()` runs on a time-driven trigger every
`POLL_INTERVAL_MINUTES` (5). It lists the files in the configured Drive
folder, filters for video mime types created since the last run, and sends
a WhatsApp template message via the Cloud API for each new one. The
last-checked timestamp is stored in Script Properties so re-runs don't
re-notify on old files.

## Setup

1. Install [clasp](https://github.com/google/clasp) and log in:
   ```
   npm install -g @google/clasp
   clasp login
   ```
   If `clasp create`/`clasp push` fails with `Insufficient Permission`,
   enable the Apps Script API at
   https://script.google.com/home/usersettings, then `clasp logout` and
   `clasp login` again to refresh the token.
2. Create the Apps Script project and link it to this repo:
   ```
   clasp create --type standalone --title "Drive to WhatsApp Notifier" --rootDir src
   ```
   This generates `.clasp.json` at the repo root (gitignored — see
   `.clasp.json.example` for the expected shape).
3. Push the code:
   ```
   clasp push
   ```
4. Open the project (`clasp open-script`) and set these Script Properties
   under **Project Settings > Script Properties**:
   - `FOLDER_ID` — ID of the Drive folder to watch (the part of its URL
     after `/folders/`)
   - `META_PHONE_NUMBER_ID` — from Meta App Dashboard > WhatsApp > API
     Setup
   - `META_ACCESS_TOKEN` — access token from the same page (temporary,
     ~24h — see below for a permanent one)
   - `META_RECIPIENT_NUMBER` — recipient's WhatsApp number in E.164
     without the `+`, e.g. `972501234567`
   - `META_TEMPLATE_NAME` — approved template name, e.g. `hello_world`
5. In the Apps Script editor, run `createTrigger` once (manually, via the
   Run button) to schedule polling. Re-running it is safe — it clears any
   existing triggers first.

## Meta WhatsApp Cloud API notes

- WhatsApp requires all business-initiated messages to use a pre-approved
  template — there's no freeform-text option, regardless of session
  window. Unlike Twilio, Meta doesn't charge to create/submit templates.
- **Getting started (free tier)**: create an app at
  https://developers.facebook.com, use the WhatsApp Cloud API "Get
  started" flow (https://developers.facebook.com/docs/whatsapp/cloud-api/get-started)
  to provision a free test number, add your recipient's number as a
  verified tester (a code is sent to their WhatsApp to confirm), and send
  the default `hello_world` template to confirm the pipeline works.
- `hello_world` has fixed content ("Hello World") and no variables, so
  notifications sent with it won't include the filename/link. To get real
  content, create a custom template in Meta's Content/Template Manager
  (free) with a body like:
  ```
  New video uploaded: {{1}}
  {{2}}
  ```
  Category **Utility**, submit for approval (usually fast), then set
  `META_TEMPLATE_NAME` to its name. `sendWhatsAppTemplate()` automatically
  fills `{{1}}` with the filename and `{{2}}` with the Drive link for any
  template name other than `hello_world`.
- **Permanent access token**: the token from the "Get started" page
  expires in ~24 hours, which isn't enough for an indefinitely-running
  trigger. Generate a long-lived one via Meta Business Settings > System
  Users: create a System User, assign it the app, generate a token with
  `whatsapp_business_messaging` permission and expiration set to "Never",
  and use that for `META_ACCESS_TOKEN` instead.
