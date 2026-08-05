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
 *
 * This sends plain free-text messages (Body), which Twilio only allows
 * within a 24h WhatsApp session window since the recipient last messaged
 * in (or right after they join the sandbox). Outside that window Twilio
 * rejects the send with error 21654, requiring an approved Content
 * Template instead - that needs a paid Twilio account, so isn't used here.
 * Have the recipient re-message the sandbox number periodically to keep
 * the window open. A failed send is logged via console.error but does not
 * retry or alert anywhere else.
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
  const message = `New video uploaded: ${file.getName()}\n${file.getUrl()}`;
  sendWhatsAppMessage(message);
}

function sendWhatsAppMessage(body) {
  const props = PropertiesService.getScriptProperties();
  const sid = props.getProperty(PROP_TWILIO_SID);
  const token = props.getProperty(PROP_TWILIO_TOKEN);
  const from = props.getProperty(PROP_TWILIO_FROM);
  const to = props.getProperty(PROP_TWILIO_TO);

  const missing = [
    [PROP_TWILIO_SID, sid],
    [PROP_TWILIO_TOKEN, token],
    [PROP_TWILIO_FROM, from],
    [PROP_TWILIO_TO, to],
  ].filter(([, value]) => !value).map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`Missing script properties: ${missing.join(', ')}`);
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
  const options = {
    method: 'post',
    payload: { From: from, To: to, Body: body },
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
