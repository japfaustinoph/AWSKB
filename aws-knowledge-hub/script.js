/*
  Add your deployed Google Apps Script web app URL below.
  Example: https://script.google.com/macros/s/DEPLOYMENT_ID/exec
*/
const API_URL = "https://script.google.com/macros/s/AKfycbwwlGSo8T_Y3yg_8ZFk8rwPZna-B68ZhSfNLzPC5xtyTamoY6YlPhNHIhBqwmKG8PwQ/exec";

const fields = [
  "Issue ID", "Category", "AWS Service", "Issue Title", "Issue Description",
  "Symptoms", "Root Cause Analysis", "Resolution Procedures",
  "Helpful Tools or Resources", "Keywords", "Comments", "Last Updated"
];

const state = { records: [], query: "", category: "All", sort: "recent", loading: true, error: "" };
const $ = (selector) => document.querySelector(selector);
const resultsList = $("#resultsList");
const searchInput = $("#searchInput");

function normalize(value) {
  return String(value ?? "").toLowerCase().trim();
}
function getValue(record, field) {
  return record[field] ?? record[field.replaceAll(" ", "_")] ?? "";
}
function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[char]);
}
function dateValue(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2300);
}
function filteredRecords() {
  const query = normalize(state.query);
  let list = state.records.filter(record => {
    const categoryMatch = state.category === "All" || normalize(getValue(record, "Category")) === normalize(state.category);
    const searchMatch = !query || fields.some(field => normalize(getValue(record, field)).includes(query));
    return categoryMatch && searchMatch;
  });
  if (state.sort === "title") list.sort((a,b) => String(getValue(a,"Issue Title")).localeCompare(String(getValue(b,"Issue Title"))));
  if (state.sort === "service") list.sort((a,b) => String(getValue(a,"AWS Service")).localeCompare(String(getValue(b,"AWS Service"))));
  if (state.sort === "recent") list.sort((a,b) => dateValue(getValue(b,"Last Updated")) - dateValue(getValue(a,"Last Updated")));
  return list;
}
function render() {
  if (state.loading) {
    resultsList.innerHTML = '<div class="loading-state"><span class="spinner"></span><p>Connecting to the knowledge base...</p></div>';
    return;
  }
  if (state.error) {
    resultsList.innerHTML = `<div class="error-state"><h3>We could not load the library.</h3><p>${safeText(state.error)}</p><p>Check the Apps Script URL and deployment access, then refresh this page.</p></div>`;
    return;
  }
  const list = filteredRecords();
  $("#resultsTitle").textContent = state.query || state.category !== "All" ? "Your search results." : "Knowledge, made findable.";
  $("#resultsSubtitle").textContent = state.query || state.category !== "All"
    ? "Matching guides from the AWS knowledge base."
    : "Search the library or choose a topic to get started.";
  $("#activeFilters").hidden = !(state.query || state.category !== "All");
  $("#activeFilterText").textContent = [state.query ? `Search: ${state.query}` : "", state.category !== "All" ? state.category : ""].filter(Boolean).join(" · ");
  $("#resultsFooter").hidden = list.length === 0;
  $("#resultCount").textContent = `${list.length} ${list.length === 1 ? "guide" : "guides"} found`;
  $("#allCount").textContent = `${state.records.length} ${state.records.length === 1 ? "guide" : "guides"}`;
  if (!list.length) {
    resultsList.innerHTML = `<div class="empty-state"><h3>${state.records.length ? "No matching guides yet." : "Your knowledge base is ready."}</h3><p>${state.records.length ? "Try another keyword or clear your filters." : "Connect your Google Sheet through the Apps Script API to display your AWS issue guides here."}</p></div>`;
    return;
  }
  resultsList.innerHTML = list.map((record,index) => `
    <button class="result-card" type="button" data-index="${index}" aria-label="Open ${safeText(getValue(record,"Issue Title"))}">
      <span>
        <span class="result-meta"><span class="pill">${safeText(getValue(record,"Category"))}</span><span>${safeText(getValue(record,"AWS Service"))}</span></span>
        <h3>${safeText(getValue(record,"Issue Title") || "Untitled issue")}</h3>
        <p>${safeText(getValue(record,"Issue Description")).slice(0,220)}${String(getValue(record,"Issue Description")).length > 220 ? "…" : ""}</p>
      </span>
      <span class="result-arrow" aria-hidden="true">→</span>
    </button>`).join("");
  [...resultsList.querySelectorAll(".result-card")].forEach((button, index) => {
    button.addEventListener("click", () => openDetails(list[index]));
  });
}
function openDetails(record) {
  $("#dialogCategory").textContent = `${getValue(record,"Category") || "AWS KNOWLEDGE"} · ${getValue(record,"AWS Service") || "AWS"}`;
  $("#dialogContent").innerHTML = `
    <h2 id="dialogTitle">${safeText(getValue(record,"Issue Title") || "Untitled issue")}</h2>
    ${fields.slice(4).map(field => {
      const value = getValue(record,field);
      if (!value) return "";
      return `<section class="detail-field"><h3>${safeText(field)}</h3><p>${safeText(value)}</p></section>`;
    }).join("")}
    ${getValue(record,"Issue ID") ? `<div class="detail-field"><h3>Issue ID</h3><p>${safeText(getValue(record,"Issue ID"))}</p></div>` : ""}`;
  $("#detailDialog").showModal();
}
async function loadRecords() {
  if (!API_URL) {
    state.loading = false;
    render();
    return;
  }

  const callbackName = "awsHubCallback";
  const script = document.createElement("script");

  window[callbackName] = function(payload) {
    state.loading = false;

    if (payload.error) {
      state.error = payload.error;
    } else {
      state.records = payload.records || [];
      state.error = "";
    }

    render();
    delete window[callbackName];
    script.remove();
  };

  script.onerror = function() {
    state.loading = false;
    state.error = "Unable to connect to Google Sheets.";
    render();
    delete window[callbackName];
    script.remove();
  };

  script.src = API_URL +
    "?callback=" + callbackName +
    "&_=" + Date.now();

  document.body.appendChild(script);
}


