/**
 * AWS Knowledge Hub - public, read-only Google Sheets API for GitHub Pages.
 * The public response contains seven fields. The Comments column stays private.
 */
const CONFIG = {
  // Leave blank when this script is bound to the Google Sheet.
  // For a standalone Apps Script project, paste the Google Sheets ID here.
  SPREADSHEET_ID: "",
  SHEET_NAME: "Knowledge Base Entries",
  CACHE_SECONDS: 60,
  HEADERS: [
    "Issue Number",
    "Categories",
    "Issue Description",
    "Symptoms",
    "Root Cause Analysis",
    "Resolution Procedures",
    "Helpful Tools or Resources",
    "Comments"
  ],
  PUBLIC_HEADERS: [
    "Issue Number",
    "Categories",
    "Issue Description",
    "Symptoms",
    "Root Cause Analysis",
    "Resolution Procedures",
    "Helpful Tools or Resources"
  ]
};

/** Returns JSONP for the public website, or JSON when no callback is supplied. */
function doGet(e) {
  const callback = e && e.parameter ? String(e.parameter.callback || "") : "";
  const payload = getKnowledgeData_();
  const json = JSON.stringify(payload);
  if (callback) {
    if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
      return ContentService.createTextOutput("Invalid callback name").setMimeType(ContentService.MimeType.TEXT);
    }
    return ContentService.createTextOutput(callback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function getKnowledgeData_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get("aws_knowledge_public_v3");
  if (cached) return JSON.parse(cached);

  const spreadsheet = CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("Set CONFIG.SPREADSHEET_ID or bind this script to the source spreadsheet.");

  const sheet = spreadsheet.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) throw new Error("Could not find sheet tab: " + CONFIG.SHEET_NAME);
  const values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return { success: true, entries: [] };

  const actualHeaders = values[0].map(value => String(value).trim());
  const missing = CONFIG.HEADERS.filter(header => !actualHeaders.includes(header));
  if (missing.length) throw new Error("Missing required spreadsheet headers: " + missing.join(", "));
  const index = {};
  CONFIG.HEADERS.forEach(header => index[header] = actualHeaders.indexOf(header));

  const entries = values.slice(1).map(row => {
    const record = {};
    CONFIG.PUBLIC_HEADERS.forEach(header => {
      const value = row[index[header]];
      record[header] = value instanceof Date
        ? Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd")
        : value;
    });
    return record;
  }).filter(record => String(record["Issue Number"] || "").trim() &&
    CONFIG.PUBLIC_HEADERS.some(header => header !== "Issue Number" && String(record[header] || "").trim()));

  const payload = { success: true, entries: entries };
  cache.put("aws_knowledge_public_v3", JSON.stringify(payload), CONFIG.CACHE_SECONDS);
  return payload;
}

/** Run manually after editing the sheet to refresh the public cache immediately. */
function clearKnowledgeCache() {
  CacheService.getScriptCache().remove("aws_knowledge_public_v3");
}
