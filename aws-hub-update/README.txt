AWS KNOWLEDGE HUB - GITHUB PAGES + GOOGLE SHEETS

PROJECT FILES
- index.html: Main website page.
- assets/css/styles.css: Responsive Apple-inspired design.
- assets/js/app.js: Search, category filters, article views, and JSONP connection.
- Code.gs: Read-only Google Apps Script API.

GOOGLE SHEETS
Tab: Knowledge Base Entries
Keep these exact eight columns. Do not add or rename columns:
1. Issue Number
2. Categories
3. Issue Description
4. Symptoms
5. Root Cause Analysis
6. Resolution Procedures
7. Helpful Tools or Resources
8. Comments

Comments are not sent to the public website. Keep the source spreadsheet private.

CONNECT THE BACKEND
1. Open the Apps Script project linked to your Google Sheet, or create a script from Extensions > Apps Script.
2. Replace its Code.gs with this Code.gs. The tab name is already set to Knowledge Base Entries.
3. If the script is bound to the source sheet, leave SPREADSHEET_ID blank. If it is standalone, paste the ID from the Google Sheets URL.
4. Deploy > New deployment > Web app. Set execution to your account and access to Anyone.
5. Copy the deployed /exec URL into API_URL near the top of assets/js/app.js. The current value is the endpoint you supplied.
6. Test the endpoint by opening its /exec URL. Then test the website.

PUBLISH THE WEBSITE
1. Upload index.html, Code.gs, and the assets folder to your GitHub repository.
2. In GitHub, open Settings > Pages. Choose Deploy from a branch and select the main branch and root folder.
3. Open the published GitHub Pages URL and test search, categories, and article links.

After editing the sheet, run clearKnowledgeCache() in Apps Script if you need an immediate refresh. Otherwise, the cache expires after 60 seconds.
