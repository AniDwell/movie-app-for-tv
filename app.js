const STORAGE_KEYS = {
  EXTENSIONS: "streamshell_extensions_v1",
  ACTIVE_EXT: "streamshell_active_ext_v1",
  PROXY: "streamshell_proxy_v1"
};

// Built-in demo extension using legal, CORS-friendly public HLS & MP4 streams
const DEFAULT_EXTENSION = {
  id: "open-cinema-demo",
  name: "Open Cinema (Demo)",
  version: "1.0.0",
  type: "catalog",
  description: "Built-in demo provider with public Blender Foundation & Mux test streams.",
  items: [
    {
      id: "big-buck-bunny",
      title: "Big Buck Bunny",
      year: "2008",
      type: "Movie",
      poster: "https://upload.wikimedia.org/wikipedia/commons/c/c5/Big_buck_bunny_poster_big.jpg",
      description: "A large and lovable rabbit deals with three tiny bullies in an open-source animated short.",
      episodes: [
        {
          title: "Full Movie (HLS Adaptive)",
          streams: [
            { label: "HLS Stream", url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8" },
            { label: "MP4 720p", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4" }
          ]
        }
      ]
    },
    {
      id: "sintel",
      title: "Sintel",
      year: "2010",
      type: "Movie",
      poster: "https://upload.wikimedia.org/wikipedia/commons/8/8f/Sintel_poster.jpg",
      description: "A lonely young woman searches for a baby dragon she once rescued and named Scales.",
      episodes: [
        {
          title: "Full Movie",
          streams: [
            { label: "MP4 Direct", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4" }
          ]
        }
      ]
    },
    {
      id: "tears-of-steel",
      title: "Tears of Steel",
      year: "2012",
      type: "Movie",
      poster: "https://upload.wikimedia.org/wikipedia/commons/b/b3/Tears_of_Steel_poster.jpg",
      description: "In an apocalyptic Amsterdam, warriors and scientists gather to stage a crucial event from the past.",
      episodes: [
        {
          title: "Full Movie",
          streams: [
            { label: "MP4 Direct", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4" }
          ]
        }
      ]
    }
  ]
};

const state = {
  extensions: [],
  activeId: null,
  proxyUrl: localStorage.getItem(STORAGE_KEYS.PROXY) || "",
  hlsInstance: null
};

// --- Helpers ---
function showToast(message) {
  const container = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function saveState() {
  localStorage.setItem(STORAGE_KEYS.EXTENSIONS, JSON.stringify(state.extensions));
  if (state.activeId) localStorage.setItem(STORAGE_KEYS.ACTIVE_EXT, state.activeId);
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEYS.EXTENSIONS);
  state.extensions = saved ? JSON.parse(saved) : [DEFAULT_EXTENSION];
  const savedActive = localStorage.getItem(STORAGE_KEYS.ACTIVE_EXT);
  state.activeId = state.extensions.some(e => e.id === savedActive)
    ? savedActive
    : (state.extensions[0]?.id || null);
}

function getActiveExtension() {
  return state.extensions.find(e => e.id === state.activeId) || null;
}

// Helper exposed to JS module extensions so they can optionally route through the user's CORS proxy
async function proxiedFetch(url, options = {}) {
  const target = state.proxyUrl ? `${state.proxyUrl}${encodeURIComponent(url)}` : url;
  return fetch(target, options);
}

// --- Extension Execution Adapter (CloudStream-style lifecycle) ---
async function resolveProvider(ext) {
  if (ext.type === "module" && ext.url) {
    const mod = await import(ext.url);
    return mod.default;
  }

  // Default JSON catalog adapter
  return {
    getMainPage: async () => ext.items || [],
    search: async (query) => {
      const q = query.toLowerCase();
      return (ext.items || []).filter(item =>
        item.title.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q)
      );
    },
    load: async (id) => (ext.items || []).find(item => item.id === id)
  };
}

// --- UI Rendering ---
function renderProviderSelect() {
  const select = document.getElementById("active-provider");
  select.innerHTML = "";
  state.extensions.forEach(ext => {
    const opt = document.createElement("option");
    opt.value = ext.id;
    opt.textContent = ext.name;
    opt.selected = ext.id === state.activeId;
    select.appendChild(opt);
  });
}

function renderCatalog(containerId, items) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";

  if (!items || items.length === 0) {
    container.innerHTML = `<div class="empty-state">No titles found.</div>`;
    return;
  }

  items.forEach(item => {
    const card = document.createElement("article");
    card.className = "media-card";
    card.innerHTML = `
      <img class="media-poster" src="${item.poster || ""}" alt="${item.title}" loading="lazy" />
      <div class="media-meta">
        <div class="media-title">${item.title}</div>
        <div class="media-sub">${item.year || ""} ${item.type ? "• " + item.type : ""}</div>
      </div>
    `;
    card.addEventListener("click", () => openDetails(item.id));
    container.appendChild(card);
  });
}

async function loadHomeCatalog() {
  const ext = getActiveExtension();
  const container = document.getElementById("home-catalog");
  if (!ext) {
    container.innerHTML = `<div class="empty-state">No extension installed. Add one in Extensions.</div>`;
    return;
  }

  container.innerHTML = `<div class="empty-state">Loading catalog...</div>`;
  try {
    const provider = await resolveProvider(ext);
    const items = await provider.getMainPage({ fetch: proxiedFetch });
    renderCatalog("home-catalog", items);
  } catch (err) {
    container.innerHTML = `<div class="empty-state">Failed to load extension: ${err.message}</div>`;
  }
}

function renderExtensionsList() {
  const list = document.getElementById("extensions-list");
  list.innerHTML = "";

  state.extensions.forEach(ext => {
    const row = document.createElement("div");
    row.className = "ext-item";
    row.innerHTML = `
      <div>
        <strong>${ext.name}</strong> <span class="badge">v${ext.version || "1.0"}</span>
        <p class="muted" style="font-size:0.85rem;margin-top:4px;">${ext.description || ext.url || "Local provider"}</p>
      </div>
      <div class="ext-actions">
        <button class="btn-secondary use-ext">${ext.id === state.activeId ? "Active" : "Select"}</button>
        <button class="btn-danger remove-ext">Remove</button>
      </div>
    `;

    row.querySelector(".use-ext").addEventListener("click", () => {
      state.activeId = ext.id;
      saveState();
      renderProviderSelect();
      renderExtensionsList();
      loadHomeCatalog();
      showToast(`Switched to ${ext.name}`);
    });

    row.querySelector(".remove-ext").addEventListener("click", () => {
      state.extensions = state.extensions.filter(e => e.id !== ext.id);
      if (state.activeId === ext.id) {
        state.activeId = state.extensions[0]?.id || null;
      }
      saveState();
      renderProviderSelect();
      renderExtensionsList();
      loadHomeCatalog();
      showToast(`Removed ${ext.name}`);
    });

    list.appendChild(row);
  });
}

// --- Details & Video Player ---
async function openDetails(itemId) {
  const ext = getActiveExtension();
  if (!ext) return;

  try {
    const provider = await resolveProvider(ext);
    const details = await provider.load(itemId, { fetch: proxiedFetch });
    if (!details) return;

    document.getElementById("detail-poster").src = details.poster || "";
    document.getElementById("detail-type").textContent = details.type || "Media";
    document.getElementById("detail-title").textContent = details.title;
    document.getElementById("detail-desc").textContent = details.description || "";

    const epContainer = document.getElementById("detail-episodes");
    epContainer.innerHTML = "";

    (details.episodes || []).forEach((ep, idx) => {
      const btn = document.createElement("button");
      btn.className = "episode-btn";
      btn.innerHTML = `<span>${ep.title || "Episode " + (idx + 1)}</span><span class="badge">Play</span>`;
      btn.addEventListener("click", () => {
        closeModal("details-modal");
        openPlayer(`${details.title} — ${ep.title}`, ep.streams || []);
      });
      epContainer.appendChild(btn);
    });

    openModal("details-modal");
  } catch (err) {
    showToast(`Error loading details: ${err.message}`);
  }
}

function loadStreamUrl(url) {
  const video = document.getElementById("video-player");

  if (state.hlsInstance) {
    state.hlsInstance.destroy();
    state.hlsInstance = null;
  }

  if (url.includes(".m3u8") && window.Hls && Hls.isSupported()) {
    state.hlsInstance = new Hls();
    state.hlsInstance.loadSource(url);
    state.hlsInstance.attachMedia(video);
    state.hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
  } else {
    video.src = url;
    video.play().catch(() => {});
  }
}

function openPlayer(title, streams) {
  if (!streams.length) {
    showToast("No playable streams returned by extension.");
    return;
  }

  document.getElementById("player-title").textContent = title;
  const selector = document.getElementById("stream-selector");
  selector.innerHTML = "";

  streams.forEach((s, i) => {
    const opt = document.createElement("option");
    opt.value = s.url;
    opt.textContent = s.label || `Source ${i + 1}`;
    selector.appendChild(opt);
  });

  selector.onchange = () => loadStreamUrl(selector.value);
  openModal("player-modal");
  loadStreamUrl(streams[0].url);
}

function stopPlayer() {
  const video = document.getElementById("video-player");
  video.pause();
  video.removeAttribute("src");
  video.load();
  if (state.hlsInstance) {
    state.hlsInstance.destroy();
    state.hlsInstance = null;
  }
}

// --- Modal & Navigation Controls ---
function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
  if (id === "player-modal") stopPlayer();
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(`view-${viewName}`).classList.add("active");

  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  const titles = { home: "Home", search: "Search", extensions: "Extensions", settings: "Settings" };
  document.getElementById("page-title").textContent = titles[viewName] || "StreamShell";
}

// --- Event Wiring ---
document.querySelectorAll(".nav-item").forEach(btn => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

document.querySelectorAll("[data-close]").forEach(btn => {
  btn.addEventListener("click", () => closeModal(btn.dataset.close));
});

document.getElementById("active-provider").addEventListener("change", (e) => {
  state.activeId = e.target.value;
  saveState();
  renderExtensionsList();
  loadHomeCatalog();
});

document.getElementById("search-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const query = document.getElementById("search-input").value.trim();
  const ext = getActiveExtension();
  if (!query || !ext) return;

  try {
    const provider = await resolveProvider(ext);
    const results = await provider.search(query, { fetch: proxiedFetch });
    renderCatalog("search-results", results);
  } catch (err) {
    showToast(`Search failed: ${err.message}`);
  }
});

document.getElementById("open-add-ext").addEventListener("click", () => openModal("add-ext-modal"));

document.getElementById("add-ext-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = document.getElementById("ext-url-input").value.trim();
  if (!url) return;

  try {
    if (url.endsWith(".js")) {
      const mod = await import(url);
      const meta = mod.default?.meta;
      if (!meta?.id || !meta?.name) throw new Error("JS module missing default.meta { id, name }");
      state.extensions.push({ ...meta, type: "module", url });
    } else {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = await res.json();
      if (!manifest.id || !manifest.name) throw new Error("Manifest missing id or name");
      state.extensions.push({ ...manifest, type: "catalog", url });
    }

    saveState();
    renderProviderSelect();
    renderExtensionsList();
    closeModal("add-ext-modal");
    document.getElementById("ext-url-input").value = "";
    showToast("Extension installed");
  } catch (err) {
    showToast(`Install failed: ${err.message}`);
  }
});

document.getElementById("save-proxy").addEventListener("click", () => {
  state.proxyUrl = document.getElementById("proxy-input").value.trim();
  localStorage.setItem(STORAGE_KEYS.PROXY, state.proxyUrl);
  showToast("Proxy URL saved");
});

document.getElementById("reset-storage").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEYS.EXTENSIONS);
  localStorage.removeItem(STORAGE_KEYS.ACTIVE_EXT);
  loadState();
  renderProviderSelect();
  renderExtensionsList();
  loadHomeCatalog();
  showToast("App data reset");
});

// --- Init ---
loadState();
document.getElementById("proxy-input").value = state.proxyUrl;
renderProviderSelect();
renderExtensionsList();
loadHomeCatalog();
