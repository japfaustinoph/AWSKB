/**
 * Google Apps Script read-only API for the AWS Knowledge Hub.
 * Set SHEET_NAME to the exact tab name in your Google Sheet.
 */
const SHEET_NAME = "Sheet1";
const HEADERS = [
  "Issue ID", "Category", "AWS Service", "Issue Title", "Issue Description",
  "Symptoms", "Root Cause Analysis", "Resolution Procedures",
  "Helpful Tools or Resources", "Keywords", "Comments", "Last Updated"
];

function doGet() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
    if (!sheet) throw new Error('Sheet tab "' + SHEET_NAME + '" was not found.');
    const values = sheet.getDataRange().getDisplayValues();
    if (values.length < 2) return jsonOutput({ records: [] });

    const headerRow = values[0].map(value => String(value).trim());
    const positions = HEADERS.map(header => headerRow.indexOf(header));
    const missing = HEADERS.filter((header, index) => positions[index] === -1);
    if (missing.length) throw new Error("Missing columns: " + missing.join(", "));

    const records = values.slice(1)
      .filter(row => row.some(cell => String(cell).trim() !== ""))
      .map(row => {
        const item = {};
        HEADERS.forEach((header, index) => item[header] = row[positions[index]] || "");
        return item;
      });
    return jsonOutput({ records: records });
  } catch (error) {
    return jsonOutput({ error: error.message, records: [] });
  }
}

function jsonOutput(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
