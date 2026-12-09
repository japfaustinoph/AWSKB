# AWS Knowledge Hub

A responsive, Apple-inspired search interface for your AWS issue library.

## Project files

- `index.html` - page structure and content
- `style.css` - responsive design system and page styling
- `script.js` - search, category filters, sorting, and detail view
- `Code.gs` - read-only Google Apps Script API for Google Sheets

## 1. Prepare Google Sheets

Keep the first row as these exact headers, in any order:

1. Issue ID
2. Category
3. AWS Service
4. Issue Title
5. Issue Description
6. Symptoms
7. Root Cause Analysis
8. Resolution Procedures
9. Helpful Tools or Resources
10. Keywords
11. Comments
12. Last Updated

The category values should match:

- Foundational IT
- Compute
- Storage and Data Management
- Networking
- Security and Compliance
- Monitoring and Reporting
- Automation and Optimization

## 2. Publish the Google Sheets API

1. Open your Google Sheet.
2. Select Extensions > Apps Script.
3. Replace the starter code with the contents of `Code.gs`.
4. Change `SHEET_NAME` if your sheet tab is not named `Sheet1`.
5. Save the project.
6. Select Deploy > New deployment.
7. Choose Web app.
8. Set Execute as: Me.
9. Set Who has access: Anyone.
10. Deploy and copy the Web app URL.

This endpoint is read-only. Anyone with the URL can read the data returned by the script, so do not put private information in this sheet.

## 3. Connect the website

Open `script.js` and replace the empty `API_URL` value with your deployed Apps Script Web app URL:

```js
const API_URL = "PASTE_YOUR_WEB_APP_URL_HERE";
```

Save the file.

## 4. Preview locally

Open `index.html` in a browser. For a better local development setup, use the Live Server extension in Cursor.

## 5. Publish with GitHub Pages

1. Create a GitHub repository.
2. Upload `index.html`, `style.css`, and `script.js` to the repository root.
3. Open repository Settings > Pages.
4. Under Build and deployment, choose Deploy from a branch.
5. Select `main` and `/ (root)`, then Save.
6. Wait for the public Pages URL to appear.

Keep `Code.gs` in your project backup, but it does not need to be uploaded to the public website repository.

## Search features

- Live search across all 12 fields
- Seven category filters
- Sorting by recently updated, title, or AWS service
- Full issue detail dialog
- Responsive mobile navigation
- Loading, empty, and error states

## Before launch

- Add the real Apps Script URL.
- Confirm the sheet tab name and all 12 headers.
- Test the public API URL in a browser.
- Test search, category filters, and detail views on desktop and mobile.
- Confirm the sheet contains no private or sensitive data.
