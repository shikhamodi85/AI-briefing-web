const DATA_URL = "./data/briefings.json";

const STORAGE_KEY = "ai-briefing-web/v1";

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw
    ? safeJsonParse(raw, {})
    : { persona: "delivery", category: "All", bookmarks: {}, ratings: {}, read: {} };
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function scoreForPersona(article, persona) {
  const scores = (article && article.scores) || {};
  if (persona === "marketing") return scores.marketing || 0;
  return scores.delivery || 0;
}

function getKey(article) {
  return article.url || String(article.id);
}

function ensureStateDefaults(state) {
  return {
    persona: state.persona || "delivery",
    category: state.category || "All",
    bookmarks: state.bookmarks || {},
    ratings: state.ratings || {},
    read: state.read || {},
    hideRead: Boolean(state.hideRead),
    onlyBookmarked: Boolean(state.onlyBookmarked),
    onlyRated: Boolean(state.onlyRated),
    sort: state.sort || "recent",
    query: state.query || "",
  };
}

function setPersonaUI(state) {
  const deliveryBtn = document.getElementById("persona-delivery");
  const marketingBtn = document.getElementById("persona-marketing");
  const isMarketing = state.persona === "marketing";
  deliveryBtn.classList.toggle("is-active", !isMarketing);
  marketingBtn.classList.toggle("is-active", isMarketing);
  deliveryBtn.setAttribute("aria-selected", String(!isMarketing));
  marketingBtn.setAttribute("aria-selected", String(isMarketing));
  document.getElementById("feed-title").textContent = isMarketing ? "B2B Marketing AI" : "Latest";
  document.getElementById("subtitle").textContent = isMarketing
    ? "Signals for B2B growth, ABM, martech, and measurement"
    : "Signals for delivery, enterprise adoption, and frontier research";
}

function renderChips(categories, state) {
  const root = document.getElementById("category-chips");
  root.innerHTML = "";
  const all = ["All", ...categories];
  all.forEach((name) => {
    const btn = document.createElement("button");
    btn.className = "chip" + (state.category === name ? " is-active" : "");
    btn.type = "button";
    btn.textContent = name;
    btn.addEventListener("click", () => {
      state.category = name;
      saveState(state);
      render(state);
    });
    root.appendChild(btn);
  });
}

let payload = null;
let state = ensureStateDefaults(loadState());
let selected = null;

