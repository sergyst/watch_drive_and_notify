# watch_drive_and_notify

Google Apps Script that watches a Google Drive folder for newly added video
files and sends a WhatsApp notification (via Twilio) when one appears.

## How it works

`checkForNewVideos()` runs on a time-driven trigger every 10 minutes. It
lists the files in the configured Drive folder, filters for video mime types
created since the last run, and sends a WhatsApp message via the Twilio API
for each new one. The last-checked timestamp is stored in Script Properties
so re-runs don't re-notify on old files.

## Setup

1. Install [clasp](https://github.com/google/clasp) and log in:
   ```
   npm install -g @google/clasp
   clasp login
   ```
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
   - `FOLDER_ID` — ID of the Drive folder to watch (from its URL)
   - `TWILIO_ACCOUNT_SID` — from the Twilio console
   - `TWILIO_AUTH_TOKEN` — from the Twilio console
   - `TWILIO_WHATSAPP_FROM` — Twilio WhatsApp sender, e.g.
     `whatsapp:+14155238886` (the sandbox number)
   - `TWILIO_WHATSAPP_TO` — recipient's WhatsApp number, e.g.
     `whatsapp:+972501234567`
   - `TWILIO_CONTENT_SID` — Content Template SID (starts with `HX...`), see
     below
5. In the Apps Script editor, run `createTrigger` once (manually, via the
   Run button) to schedule polling. Re-running it is safe — it clears any
   existing triggers first.

## Twilio WhatsApp notes

- With the Twilio sandbox, the recipient must first send the sandbox's join
  code to the sandbox number from WhatsApp before they can receive messages.
- WhatsApp requires an approved Content Template for business-initiated
  messages sent outside a 24-hour session window (i.e. any time the
  recipient hasn't messaged in recently) — a plain free-text `Body` is
  rejected with Twilio error 21654 in that case. Since new-video
  notifications fire unpredictably, this script always sends via
  `ContentSid` + `ContentVariables` rather than `Body`.
- To create the template: Twilio Console → **Messaging → Content Template
  Builder** → new template, type **Text**, category **Utility**, body:
  ```
  New video uploaded: {{1}}
  {{2}}
  ```
  Submit for WhatsApp approval, then copy its Content SID into the
  `TWILIO_CONTENT_SID` script property. `{{1}}` is filled with the file
  name, `{{2}}` with its Drive URL.
