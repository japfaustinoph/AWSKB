from pathlib import Path
p=Path('/mnt/data/aws-hub-update')

# Backend: exact eight-column sheet contract. Comments remain private.
code='''/**
 * AWS Knowledge Hub - Google Apps Script backend.
 * Reads the existing eight-column Knowledge Base Entries tab.
 * The source spreadsheet stays private. Comments are never sent to visitors.
 */

const CONFIG = {
  // Add the ID from the Google Sheets URL. Do not use the Apps Script Web App URL here.
  SPREADSHEET_ID: "PASTE_GOOGLE_SHEET_ID_HERE",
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
  ],
  CATEGORIES: [
    "Foundational IT",
    "Compute",
    "Storage and Data Management",
    "Networking",
    "Security and Compliance",
    "Monitoring and Reporting",
    "Automation and Optimization"
  ]
};

function doGet() {
  return HtmlService.createTemplateFromFile("Index")
    .evaluate()
    .setTitle("AWS Knowledge Hub")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/** Returns public knowledge entries. The Comments column is deliberately excluded. */
function getKnowledgeData() {
  if (!CONFIG.SPREADSHEET_ID || CONFIG.SPREADSHEET_ID === "PASTE_GOOGLE_SHEET_ID_HERE") {
    throw new Error("Add your Google Sheets spreadsheet ID in CONFIG.SPREADSHEET_ID.");
  }

  const cache = CacheService.getScriptCache();
  const cached = cache.get("aws_knowledge_public_v2");
  if (cached) return JSON.parse(cached);

  const spreadsheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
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
  cache.put("aws_knowledge_public_v2", JSON.stringify(payload), CONFIG.CACHE_SECONDS);
  return payload;
}

/** Run manually after editing the sheet to refresh the public cache immediately. */
function clearKnowledgeCache() {
  CacheService.getScriptCache().remove("aws_knowledge_public_v2");
}
'''
(p/'Code.gs').write_text(code)

# Frontend JS: map only the actual eight headers; remove unsupported fields and date/service filters.
s=p/'Scripts.html'
t=s.read_text()
t=t.replace(''' * Issue ID, Category, AWS Service, Issue Title, Issue Description,
 * Symptoms, Root Cause Analysis, Resolution Procedures,
 * Helpful Tools or Resources, Keywords, Comments, Last Updated.''',''' * Issue Number, Categories, Issue Description, Symptoms,
 * Root Cause Analysis, Resolution Procedures,
 * Helpful Tools or Resources, Comments. Comments stay private.''')