function applyFilters(articles) {
  const q = state.query.trim().toLowerCase();
  return articles.filter((a) => {
    const key = getKey(a);
    const bookmarked = Boolean(state.bookmarks[key]);
    const rating = state.ratings[key] || 0;
    const read = Boolean(state.read[key]);
    const personaScore = scoreForPersona(a, state.persona);

    if (state.persona === "marketing" && (a.category?.name || a.category?.name) !== "B2B Marketing AI") {
      // Marketing persona is opt-in to that lane; still allow viewing All via category filter.
      if (state.category === "All") return false;
    }

    if (state.category !== "All" && (a.category?.name || "") !== state.category) return false;
    if (state.onlyBookmarked && !bookmarked) return false;
    if (state.onlyRated && rating <= 0) return false;
    if (state.hideRead && read) return false;

    if (!q) return true;
    const hay = [
      a.title,
      a.source?.name,
      a.category?.name,
      a.summary?.what_is_it,
      a.summary?.why_groundbreaking,
      a.summary?.strategic_implication,
      String(personaScore),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

function sortArticles(articles) {
  const sort = state.sort;
  const persona = state.persona;
  const scored = (a) => scoreForPersona(a, persona);
  const rated = (a) => state.ratings[getKey(a)] || 0;
  if (sort === "score") return [...articles].sort((a, b) => scored(b) - scored(a));
  if (sort === "rated") return [...articles].sort((a, b) => rated(b) - rated(a));
  return [...articles].sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")));
}

function renderStars(article) {
  const key = getKey(article);
  const rating = state.ratings[key] || 0;
  const items = [];
  for (let i = 1; i <= 5; i++) {
    const on = i <= rating;
    items.push(
      `<button class="star ${on ? "is-on" : ""}" data-action="rate" data-value="${i}" title="Rate ${i}">
        ${on ? "★" : "☆"}
      </button>`
    );
  }
  return `<div class="stars" data-key="${escapeHtml(key)}">${items.join("")}</div>`;
}

function renderCard(article) {
  const key = getKey(article);
  const bookmarked = Boolean(state.bookmarks[key]);
  const score = scoreForPersona(article, state.persona);
  const published = formatDate(article.published_at);
  const bullets = article.summary
    ? [
        article.summary.what_is_it,
        article.summary.why_groundbreaking,
        article.summary.strategic_implication,
      ]
    : [article.content_excerpt].filter(Boolean);
  const pills = [
    `<span class="pill">${escapeHtml(article.category?.name || "Uncategorized")}</span>`,
    `<span class="pill">${escapeHtml(article.source?.name || "Source")}</span>`,
  ].join("");

  return `
    <article class="card" data-key="${escapeHtml(key)}" data-action="open">
      <div class="card-head">
        <div>
          <div class="source">${escapeHtml(article.source?.name || "Source")}</div>
          <div class="meta-row">${escapeHtml([article.category?.name, published].filter(Boolean).join(" / "))}</div>
        </div>
        <div style="display:flex; gap:10px; align-items:center;">
          <div class="score" title="Persona usefulness score">${score}/100</div>
          <button class="bookmark ${bookmarked ? "is-on" : ""}" data-action="bookmark" title="Bookmark">
            ${bookmarked ? "Saved" : "Save"}
          </button>
        </div>
      </div>
      <div class="title">${escapeHtml(article.title)}</div>
      <div class="bullets">
        ${bullets
          .slice(0, 3)
          .map((b, i) => `<div>${escapeHtml(`${i + 1}. ${b || ""}`)}</div>`)
          .join("")}
      </div>
      <div class="pill-row">${pills}</div>
      <div style="margin-top:12px; display:flex; justify-content:flex-end;">
        ${renderStars(article)}
      </div>
    </article>
  `;
}

function openDrawer(article) {
  selected = article;
  const drawer = document.getElementById("drawer");
  drawer.classList.add("is-open");
  drawer.setAttribute("aria-hidden", "false");
  const key = getKey(article);
  const score = scoreForPersona(article, state.persona);
  const published = formatDate(article.published_at);
  const rating = state.ratings[key] || 0;
  const bookmarked = Boolean(state.bookmarks[key]);
  const read = Boolean(state.read[key]);

  const tags = (article.tags || []).slice(0, 12).map((t) => `<span class="pill">${escapeHtml(t)}</span>`).join("");
  const body = `
    <div class="drawer-title">${escapeHtml(article.title)}</div>
    <div class="drawer-meta">${escapeHtml([article.source?.name, article.category?.name, published].filter(Boolean).join(" / "))}</div>
    <div class="drawer-section">
      <div class="drawer-label">Usefulness Score</div>
      <div class="drawer-text">${score}/100 for ${state.persona === "marketing" ? "B2B Marketing" : "Delivery Director"} persona</div>
    </div>
    <div class="drawer-section">
      <div class="drawer-label">Your Signals</div>
      <div class="drawer-text">Rating: ${rating || "Not rated"} / Bookmark: ${bookmarked ? "Saved" : "No"} / Read: ${read ? "Yes" : "No"}</div>
    </div>
    <div class="drawer-section">
      <div class="drawer-label">Briefing</div>
      <div class="drawer-text">${escapeHtml(article.summary?.what_is_it || "")}</div>
      <div class="drawer-text">${escapeHtml(article.summary?.why_groundbreaking || "")}</div>
      <div class="drawer-text">${escapeHtml(article.summary?.strategic_implication || "")}</div>
    </div>
    <div class="drawer-section">
      <div class="drawer-label">Excerpt</div>
      <div class="drawer-text">${escapeHtml(article.content_excerpt || "")}</div>
    </div>
    <div class="drawer-section">
      <div class="drawer-label">Tags</div>
      <div class="drawer-tags">${tags || "<span class='pill'>None</span>"}</div>
    </div>
  `;
  document.getElementById("drawer-body").innerHTML = body;
  document.getElementById("drawer-open").onclick = () => window.open(article.url, "_blank", "noreferrer");
  document.getElementById("drawer-mark-read").onclick = () => {
    state.read[key] = true;
    saveState(state);
    render(state);
    openDrawer(article);
  };
}

function closeDrawer() {
  const drawer = document.getElementById("drawer");
  drawer.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
  selected = null;
}

function wireGlobalHandlers() {
  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  document.getElementById("refresh").addEventListener("click", () => location.reload());

  document.getElementById("persona-delivery").addEventListener("click", () => {
    state.persona = "delivery";
    saveState(state);
    setPersonaUI(state);
    render(state);
  });
  document.getElementById("persona-marketing").addEventListener("click", () => {
    state.persona = "marketing";
    saveState(state);
    setPersonaUI(state);
    render(state);
  });

  document.getElementById("only-bookmarked").addEventListener("change", (e) => {
    state.onlyBookmarked = e.target.checked;
    saveState(state);
    render(state);
  });
  document.getElementById("only-rated").addEventListener("change", (e) => {
    state.onlyRated = e.target.checked;
    saveState(state);
    render(state);
  });
  document.getElementById("hide-read").addEventListener("change", (e) => {
    state.hideRead = e.target.checked;
    saveState(state);
    render(state);
  });
  document.getElementById("sort").addEventListener("change", (e) => {
    state.sort = e.target.value;
    saveState(state);
    render(state);
  });

  const search = document.getElementById("search");
  search.value = state.query || "";
  search.addEventListener("input", (e) => {
    state.query = e.target.value;
    saveState(state);
    render(state);
  });
}

function render(nextState) {
  if (!payload) return;
  state = ensureStateDefaults(nextState);
  setPersonaUI(state);

  document.getElementById("only-bookmarked").checked = Boolean(state.onlyBookmarked);
  document.getElementById("only-rated").checked = Boolean(state.onlyRated);
  document.getElementById("hide-read").checked = Boolean(state.hideRead);
  document.getElementById("sort").value = state.sort || "recent";

  const categories = Array.from(
    new Set((payload.articles || []).map((a) => a.category?.name).filter(Boolean))
  ).sort();
  renderChips(categories, state);

  const filtered = sortArticles(applyFilters(payload.articles || []));
  document.getElementById("feed-count").textContent = `${filtered.length} items`;
  document.getElementById("feed").innerHTML = filtered.map(renderCard).join("");

  document.getElementById("data-meta").textContent = `Generated: ${formatDate(payload.generated_at)}\nArticles: ${
    payload.article_count || (payload.articles || []).length
  }`;

  document.querySelectorAll(".card").forEach((card) => {
    card.addEventListener("click", (e) => {
      const action = e.target?.dataset?.action;
      const key = card.dataset.key;
      const article = (payload.articles || []).find((a) => getKey(a) === key);
      if (!article) return;

      if (action === "bookmark") {
        state.bookmarks[key] = !state.bookmarks[key];
        saveState(state);
        render(state);
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (action === "rate") {
        const value = Number(e.target.dataset.value || "0");
        const current = state.ratings[key] || 0;
        state.ratings[key] = value === current ? 0 : value;
        saveState(state);
        render(state);
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      openDrawer(article);
    });
  });
}

async function boot() {
  wireGlobalHandlers();
  try {
    const response = await fetch(DATA_URL, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    payload = await response.json();
    state = ensureStateDefaults(loadState());
    render(state);
  } catch (err) {
    document.getElementById("data-meta").textContent = `Failed to load ${DATA_URL}: ${String(err)}`;
  }
}

boot();

