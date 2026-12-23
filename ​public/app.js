'use strict';

const ICON_PLAY =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><polygon points="7,5 19,12 7,19"></polygon></svg>';
const ICON_PAUSE =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="5" width="4" height="14"></rect><rect x="14" y="5" width="4" height="14"></rect></svg>';
const ICON_VOL =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7"></path></svg>';
const ICON_MUTE =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

const state = {
  items: [],
  genres: [],
  watchlist: new Set(),
  progress: {},
  tab: 'all',
  genre: 'all',
  query: '',
  heroItem: null,
  activeItem: null,
  activeEpisodeId: 'main',
  detailItem: null,
  pendingConfirm: null,
  lastSavedAt: 0,
  toastTimer: null,
};

const els = {
  navTabs: document.getElementById('navTabs'),
  searchInput: document.getElementById('searchInput'),
  openAddModalBtn: document.getElementById('openAddModalBtn'),
  hero: document.getElementById('hero'),
  heroEyebrow: document.getElementById('heroEyebrow'),
  heroTitle: document.getElementById('heroTitle'),
  heroMeta: document.getElementById('heroMeta'),
  heroSynopsis: document.getElementById('heroSynopsis'),
  heroMark: document.getElementById('heroMark'),
  heroWatchBtn: document.getElementById('heroWatchBtn'),
  heroListBtn: document.getElementById('heroListBtn'),
  heroDetailsBtn: document.getElementById('heroDetailsBtn'),
  genreBar: document.getElementById('genreBar'),
  catalogCount: document.getElementById('catalogCount'),
  catalogGrid: document.getElementById('catalogGrid'),
  emptyState: document.getElementById('emptyState'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  // Player
  playerModal: document.getElementById('playerModal'),
  closePlayerBtn: document.getElementById('closePlayerBtn'),
  videoStage: document.getElementById('videoStage'),
  videoEl: document.getElementById('videoEl'),
  playerTitle: document.getElementById('playerTitle'),
  playerSub: document.getElementById('playerSub'),
  playerError: document.getElementById('playerError'),
  playerErrorText: document.getElementById('playerErrorText'),
  btnPlay: document.getElementById('btnPlay'),
  btnBack10: document.getElementById('btnBack10'),
  btnFwd10: document.getElementById('btnFwd10'),
  btnMute: document.getElementById('btnMute'),
  volumeRange: document.getElementById('volumeRange'),
  speedSelect: document.getElementById('speedSelect'),
  seekTrack: document.getElementById('seekTrack'),
  seekFill: document.getElementById('seekFill'),
  seekThumb: document.getElementById('seekThumb'),
  timeCurrent: document.getElementById('timeCurrent'),
  timeDuration: document.getElementById('timeDuration'),
  btnRestart: document.getElementById('btnRestart'),
  btnPlayerList: document.getElementById('btnPlayerList'),
  btnFullscreen: document.getElementById('btnFullscreen'),
  playerSynopsis: document.getElementById('playerSynopsis'),
  episodeSection: document.getElementById('episodeSection'),
  episodeList: document.getElementById('episodeList'),
  // Detail
  detailModal: document.getElementById('detailModal'),
  closeDetailBtn: document.getElementById('closeDetailBtn'),
  detailTitle: document.getElementById('detailTitle'),
  detailMeta: document.getElementById('detailMeta'),
  detailSynopsis: document.getElementById('detailSynopsis'),
  detailWatchBtn: document.getElementById('detailWatchBtn'),
  detailListBtn: document.getElementById('detailListBtn'),
  detailDeleteBtn: document.getElementById('detailDeleteBtn'),
  detailEpisodes: document.getElementById('detailEpisodes'),
  detailEpisodeList: document.getElementById('detailEpisodeList'),
  // Add
  addModal: document.getElementById('addModal'),
  closeAddBtn: document.getElementById('closeAddBtn'),
  cancelAddBtn: document.getElementById('cancelAddBtn'),
  addForm: document.getElementById('addForm'),
  mediaSelect: document.getElementById('mediaSelect'),
  localFileInput: document.getElementById('localFileInput'),
  addError: document.getElementById('addError'),
  // Confirm
  confirmModal: document.getElementById('confirmModal'),
  confirmTitle: document.getElementById('confirmTitle'),
  confirmText: document.getElementById('confirmText'),
  confirmCancelBtn: document.getElementById('confirmCancelBtn'),
  confirmOkBtn: document.getElementById('confirmOkBtn'),
  toast: document.getElementById('toast'),
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(value) {
  if (!value) return '';
  try {
    const parsed = new URL(value, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2600);
}

function syncBodyScroll() {
  const anyOpen =
    !els.playerModal.classList.contains('hidden') ||
    !els.detailModal.classList.contains('hidden') ||
    !els.addModal.classList.contains('hidden') ||
    !els.confirmModal.classList.contains('hidden');
  document.body.classList.toggle('modal-open', anyOpen);
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function loadData() {
  const params = new URLSearchParams();
  if (state.query) params.set('q', state.query);
  if (state.tab === 'movie' || state.tab === 'series') params.set('type', state.tab);
  if (state.genre !== 'all') params.set('genre', state.genre);

  const [catalogData, libraryData] = await Promise.all([
    apiFetch(`/api/catalog?${params.toString()}`),
    apiFetch('/api/library'),
  ]);

  state.items = catalogData.items || [];
  state.genres = catalogData.genres || [];
  state.watchlist = new Set(libraryData.watchlist || []);
  state.progress = libraryData.progress || {};

  renderGenres();
  renderCatalog();
}

function getFilteredItems() {
  if (state.tab === 'watchlist') {
    return state.items.filter((item) => state.watchlist.has(item.id));
  }
  if (state.tab === 'continue') {
    return state.items
      .filter((item) => getLatestProgress(item)?.currentTime > 0 && !getLatestProgress(item)?.completed)
      .sort((a, b) => (getLatestProgress(b)?.updatedAt || 0) - (getLatestProgress(a)?.updatedAt || 0));
  }
  return state.items;
}

function getLatestProgress(item) {
  if (item.type === 'series' && Array.isArray(item.episodes) && item.episodes.length) {
    let latest = null;
    for (const ep of item.episodes) {
      const entry = state.progress[`${item.id}::${ep.id}`];
      if (entry && (!latest || entry.updatedAt > latest.updatedAt)) {
        latest = entry;
      }
    }
    return latest;
  }
  return state.progress[`${item.id}::main`] || null;
}

function getProgressPercent(entry) {
  if (!entry || !entry.duration) return 0;
  return Math.max(0, Math.min(100, Math.round((entry.currentTime / entry.duration) * 100)));
}

function renderGenres() {
  const buttons = ['all', ...state.genres].map((genre) => {
    const active = state.genre === genre ? 'active' : '';
    const label = genre === 'all' ? 'All Genres' : genre;
    return `<button class="genre-pill ${active}" data-genre="${escapeHtml(genre)}" type="button">${escapeHtml(label)}</button>`;
  });
  els.genreBar.innerHTML = buttons.join('');
}

function renderHero(items) {
  const featured = items[0] || state.items[0] || null;
  state.heroItem = featured;
  if (!featured) {
    els.hero.classList.add('hidden');
    return;
  }
  els.hero.classList.remove('hidden');
  const inList = state.watchlist.has(featured.id);
  const progress = getLatestProgress(featured);
  const pct = getProgressPercent(progress);

  els.heroEyebrow.textContent = featured.type === 'series' ? 'FEATURED SERIES' : 'FEATURED MOVIE';
  els.heroTitle.textContent = featured.title;
  els.heroMeta.innerHTML = [
    featured.year,
    featured.rating,
    featured.duration,
    (featured.genres || []).join(' / '),
  ]
    .filter(Boolean)
    .map((part) => `<span>${escapeHtml(part)}</span>`)
    .join('<span>•</span>');
  els.heroSynopsis.textContent = featured.synopsis || '';
  els.heroMark.textContent = String(featured.year || '01').slice(-2);
  els.heroWatchBtn.lastElementChild.textContent =
    pct > 0 && pct < 95 ? `Resume (${pct}%)` : 'Play';
  els.heroListBtn.textContent = inList ? 'In My List' : '+ My List';
}

function renderCatalog() {
  const list = getFilteredItems();
  renderHero(list);
  els.catalogCount.textContent = `${list.length} title${list.length === 1 ? '' : 's'}`;

  if (list.length === 0) {
    els.catalogGrid.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    return;
  }
  els.emptyState.classList.add('hidden');

  els.catalogGrid.innerHTML = list
    .map((item, idx) => {
      const inList = state.watchlist.has(item.id);
      const progress = getLatestProgress(item);
      const pct = getProgressPercent(progress);
      const poster = safeUrl(item.posterUrl);
      const num = String(idx + 1).padStart(2, '0');
      const posterHtml = poster
        ? `<img src="${escapeHtml(poster)}" alt="${escapeHtml(item.title)}" loading="lazy" />`
        : `<div class="poster-fallback"><span class="poster-index">${num}</span></div>`;

      return `
        <article class="card" data-id="${escapeHtml(item.id)}">
          <div class="card-poster" data-action="play" data-id="${escapeHtml(item.id)}">
            <span class="type-badge">${escapeHtml(item.type)}</span>
            ${posterHtml}
            ${pct > 0 ? `<div class="progress-strip"><span style="width:${pct}%"></span></div>` : ''}
          </div>
          <div class="card-body">
            <h3 class="card-title" data-action="details" data-id="${escapeHtml(item.id)}">${escapeHtml(item.title)}</h3>
            <div class="card-meta">${escapeHtml(item.year)} • ${escapeHtml(item.duration)} • ${escapeHtml((item.genres || []).slice(0, 2).join(', '))}</div>
            <div class="card-actions">
              <button class="btn btn-primary btn-xs" data-action="play" data-id="${escapeHtml(item.id)}" type="button">${pct > 0 && pct < 95 ? 'Resume' : 'Play'}</button>
              <button class="btn btn-ghost btn-xs" data-action="toggle-list" data-id="${escapeHtml(item.id)}" type="button">${inList ? 'Saved' : '+ List'}</button>
              <button class="btn btn-ghost btn-xs" data-action="details" data-id="${escapeHtml(item.id)}" type="button">Info</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  els.catalogGrid.querySelectorAll('.card-poster img').forEach((img) => {
    img.addEventListener('error', () => {
      img.remove();
    });
  });
}

async function toggleWatchlist(itemId) {
  try {
    if (state.watchlist.has(itemId)) {
      const data = await apiFetch(`/api/library/watchlist/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
      });
      state.watchlist = new Set(data.watchlist);
      showToast('Removed from My List');
    } else {
      const data = await apiFetch('/api/library/watchlist', {
        method: 'POST',
        body: JSON.stringify({ itemId }),
      });
      state.watchlist = new Set(data.watchlist);
      showToast('Added to My List');
    }
    renderCatalog();
    if (state.activeItem?.id === itemId) {
      els.btnPlayerList.textContent = state.watchlist.has(itemId) ? 'In My List' : '+ My List';
    }
    if (state.detailItem?.id === itemId) {
      els.detailListBtn.textContent = state.watchlist.has(itemId) ? 'In My List' : '+ My List';
    }
  } catch (err) {
    showToast(err.message);
  }
}

async function savePlaybackProgress(force = false) {
  if (!state.activeItem) return;
  const now = Date.now();
  if (!force && now - state.lastSavedAt < 5000) return;

  const currentTime = els.videoEl.currentTime;
  const duration = els.videoEl.duration;
  if (!Number.isFinite(currentTime) || !Number.isFinite(duration) || duration <= 0) return;

  state.lastSavedAt = now;
  try {
    const data = await apiFetch('/api/library/progress', {
      method: 'POST',
      body: JSON.stringify({
        itemId: state.activeItem.id,
        episodeId: state.activeEpisodeId,
        currentTime,
        duration,
      }),
    });
    state.progress[data.key] = data.entry;
  } catch {
    // Ignore transient progress save errors during playback
  }
}

function updatePlayButton() {
  els.btnPlay.innerHTML = els.videoEl.paused ? ICON_PLAY : ICON_PAUSE;
}

function updateMuteButton() {
  els.btnMute.innerHTML = els.videoEl.muted || els.videoEl.volume === 0 ? ICON_MUTE : ICON_VOL;
}

function updateSeekUi() {
  const cur = els.videoEl.currentTime || 0;
  const dur = els.videoEl.duration || 0;
  const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
  els.seekFill.style.width = `${pct}%`;
  els.seekThumb.style.left = `${pct}%`;
  els.timeCurrent.textContent = formatTime(cur);
  els.timeDuration.textContent = formatTime(dur);
}

function renderEpisodeButtons(container, item, activeEpId, onSelect) {
  if (item.type !== 'series' || !Array.isArray(item.episodes) || item.episodes.length === 0) {
    container.innerHTML = '';
    return false;
  }
  container.innerHTML = item.episodes
    .map((ep) => {
      const prog = state.progress[`${item.id}::${ep.id}`];
      const pct = getProgressPercent(prog);
      const isActive = ep.id === activeEpId ? 'active' : '';
      return `
        <button class="episode-item ${isActive}" data-ep="${escapeHtml(ep.id)}" type="button">
          <div>
            <strong>${escapeHtml(ep.number)}. ${escapeHtml(ep.title)}</strong>
            <div class="episode-meta">${escapeHtml(ep.duration || '')}${pct > 0 ? ` • ${pct}% watched` : ''}</div>
          </div>
          <span class="episode-meta">Play</span>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('[data-ep]').forEach((btn) => {
    btn.addEventListener('click', () => onSelect(btn.dataset.ep));
  });
  return true;
}

function openPlayer(itemId, episodeId = '') {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) return;

  closeDetailModal();

  let epId = 'main';
  let subText = `${item.year} • ${item.duration}`;
  if (item.type === 'series' && Array.isArray(item.episodes) && item.episodes.length > 0) {
    const chosen =
      (episodeId && item.episodes.find((ep) => ep.id === episodeId)) ||
      (() => {
        const latest = getLatestProgress(item);
        return (latest && item.episodes.find((ep) => ep.id === latest.episodeId)) || item.episodes[0];
      })();
    epId = chosen.id;
    subText = `Episode ${chosen.number}: ${chosen.title} • ${chosen.duration || item.duration}`;
  }

  state.activeItem = item;
  state.activeEpisodeId = epId;
  state.lastSavedAt = 0;

  els.playerTitle.textContent = item.title;
  els.playerSub.textContent = subText;
  els.playerSynopsis.textContent = item.synopsis || '';
  els.btnPlayerList.textContent = state.watchlist.has(item.id) ? 'In My List' : '+ My List';
  els.playerError.classList.add('hidden');

  const hasEpisodes = renderEpisodeButtons(els.episodeList, item, epId, (nextEpId) => {
    savePlaybackProgress(true);
    openPlayer(item.id, nextEpId);
  });
  els.episodeSection.classList.toggle('hidden', !hasEpisodes);

  const src =
    item.type === 'series'
      ? `/api/stream/${encodeURIComponent(item.id)}?ep=${encodeURIComponent(epId)}`
      : `/api/stream/${encodeURIComponent(item.id)}`;

  const saved = state.progress[`${item.id}::${epId}`];
  const resumeAt = saved && !saved.completed && saved.currentTime > 3 ? saved.currentTime : 0;

  els.videoEl.src = src;
  els.videoEl.playbackRate = Number(els.speedSelect.value) || 1;
  els.videoEl.onloadedmetadata = () => {
    if (resumeAt > 0 && resumeAt < els.videoEl.duration - 2) {
      els.videoEl.currentTime = resumeAt;
      showToast(`Resumed at ${formatTime(resumeAt)}`);
    }
    updateSeekUi();
    els.videoEl.play().catch(() => updatePlayButton());
  };

  els.playerModal.classList.remove('hidden');
  updatePlayButton();
  updateMuteButton();
  syncBodyScroll();
}

async function closePlayer() {
  await savePlaybackProgress(true);
  els.videoEl.pause();
  els.videoEl.removeAttribute('src');
  els.videoEl.load();
  state.activeItem = null;
  els.playerModal.classList.add('hidden');
  syncBodyScroll();
  renderCatalog();
}

function openDetailModal(itemId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) return;
  state.detailItem = item;
  els.detailTitle.textContent = item.title;
  els.detailMeta.textContent = `${item.type.toUpperCase()} • ${item.year} • ${item.rating} • ${item.duration} • ${(item.genres || []).join(', ')}`;
  els.detailSynopsis.textContent = item.synopsis || '';
  els.detailListBtn.textContent = state.watchlist.has(item.id) ? 'In My List' : '+ My List';

  const hasEpisodes = renderEpisodeButtons(els.detailEpisodeList, item, '', (epId) => {
    openPlayer(item.id, epId);
  });
  els.detailEpisodes.classList.toggle('hidden', !hasEpisodes);

  els.detailModal.classList.remove('hidden');
  syncBodyScroll();
}

function closeDetailModal() {
  state.detailItem = null;
  els.detailModal.classList.add('hidden');
  syncBodyScroll();
}

async function openAddModal() {
  els.addError.classList.add('hidden');
  els.addForm.reset();
  try {
    const data = await apiFetch('/api/media');
    const files = data.files || [];
    els.mediaSelect.innerHTML =
      files.length > 0
        ? ['<option value="">Select detected file...</option>', ...files.map((f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`)].join('')
        : '<option value="">No video files found in /media</option>';
  } catch {
    els.mediaSelect.innerHTML = '<option value="">Could not scan /media</option>';
  }
  els.addModal.classList.remove('hidden');
  syncBodyScroll();
}

function closeAddModal() {
  els.addModal.classList.add('hidden');
  syncBodyScroll();
}

function openConfirm(title, message, onConfirm) {
  els.confirmTitle.textContent = title;
  els.confirmText.textContent = message;
  state.pendingConfirm = onConfirm;
  els.confirmModal.classList.remove('hidden');
  syncBodyScroll();
}

function closeConfirm() {
  state.pendingConfirm = null;
  els.confirmModal.classList.add('hidden');
  syncBodyScroll();
}

function seekFromClientX(clientX) {
  const rect = els.seekTrack.getBoundingClientRect();
  if (!rect.width || !Number.isFinite(els.videoEl.duration)) return;
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  els.videoEl.currentTime = ratio * els.videoEl.duration;
  updateSeekUi();
}

function bindEvents() {
  els.navTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    state.tab = btn.dataset.tab;
    els.navTabs.querySelectorAll('.nav-tab').forEach((tab) => tab.classList.remove('active'));
    btn.classList.add('active');
    loadData().catch((err) => showToast(err.message));
  });

  let searchTimer;
  els.searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = els.searchInput.value.trim();
      loadData().catch((err) => showToast(err.message));
    }, 200);
  });

  els.genreBar.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-genre]');
    if (!pill) return;
    state.genre = pill.dataset.genre;
    loadData().catch((err) => showToast(err.message));
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    state.tab = 'all';
    state.genre = 'all';
    state.query = '';
    els.searchInput.value = '';
    els.navTabs.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.tab === 'all');
    });
    loadData().catch((err) => showToast(err.message));
  });

  els.heroWatchBtn.addEventListener('click', () => {
    if (state.heroItem) openPlayer(state.heroItem.id);
  });
  els.heroListBtn.addEventListener('click', () => {
    if (state.heroItem) toggleWatchlist(state.heroItem.id);
  });
  els.heroDetailsBtn.addEventListener('click', () => {
    if (state.heroItem) openDetailModal(state.heroItem.id);
  });

  els.catalogGrid.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'play') openPlayer(id);
    if (action === 'details') openDetailModal(id);
    if (action === 'toggle-list') toggleWatchlist(id);
  });

  // Player controls
  els.closePlayerBtn.addEventListener('click', closePlayer);
  els.btnPlay.addEventListener('click', () => {
    if (els.videoEl.paused) els.videoEl.play().catch(() => {});
    else els.videoEl.pause();
  });
  els.btnBack10.addEventListener('click', () => {
    els.videoEl.currentTime = Math.max(0, (els.videoEl.currentTime || 0) - 10);
  });
  els.btnFwd10.addEventListener('click', () => {
    if (!Number.isFinite(els.videoEl.duration)) return;
    els.videoEl.currentTime = Math.min(els.videoEl.duration, (els.videoEl.currentTime || 0) + 10);
  });
  els.btnMute.addEventListener('click', () => {
    els.videoEl.muted = !els.videoEl.muted;
    updateMuteButton();
  });
  els.volumeRange.addEventListener('input', () => {
    els.videoEl.volume = Number(els.volumeRange.value);
    els.videoEl.muted = els.videoEl.volume === 0;
    updateMuteButton();
  });
  els.speedSelect.addEventListener('change', () => {
    els.videoEl.playbackRate = Number(els.speedSelect.value) || 1;
  });
  els.btnRestart.addEventListener('click', () => {
    els.videoEl.currentTime = 0;
    els.videoEl.play().catch(() => {});
  });
  els.btnPlayerList.addEventListener('click', () => {
    if (state.activeItem) toggleWatchlist(state.activeItem.id);
  });
  els.btnFullscreen.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else els.videoStage.requestFullscreen?.();
  });

  let seeking = false;
  els.seekTrack.addEventListener('pointerdown', (e) => {
    seeking = true;
    seekFromClientX(e.clientX);
  });
  window.addEventListener('pointermove', (e) => {
    if (seeking) seekFromClientX(e.clientX);
  });
  window.addEventListener('pointerup', () => {
    if (seeking) {
      seeking = false;
      savePlaybackProgress(true);
    }
  });

  els.videoEl.addEventListener('play', updatePlayButton);
  els.videoEl.addEventListener('pause', () => {
    updatePlayButton();
    savePlaybackProgress(true);
  });
  els.videoEl.addEventListener('timeupdate', () => {
    updateSeekUi();
    savePlaybackProgress(false);
  });
  els.videoEl.addEventListener('ended', () => {
    updatePlayButton();
    savePlaybackProgress(true);
  });
  els.videoEl.addEventListener('error', () => {
    const src = els.videoEl.currentSrc;
    els.playerError.classList.remove('hidden');
    els.playerErrorText.textContent = src
      ? 'Could not load video. Add the matching .mp4/.webm file inside /media or attach a direct stream URL.'
      : 'No video source found.';
  });

  // Detail modal
  els.closeDetailBtn.addEventListener('click', closeDetailModal);
  els.detailWatchBtn.addEventListener('click', () => {
    if (state.detailItem) openPlayer(state.detailItem.id);
  });
  els.detailListBtn.addEventListener('click', () => {
    if (state.detailItem) toggleWatchlist(state.detailItem.id);
  });
  els.detailDeleteBtn.addEventListener('click', () => {
    if (!state.detailItem) return;
    const item = state.detailItem;
    openConfirm('Delete Title', `Remove "${item.title}" from the catalog?`, async () => {
      try {
        await apiFetch(`/api/catalog/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        closeConfirm();
        closeDetailModal();
        showToast('Title deleted');
        await loadData();
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  // Add modal
  els.openAddModalBtn.addEventListener('click', openAddModal);
  els.closeAddBtn.addEventListener('click', closeAddModal);
  els.cancelAddBtn.addEventListener('click', closeAddModal);
  els.mediaSelect.addEventListener('change', () => {
    if (els.mediaSelect.value) els.localFileInput.value = els.mediaSelect.value;
  });
  els.addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.addError.classList.add('hidden');
    const fd = new FormData(els.addForm);
    const payload = {
      title: String(fd.get('title') || '').trim(),
      type: String(fd.get('type') || 'movie'),
      year: Number(fd.get('year')) || 2026,
      duration: String(fd.get('duration') || '').trim(),
      genres: String(fd.get('genres') || '').trim(),
      synopsis: String(fd.get('synopsis') || '').trim(),
      localFile: String(fd.get('localFile') || '').trim(),
      streamUrl: String(fd.get('streamUrl') || '').trim(),
      posterUrl: String(fd.get('posterUrl') || '').trim(),
    };
    try {
      await apiFetch('/api/catalog', { method: 'POST', body: JSON.stringify(payload) });
      closeAddModal();
      showToast('Title added');
      await loadData();
    } catch (err) {
      els.addError.textContent = err.message;
      els.addError.classList.remove('hidden');
    }
  });

  // Confirm modal
  els.confirmCancelBtn.addEventListener('click', closeConfirm);
  els.confirmOkBtn.addEventListener('click', () => {
    if (typeof state.pendingConfirm === 'function') state.pendingConfirm();
  });

  // Backdrop click close
  [
    [els.playerModal, closePlayer],
    [els.detailModal, closeDetailModal],
    [els.addModal, closeAddModal],
    [els.confirmModal, closeConfirm],
  ].forEach(([backdrop, handler]) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) handler();
    });
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.confirmModal.classList.contains('hidden')) return closeConfirm();
      if (!els.addModal.classList.contains('hidden')) return closeAddModal();
      if (!els.detailModal.classList.contains('hidden')) return closeDetailModal();
      if (!els.playerModal.classList.contains('hidden')) return closePlayer();
    }
    if (els.playerModal.classList.contains('hidden')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (e.key === ' ' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (els.videoEl.paused) els.videoEl.play().catch(() => {});
      else els.videoEl.pause();
    } else if (e.key === 'ArrowLeft') {
      els.videoEl.currentTime = Math.max(0, (els.videoEl.currentTime || 0) - 10);
    } else if (e.key === 'ArrowRight' && Number.isFinite(els.videoEl.duration)) {
      els.videoEl.currentTime = Math.min(els.videoEl.duration, (els.videoEl.currentTime || 0) + 10);
    } else if (e.key.toLowerCase() === 'm') {
      els.videoEl.muted = !els.videoEl.muted;
      updateMuteButton();
    } else if (e.key.toLowerCase() === 'f') {
      if (document.fullscreenElement) document.exitFullscreen();
      else els.videoStage.requestFullscreen?.();
    }
  });
}

bindEvents();
updatePlayButton();
updateMuteButton();
loadData().catch((err) => showToast(`Failed to load catalog: ${err.message}`));