t=t.replace('''      const count = state.entries.filter(e => e.category === category).length;''','''      const count = state.entries.filter(e => e.categories.includes(category)).length;''')
# replace populateFilters through before articleCard
start=t.index('  function populateFilters() {')
end=t.index('  function articleCard(entry) {')
t=t[:start]+'''  function populateFilters() {
    ["categoryFilter", "searchCategoryFilter"].forEach(id => {
      const select = $(id);
      if (!select) return;
      select.innerHTML = `<option value="">All categories</option>` +
        CATEGORIES.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
    });
  }

  function articleCard(entry) {
    const description = entry.symptoms || entry.description || "Open this entry to read the full knowledge article.";
    return `<article class="article-card" tabindex="0" role="button" data-article-id="${escapeHTML(entry.id)}">
      <div class="card-category">${escapeHTML(entry.categoryLabel)} · Issue #${escapeHTML(entry.id)}</div>
      <h3>${escapeHTML(entry.title || "AWS knowledge entry")}</h3>
      <p>${escapeHTML(description.slice(0, 150))}${description.length > 150 ? "…" : ""}</p>
      <div class="card-meta">Open knowledge entry <span aria-hidden="true">→</span></div>
    </article>`;
  }

  function listItem(entry) {
    const description = entry.symptoms || entry.description || "Read the full article for details.";
    return `<article class="list-item" tabindex="0" role="button" data-article-id="${escapeHTML(entry.id)}">
      <div>
        <div class="card-category">${escapeHTML(entry.categoryLabel)} · Issue #${escapeHTML(entry.id)}</div>
        <h3>${escapeHTML(entry.title || "AWS knowledge entry")}</h3>
        <p>${escapeHTML(description.slice(0, 210))}${description.length > 210 ? "…" : ""}</p>
      </div><span class="list-arrow" aria-hidden="true">›</span>
    </article>`;
  }

''' + t[end:]
# recent and search logic
start=t.index('  function renderRecent() {')
end=t.index('  function renderResults(')
t=t[:start]+'''  function renderRecent() {
    const recent = [...state.entries].slice(0, 3);
    $("recentArticles").innerHTML = recent.length ? recent.map(articleCard).join("") :
      `<div class="state-card">No knowledge entries are available yet. Add entries to your Google Sheet to see them here.</div>`;
  }

  function searchEntries(query, category = "") {
    const terms = normalize(query).split(/\\s+/).filter(Boolean);
    let results = state.entries.filter(entry => {
      if (category && !entry.categories.includes(category)) return false;
      if (!terms.length) return true;
      const searchable = normalize([
        entry.id, entry.categoryLabel, entry.categories.join(" "), entry.description,
        entry.symptoms, entry.rootCause, entry.resolution, entry.resources
      ].join(" "));
      return terms.every(term => searchable.includes(term));
    });
    if (terms.length) {
      const score = entry => {
        const title = normalize(entry.title), symptoms = normalize(entry.symptoms);
        return terms.reduce((sum, term) => sum + (title.includes(term) ? 4 : 0) + (symptoms.includes(term) ? 2 : 0), 0);
      };
      results.sort((a,b) => score(b) - score(a));
    }
    return results;
  }

''' + t[end:]
# replace renderExplore and runSearch block
start=t.index('  function renderExplore() {')
end=t.index('  function safeResourceLinks(')
t=t[:start]+'''  function renderExplore() {
    let results = searchEntries("", $("categoryFilter").value);
    if ($("sortFilter").value === "title") results.sort((a,b) => a.title.localeCompare(b.title));
    renderResults("exploreResults", "exploreMeta", results, "");
  }

  function runSearch(query, targetPrefix = "search") {
    state.lastQuery = query;
    const category = targetPrefix === "search" ? $("searchCategoryFilter").value : "";
    const results = searchEntries(query, category);
    renderResults(`${targetPrefix}Results`, `${targetPrefix}Meta`, results, query);
    if (targetPrefix === "search") setView("search");
  }

''' + t[end:]
# replace article rendering
start=t.index('  function renderArticle(entry) {')
end=t.index('  function openCategory(category) {')
t=t[:start]+'''  function renderArticle(entry) {
    state.previousView = state.activeView === "article" ? "explore" : state.activeView;
    const sections = [
      ["Issue Description", entry.description],
      ["Symptoms", entry.symptoms],
      ["Root Cause Analysis", entry.rootCause],
      ["Resolution Procedures", entry.resolution],
      ["Helpful Tools or Resources", null]
    ];
    let html = `<div class="article-content">
      <div class="article-breadcrumb">${escapeHTML(entry.categoryLabel)} / Issue #${escapeHTML(entry.id)}</div>
      <h1>${escapeHTML(entry.title || "AWS knowledge entry")}</h1>
      <p class="article-lead">${escapeHTML(entry.description || "Technical knowledge and troubleshooting guidance.")}</p>
      <div class="article-tags">${entry.categories.map(category => `<span class="pill">${escapeHTML(category)}</span>`).join("")}<span class="pill">Issue #${escapeHTML(entry.id)}</span></div>`;
    sections.forEach(([heading, value]) => {
      const body = heading === "Helpful Tools or Resources" ? safeResourceLinks(entry.resources) : renderPlainText(value);
      if (body) html += `<section class="article-section"><h2>${heading}</h2><div class="article-body">${body}</div></section>`;
    });
    html += `</div>`;
    $("articleContent").innerHTML = html;
    $("backToResults").textContent = state.previousView === "category" ? "← Back to category" : "← Back to results";
    setView("article");
  }

''' + t[end:]
# replace category comparison and mapping block
start=t.index('  function openCategory(category) {')
end=t.index('  function normalizePayload(payload) {')
t=t[:start]+'''  function openCategory(category) {
    const entries = state.entries.filter(e => e.categories.includes(category));
    $("categoryContent").innerHTML = `<div class="page-intro"><div class="eyebrow">EXPLORE CATEGORY</div><h1>${escapeHTML(category)}.</h1><p>Explore knowledge entries, learning materials, and troubleshooting guides in this category.</p></div>
      <div class="results-meta">${entries.length} ${entries.length === 1 ? "entry" : "entries"}</div>
      <div class="article-list">${entries.length ? entries.map(listItem).join("") : `<div class="empty-state"><h3>No articles yet</h3><p>New entries in this category will appear here.</p></div>`}</div>`;
    state.previousView = "home";
    setView("category");
  }

  function mapSheetRow(row) {
    const categories = safeText(row["Categories"]).split(/[,;|]/).map(value => value.trim()).filter(Boolean);
    const description = safeText(row["Issue Description"]);
    const issueNumber = safeText(row["Issue Number"]);
    const titleLine = description.split(/\\r?\\n/)[0].trim();
    return {
      id: issueNumber,
      categories: categories.length ? categories : ["Foundational IT"],
      categoryLabel: categories.join(" · ") || "Uncategorized",
      title: titleLine.length > 96 ? titleLine.slice(0, 93) + "…" : titleLine,
      description,
      symptoms: safeText(row["Symptoms"]),
      rootCause: safeText(row["Root Cause Analysis"]),
      resolution: safeText(row["Resolution Procedures"]),
      resources: safeText(row["Helpful Tools or Resources"])
    };
  }

''' + t[end:]
# filter payload by unique issue number and remove service events
# category sort title stays available
# troubleshoot copy and event handlers
# Replace references to service filter listeners
for old in [
'  $("serviceFilter").addEventListener("change", renderExplore);\n',
'  $("searchServiceFilter").addEventListener("change", () => runSearch($("pageSearchInput").value));\n']:
    t=t.replace(old,'')