function mapSheetRow(row) {
  const description = safeText(row["Issue Description"]);

  const firstLine = description
    .split(/\n/)[0]
    .trim();

  const title = firstLine.length > 90
    ? firstLine.slice(0, 87) + "..."
    : firstLine;

  return {
    id: safeText(row["Issue Number"]),
    category: safeText(row["Categories"]),
    service: "AWS",
    title: title || "Untitled knowledge entry",
    description: description,
    symptoms: safeText(row["Symptoms"]),
    rootCause: safeText(row["Root Cause Analysis"]),
    resolution: safeText(row["Resolution Procedures"]),
    resources: safeText(row["Helpful Tools or Resources"]),
    keywords: "",
    updated: ""
  };
}



$("#searchForm").addEventListener("submit", event => { event.preventDefault(); state.query = searchInput.value; render(); $("#results").scrollIntoView({behavior:"smooth"}); });
searchInput.addEventListener("input", () => {
  state.query = searchInput.value;
  $("#clearSearch").hidden = !state.query;
  render();
});
$("#clearSearch").addEventListener("click", () => { searchInput.value = ""; state.query = ""; $("#clearSearch").hidden = true; searchInput.focus(); render(); });
document.querySelectorAll(".suggestion").forEach(button => button.addEventListener("click", () => {
  searchInput.value = button.dataset.query; state.query = button.dataset.query; $("#clearSearch").hidden = false; render(); $("#results").scrollIntoView({behavior:"smooth"});
}));
document.querySelectorAll(".category-card").forEach(button => button.addEventListener("click", () => {
  state.category = button.dataset.category;
  document.querySelectorAll(".category-card").forEach(card => card.classList.toggle("active", card === button));
  render();
  $("#results").scrollIntoView({behavior:"smooth"});
}));
$("#showAll").addEventListener("click", () => {
  state.category = "All"; state.query = ""; searchInput.value = ""; $("#clearSearch").hidden = true;
  document.querySelectorAll(".category-card").forEach(card => card.classList.toggle("active", card.dataset.category === "All"));
  render(); $("#results").scrollIntoView({behavior:"smooth"});
});
$("#sortSelect").addEventListener("change", event => { state.sort = event.target.value; render(); });
$("#resetFilters").addEventListener("click", () => $("#showAll").click());
$("#dialogClose").addEventListener("click", () => $("#detailDialog").close());
$("#detailDialog").addEventListener("click", event => { if (event.target === $("#detailDialog")) $("#detailDialog").close(); });
$("#backToTop").addEventListener("click", () => window.scrollTo({top:0,behavior:"smooth"}));
$("#year").textContent = new Date().getFullYear();
$("#menuToggle").addEventListener("click", () => {
  const nav = $(".topnav"); const open = nav.classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(open));
});
loadRecords();
