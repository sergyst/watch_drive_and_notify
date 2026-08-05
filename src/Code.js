/**
 * Watch Drive and Notify
 *
 * Polls a Google Drive folder for newly added video files and sends a
 * WhatsApp notification (via Twilio) for each one found.
 *
 * Required Script Properties (Project Settings > Script Properties):
 *   FOLDER_ID            - ID of the Google Drive folder to watch
 *   TWILIO_ACCOUNT_SID   - Twilio Account SID
 *   TWILIO_AUTH_TOKEN    - Twilio Auth Token
 *   TWILIO_WHATSAPP_FROM - Twilio WhatsApp sender, e.g. "whatsapp:+14155238886"
 *   TWILIO_WHATSAPP_TO   - Recipient WhatsApp number, e.g. "whatsapp:+972501234567"
 *   TWILIO_CONTENT_SID   - Approved Content Template SID (starts with "HX...").
 *                          Template body must have two variables: {{1}} filename, {{2}} link.
 *                          WhatsApp requires an approved template for business-initiated
 *                          messages outside the 24h session window; plain Body text is
 *                          rejected with error 21654 in that case.
 *
 * Entry points:
 *   checkForNewVideos() - run on a time-driven trigger (see createTrigger)
 *   createTrigger()     - run once manually to (re)schedule polling
 */

const PROP_FOLDER_ID = 'FOLDER_ID';
const PROP_LAST_CHECK = 'LAST_CHECK_TIME';
const PROP_TWILIO_SID = 'TWILIO_ACCOUNT_SID';
const PROP_TWILIO_TOKEN = 'TWILIO_AUTH_TOKEN';
const PROP_TWILIO_FROM = 'TWILIO_WHATSAPP_FROM';
const PROP_TWILIO_TO = 'TWILIO_WHATSAPP_TO';
const PROP_TWILIO_CONTENT_SID = 'TWILIO_CONTENT_SID';

const POLL_INTERVAL_MINUTES = 10;

function checkForNewVideos() {
  const props = PropertiesService.getScriptProperties();
  const folderId = props.getProperty(PROP_FOLDER_ID);
  if (!folderId) {
    throw new Error(`Missing script property: ${PROP_FOLDER_ID}`);
  }

  const lastCheck = props.getProperty(PROP_LAST_CHECK);
  const lastCheckDate = lastCheck ? new Date(lastCheck) : new Date(0);
  const runStart = new Date();

  const folder = DriveApp.getFolderById(folderId);
  const files = folder.getFiles();

  while (files.hasNext()) {
    const file = files.next();
    if (!isVideo(file)) continue;
    if (file.getDateCreated() <= lastCheckDate) continue;
    notifyNewVideo(file);
  }

  props.setProperty(PROP_LAST_CHECK, runStart.toISOString());
}

function isVideo(file) {
  return file.getMimeType().indexOf('video/') === 0;
}

function notifyNewVideo(file) {
  sendWhatsAppMessage(file.getName(), file.getUrl());
}

function sendWhatsAppMessage(fileName, fileUrl) {
  const props = PropertiesService.getScriptProperties();
  const sid = props.getProperty(PROP_TWILIO_SID);
  const token = props.getProperty(PROP_TWILIO_TOKEN);
  const from = props.getProperty(PROP_TWILIO_FROM);
  const to = props.getProperty(PROP_TWILIO_TO);
  const contentSid = props.getProperty(PROP_TWILIO_CONTENT_SID);

  const missing = [
    [PROP_TWILIO_SID, sid],
    [PROP_TWILIO_TOKEN, token],
    [PROP_TWILIO_FROM, from],
    [PROP_TWILIO_TO, to],
    [PROP_TWILIO_CONTENT_SID, contentSid],
  ].filter(([, value]) => !value).map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`Missing script properties: ${missing.join(', ')}`);
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
  const options = {
    method: 'post',
    payload: {
      From: from,
      To: to,
      ContentSid: contentSid,
      ContentVariables: JSON.stringify({ '1': fileName, '2': fileUrl }),
    },
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(`${sid}:${token}`) },
    muteHttpExceptions: true,
  };

  const response = UrlFetchApp.fetch(url, options);
  const code = response.getResponseCode();
  if (code >= 300) {
    console.error(`Twilio send failed (${code}): ${response.getContentText()}`);
  }
}

/**
 * Run manually once to (re)schedule checkForNewVideos on a timer.
 * Safe to re-run: clears any existing triggers first.
 */
function createTrigger() {
  deleteTriggers();
  ScriptApp.newTrigger('checkForNewVideos')
    .timeBased()
    .everyMinutes(POLL_INTERVAL_MINUTES)
    .create();
}

function deleteTriggers() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
}
