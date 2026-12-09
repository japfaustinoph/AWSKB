/*
 * Frontend controller for AWS Knowledge Hub.
 * Google Apps Script backend contract:
 *   getKnowledgeData() -> { success: true, entries: [...] }
 * Each entry uses the exact spreadsheet headers:
 * Issue Number, Categories, Issue Description, Symptoms,
 * Root Cause Analysis, Resolution Procedures,
 * Helpful Tools or Resources, Comments. Comments stay private.
 *
 * Until the backend is connected, the interface shows a clear empty state.
 */
(() => {
  "use strict";

  const API_URL = "https://script.google.com/macros/s/AKfycbxCGOhes40Ph2JQ2Ylm-EhUCD1w6aCuB5SzCbMNOzrzetLtlSIln-OwWROzSbg9cobY/exec";

  const CATEGORIES = [
    "Foundational IT",
    "Compute",
    "Storage and Data Management",
    "Networking",
    "Security and Compliance",
    "Monitoring and Reporting",
    "Automation and Optimization"
  ];

  const CATEGORY_ICONS = {
    "Foundational IT": "▤",
    "Compute": "▣",
    "Storage and Data Management": "▥",
    "Networking": "⌘",
    "Security and Compliance": "◈",
    "Monitoring and Reporting": "◷",
    "Automation and Optimization": "⌁"
  };

  const state = {
    entries: [],
    loaded: false,
    loadError: false,
    activeView: "home",
    lastResults: [],
    lastQuery: "",
    previousView: "home"
  };

  const $ = (id) => document.getElementById(id);
  const safeText = (value) => value == null ? "" : String(value).trim();
  const normalize = (value) => safeText(value).toLocaleLowerCase();
  const escapeHTML = (value) => safeText(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2400);
  }

  function setView(view) {
    document.querySelectorAll(".page-view").forEach(section => section.hidden = true);

    const viewMap = {
      home: ["homeView", "categorySection", "recentSection", "featureBand"],
      explore: ["exploreView"],
      search: ["searchView"],
      learn: ["learnView"],
      troubleshoot: ["troubleshootView"],
      article: ["articleView"],
      category: ["categoryView"],
      about: ["aboutView"]
    };
    (viewMap[view] || viewMap.home).forEach(id => $(id).hidden = false);
    state.activeView = view;
    document.querySelectorAll("[data-view]").forEach(button => {
      button.classList.toggle("active", button.dataset.view === view);
    });
    $("mobileNav").hidden = true;
    $("mobileMenuButton").setAttribute("aria-expanded", "false");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderCategories(targetId) {
    const target = $(targetId);
    target.innerHTML = CATEGORIES.map(category => {
      const count = state.entries.filter(e => e.categories.includes(category)).length;
      return `<button class="category-card" type="button" data-category="${escapeHTML(category)}">
        <span class="category-icon" aria-hidden="true">${CATEGORY_ICONS[category] || "◇"}</span>
        <span><span class="category-name">${escapeHTML(category)}</span>
        <span class="category-count">${count} ${count === 1 ? "entry" : "entries"}</span></span>
      </button>`;
    }).join("");
  }

  function populateFilters() {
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

  function renderEmpty(target, title, message) {
    $(target).innerHTML = `<div class="empty-state"><div class="empty-icon" aria-hidden="true">⌕</div><h3>${escapeHTML(title)}</h3><p>${escapeHTML(message)}</p></div>`;
  }

  function renderRecent() {
    const recent = [...state.entries].slice(0, 3);
    $("recentArticles").innerHTML = recent.length ? recent.map(articleCard).join("") :
      `<div class="state-card">No knowledge entries are available yet. Add entries to your Google Sheet to see them here.</div>`;
  }

  function searchEntries(query, category = "") {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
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

  function renderResults(targetId, metaId, results, query) {
    state.lastResults = results;
    $(metaId).textContent = `${results.length} ${results.length === 1 ? "result" : "results"}${query ? ` for “${query}”` : ""}`;
    $(targetId).innerHTML = results.length ? results.map(listItem).join("") :
      `<div class="empty-state"><div class="empty-icon" aria-hidden="true">⌕</div><h3>No matching topics found</h3><p>Try another keyword or remove some filters.</p></div>`;
  }

  function renderExplore() {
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

  function safeResourceLinks(raw) {
    const text = safeText(raw);
    if (!text) return "";
    const candidates = text.split(/\n|,\s*(?=https?:\/\/)/).map(s => s.trim()).filter(Boolean);
    return candidates.map(item => {
      const match = item.match(/https?:\/\/[^\s<>"']+/i);
      if (!match) return `<p>${escapeHTML(item)}</p>`;
      let url;
      try { url = new URL(match[0]); } catch (_) { return `<p>${escapeHTML(item)}</p>`; }
      if (!["http:", "https:"].includes(url.protocol)) return `<p>${escapeHTML(item)}</p>`;
      const label = item.replace(match[0], "").replace(/[-–:|]\s*$/, "").trim() || url.hostname;
      return `<p><a class="resource-link" href="${escapeHTML(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label || url.href)}</a></p>`;
    }).join("");
  }

  function renderPlainText(value) {
    const text = safeText(value);
    if (!text) return "";
    return text.split(/\n{2,}/).map(paragraph => `<p>${escapeHTML(paragraph).replace(/\n/g, "<br>")}</p>`).join("");
  }

  function renderArticle(entry) {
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

  function openCategory(category) {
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
    const titleLine = description.split(/\r?\n/)[0].trim();
    return {
      id: issueNumber,
      categories,
      categoryLabel: categories.join(" · ") || "Uncategorized",
      title: titleLine ? (titleLine.length > 96 ? titleLine.slice(0, 93) + "…" : titleLine) : `Issue #${issueNumber}` ,
      description,
      symptoms: safeText(row["Symptoms"]),
      rootCause: safeText(row["Root Cause Analysis"]),
      resolution: safeText(row["Resolution Procedures"]),
      resources: safeText(row["Helpful Tools or Resources"])
    };
  }

  function normalizePayload(payload) {
    const rows = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.entries) ? payload.entries : []);
    const seen = new Set();
    return rows.map(mapSheetRow).filter(entry => {
      if (!entry.id || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }

    function loadData() {
    $("recentArticles").innerHTML = `<div class="state-card"><span class="loader"></span><p>Loading knowledge...</p></div>`;
    if (!API_URL || API_URL.includes("PASTE_APPS_SCRIPT_WEB_APP_URL_HERE")) {
      state.loaded = true;
      state.entries = [];
      afterLoad();
      $("recentArticles").innerHTML = `<div class="state-card">The page is ready. Add your Apps Script Web App URL in assets/js/app.js to load your Google Sheet.</div>`;
      return;
    }

    const callbackName = "awsKnowledgeCallback_" + Date.now();
    const script = document.createElement("script");
    let finished = false;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      delete window[callbackName];
      if (script.parentNode) script.parentNode.removeChild(script);
      window.clearTimeout(timeoutId);
    };

    window[callbackName] = payload => {
      cleanup();
      console.log("[Knowledge Hub] API response:", payload);
      if (!payload || payload.success !== true) {
        const detail = payload && payload.error ? " Message: " + payload.error : "";
        showLoadError("The API answered, but not with success: true." + detail);
        return;
      }
      try {
        state.entries = normalizePayload(payload);
        state.loaded = true;
        state.loadError = false;
        afterLoad();
      } catch (error) {
        console.error("[Knowledge Hub] Display error:", error);
        showLoadError("The data loaded, but the page could not display it: " + error.message);
      }
    };

    script.onerror = () => {
      cleanup();
      console.error("[Knowledge Hub] The browser could not load the API URL.");
      showLoadError("The browser could not load the API URL. It may be blocked, wrong, or asking for a Google sign-in.");
    };

    const timeoutId = window.setTimeout(() => {
      cleanup();
      console.error("[Knowledge Hub] No response within 15 seconds.");
      showLoadError("No response from the API within 15 seconds.");
    }, 15000);

    script.src = API_URL + (API_URL.includes("?") ? "&" : "?") +
      "callback=" + encodeURIComponent(callbackName) + "&_=" + Date.now();
    document.head.appendChild(script);
  }

  function afterLoad() {
    renderCategories("categoryGrid");
    renderCategories("learnCategoryGrid");
    populateFilters();
    renderRecent();
    renderExplore();
    $("troubleResults").innerHTML = state.entries.length ? state.entries.map(listItem).join("") :
      `<div class="empty-state"><h3>No troubleshooting entries yet</h3><p>Connect your knowledge sheet to display troubleshooting guides.</p></div>`;
  }

  function showLoadError(reason) {
    state.loadError = true;
    const detail = reason ? `<p style="font-size:13px;opacity:.8">${escapeHTML(reason)}</p>` : "";
    ["recentArticles", "exploreResults", "searchResults", "troubleResults"].forEach(id => {
      if ($(id)) $(id).innerHTML = `<div class="error-state"><strong>Unable to load knowledge.</strong><p>Please try again in a moment.</p>${detail}<button type="button" id="retryLoad">Try again</button></div>`;
    });
  }

  function handleArticleActivation(event) {
    const item = event.target.closest("[data-article-id]");
    if (!item) return;
    const entry = state.entries.find(e => e.id === item.dataset.articleId);
    if (entry) renderArticle(entry);
  }

  document.addEventListener("click", event => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) {
      event.preventDefault();
      setView(viewButton.dataset.view);
      return;
    }
    const categoryButton = event.target.closest("[data-category]");
    if (categoryButton) {
      openCategory(categoryButton.dataset.category);
      return;
    }
    if (event.target.closest("#retryLoad")) loadData();
    handleArticleActivation(event);
  });

  document.addEventListener("keydown", event => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-article-id]")) {
      event.preventDefault();
      handleArticleActivation(event);
    }
  });

  $("mobileMenuButton").addEventListener("click", () => {
    const nav = $("mobileNav");
    nav.hidden = !nav.hidden;
    $("mobileMenuButton").setAttribute("aria-expanded", String(!nav.hidden));
  });

  $("heroSearchForm").addEventListener("submit", event => {
    event.preventDefault();
    $("pageSearchInput").value = $("heroSearchInput").value;
    runSearch($("heroSearchInput").value);
  });
  $("pageSearchForm").addEventListener("submit", event => {
    event.preventDefault();
    runSearch($("pageSearchInput").value);
  });
  $("troubleSearchForm").addEventListener("submit", event => {
    event.preventDefault();
    const query = $("troubleSearchInput").value;
    const results = searchEntries(query);
    renderResults("troubleResults", "troubleMeta", results, query);
  });
  $("categoryFilter").addEventListener("change", renderExplore);
  $("sortFilter").addEventListener("change", renderExplore);
  $("searchCategoryFilter").addEventListener("change", () => runSearch($("pageSearchInput").value));
  $("backToResults").addEventListener("click", () => setView(state.previousView || "explore"));
  $("backFromCategory").addEventListener("click", () => setView("explore"));

  // Initialize static category labels immediately, then load live records.
  renderCategories("categoryGrid");
  renderCategories("learnCategoryGrid");
  loadData();
})();