t=t.replace('const results = searchEntries(query);','const results = searchEntries(query);')
t=t.replace('''    const recent = [...state.entries].slice(0, 3);''','''    const recent = [...state.entries].slice(0, 3);''')
t=t.replace('''  function normalizePayload(payload) {
    const rows = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.entries) ? payload.entries : []);
    const seen = new Set();
    return rows.map(mapSheetRow).filter(entry => {
      if (!entry.id || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }''','''  function normalizePayload(payload) {
    const rows = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.entries) ? payload.entries : []);
    const seen = new Set();
    return rows.map(mapSheetRow).filter(entry => {
      if (!entry.id || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }''')
s.write_text(t)

# Update page copy and remove filters unsupported by the 8-column database.
h=p/'Index.html'
u=h.read_text()
u=u.replace('Browse learning materials and troubleshooting guides by category or service.','Browse learning materials and troubleshooting guides by category.')
u=u.replace('''        <label class="filter-control"><span>AWS Service</span>
          <select id="serviceFilter"><option value="">All services</option></select>
        </label>
''','')
u=u.replace('''      <div class="filter-bar">
        <label class="filter-control"><span>Category</span><select id="searchCategoryFilter"><option value="">All categories</option></select></label>
        <label class="filter-control"><span>AWS Service</span><select id="searchServiceFilter"><option value="">All services</option></select></label>
      </div>''','''      <div class="filter-bar">
        <label class="filter-control"><span>Category</span><select id="searchCategoryFilter"><option value="">All categories</option></select></label>
      </div>''')
u=u.replace('Search concepts, services, symptoms, and errors...','Search descriptions, symptoms, causes, and fixes...')
u=u.replace('Search by error, symptom, AWS service, or what you are trying to fix.','Search by issue number, symptom, root cause, or what you are trying to fix.')
u=u.replace('Search AWS services, topics, errors...','Search AWS topics, symptoms, errors, and fixes...')
h.write_text(u)

# Update readme to accurately document this project contract.
readme='''AWS KNOWLEDGE HUB - PROJECT FILES\n\nFILES\n- Index.html: Main page and page layouts.\n- Styles.html: Responsive visual styles.\n- Scripts.html: Search, category filters, article rendering, and data handling.\n- Code.gs: Google Apps Script backend.\n\nGOOGLE SHEETS DATABASE\nTab name: Knowledge Base Entries\nThe website reads these exact eight headers (do not add or rename columns):\n1. Issue Number\n2. Categories\n3. Issue Description\n4. Symptoms\n5. Root Cause Analysis\n6. Resolution Procedures\n7. Helpful Tools or Resources\n8. Comments\n\nThe public website does not receive the Comments field. Keep the source spreadsheet private.\n\nSETUP\n1. In Code.gs, set CONFIG.SPREADSHEET_ID to the ID from the Google Sheets URL. It is not the Apps Script Web App URL.\n2. Keep CONFIG.SHEET_NAME as Knowledge Base Entries.\n3. Save Index.html, Styles.html, Scripts.html, and Code.gs in the same Apps Script project.\n4. Deploy as a Web app and test while signed out or in a private browser window.\n5. Run clearKnowledgeCache() after sheet changes if you need the public cache refreshed at once.\n\nThe website preserves the seven category names in the frontend. No sample AWS records are fabricated.\n'''
(p/'README.txt').write_text(readme)
