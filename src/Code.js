/**
 * Watch Drive and Notify
 *
 * Polls a Google Drive folder for newly added video files and sends a
 * WhatsApp notification (via Meta's WhatsApp Business Cloud API) for each
 * one found.
 *
 * Required Script Properties (Project Settings > Script Properties):
 *   FOLDER_ID              - ID of the Google Drive folder to watch
 *   META_PHONE_NUMBER_ID   - Phone Number ID of the WhatsApp sender (from
 *                            Meta App Dashboard > WhatsApp > API Setup)
 *   META_ACCESS_TOKEN      - Access token for the Cloud API. The token from
 *                            the API Setup page is temporary (~24h); use a
 *                            System User permanent token for real use.
 *   META_RECIPIENT_NUMBER  - Recipient's WhatsApp number in E.164 without
 *                            the "+", e.g. "972501234567"
 *   META_TEMPLATE_NAME     - Name of the approved message template to send,
 *                            e.g. "hello_world" (fixed content, no
 *                            variables) or a custom one with two body
 *                            variables: {{1}} filename, {{2}} link.
 *
 * WhatsApp requires all business-initiated messages to use a pre-approved
 * template (Meta's template approval is free, unlike Twilio's, which
 * requires a paid account). notifyNewVideo() fills the template's two body
 * variables when a custom template is configured; for the default
 * "hello_world" template (which has no variables) the video info is not
 * included in the message body.
 *
 * Entry points:
 *   checkForNewVideos() - run on a time-driven trigger (see createTrigger)
 *   createTrigger()     - run once manually to (re)schedule polling
 */

const PROP_FOLDER_ID = 'FOLDER_ID';
const PROP_LAST_CHECK = 'LAST_CHECK_TIME';
const PROP_META_PHONE_NUMBER_ID = 'META_PHONE_NUMBER_ID';
const PROP_META_ACCESS_TOKEN = 'META_ACCESS_TOKEN';
const PROP_META_RECIPIENT = 'META_RECIPIENT_NUMBER';
const PROP_META_TEMPLATE_NAME = 'META_TEMPLATE_NAME';

const META_API_VERSION = 'v21.0';
const META_TEMPLATE_LANGUAGE = 'en_US';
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
  sendWhatsAppTemplate(file.getName(), file.getUrl());
}

function sendWhatsAppTemplate(fileName, fileUrl) {
  const props = PropertiesService.getScriptProperties();
  const phoneNumberId = props.getProperty(PROP_META_PHONE_NUMBER_ID);
  const accessToken = props.getProperty(PROP_META_ACCESS_TOKEN);
  const to = props.getProperty(PROP_META_RECIPIENT);
  const templateName = props.getProperty(PROP_META_TEMPLATE_NAME);

  const missing = [
    [PROP_META_PHONE_NUMBER_ID, phoneNumberId],
    [PROP_META_ACCESS_TOKEN, accessToken],
    [PROP_META_RECIPIENT, to],
    [PROP_META_TEMPLATE_NAME, templateName],
  ].filter(([, value]) => !value).map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`Missing script properties: ${missing.join(', ')}`);
  }

  const payload = {
    messaging_product: 'whatsapp',
    to: to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: META_TEMPLATE_LANGUAGE },
    },
  };

  if (templateName !== 'hello_world') {
    payload.template.components = [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: fileName },
          { type: 'text', text: fileUrl },
        ],
      },
    ];
  }

  const url = `https://graph.facebook.com/${META_API_VERSION}/${phoneNumberId}/messages`;
  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    headers: { Authorization: `Bearer ${accessToken}` },
    muteHttpExceptions: true,
  };

  const response = UrlFetchApp.fetch(url, options);
  const code = response.getResponseCode();
  if (code >= 300) {
    console.error(`WhatsApp send failed (${code}): ${response.getContentText()}`);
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
