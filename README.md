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
5. In the Apps Script editor, run `createTrigger` once (manually, via the
   Run button) to schedule polling. Re-running it is safe — it clears any
   existing triggers first.

## Twilio WhatsApp notes

- With the Twilio sandbox, the recipient must first send the sandbox's join
  code to the sandbox number from WhatsApp before they can receive messages.
- This script sends plain free-text messages (`Body`), which Twilio only
  allows within a 24-hour session window after the recipient last messaged
  the sandbox number in. Outside that window, Twilio rejects the send with
  error 21654 (`ContentSid Required`) — WhatsApp requires an approved
  Content Template for messages sent outside the window, and creating one
  requires a paid (upgraded) Twilio account.
- **Workaround while on the free sandbox**: have the recipient send any
  message to the sandbox WhatsApp number periodically (at least once every
  24 hours) to keep the session window open. If the window has lapsed when
  a new video is detected, that notification is silently dropped — it's
  logged as an error in the Apps Script Executions log, but nothing else
  is retried or alerted.
- If this needs to be reliable regardless of the session window, either
  upgrade the Twilio account and switch to a Content Template
  (`ContentSid` + `ContentVariables` instead of `Body`), or use a
  different notification channel entirely (e.g. a free Telegram bot).
