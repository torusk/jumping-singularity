/**
 * JUMPING SINGULARITY — UI Controller (v1.1)
 * 検査カード / FAVお気に入り / テイスト変身チップ / 短縮URL / シェア / INDEX一覧 / 高度ルーラー
 */

const PUBLIC_BASE_URL = 'https://torusk.github.io/jumping-singularity';
const SHORT_URL_CACHE_KEY = 'js_short_url_cache_v1';
const FAVORITES_KEY = 'js_favorites_v1';

const REMIX_PRESETS = [
  { name: 'Signal Orange', hex: '#FF521B' },
  { name: 'Platinum White', hex: '#E8ECF2' },
  { name: 'Cobalt Blue', hex: '#3B6FE0' },
  { name: 'Mint Teal', hex: '#2EB89A' },
  { name: 'Rose Coral', hex: '#E25E8A' },
  { name: 'Carbon Black', hex: '#242933' },
];

const STYLE_PRESETS = [
  { id: 'original', label: 'そのまま', desc: '' },
  { id: 'pixel', label: 'ドット絵風', desc: 'レトロでかわいいドット絵（ピクセルアート）風' },
  { id: 'figure', label: '立体フィギュア', desc: 'ツヤ感のあるコレクタブル立体フィギュア風' },
  { id: 'illust', label: 'ゆるイラスト', desc: '手描き感のあるやさしいゆるイラスト風' },
  { id: 'pastel', label: 'パステル水彩', desc: 'ふんわり透明感のあるパステル水彩風' },
  { id: 'mecha', label: 'メカ強化', desc: '精密な近未来メカニカル・ハイディテール仕様' },
];

export class GalleryUI {
  constructor({ metadata, sound, callbacks }) {
    this.metadata = metadata;
    this.robots = metadata.robots;
    this.sound = sound;
    this.callbacks = callbacks;

    this.mode = 'helix';
    this.favOnly = false;
    this.colorFilter = 'all';
    this.searchQuery = '';
    this.sortBy = 'rank';

    this.favorites = this._loadFavorites();
    this.currentRobot = null;
    this.previewMode = 'square'; // 'square' | 'circle'
    this.selectedColor = null;
    this.selectedStyle = STYLE_PRESETS[0];
    this.shortUrlCache = this._loadShortUrlCache();
    this.shortUrlInFlight = new Map();
    this.currentShortUrl = '';

    this._cacheElements();
    this._buildRulerTicks();
    this._buildColorFilterChips();
    this._buildStyleChips();
    this._bindEvents();
    this._syncAudioButton();
    this._syncFavCounts();
    this.renderIndex();
  }

  _cacheElements() {
    this.body = document.body;
    this.loader = document.getElementById('loader');
    this.loaderBar = document.getElementById('loader-bar');
    this.loaderText = document.getElementById('loader-text');

    this.coordEl = document.getElementById('coord-telemetry');
    this.statusEl = document.getElementById('status-text');
    this.fovEl = document.getElementById('fov-readout');
    this.toastEl = document.getElementById('toast');

    this.btnDuel = document.getElementById('btn-duel');
    this.btnJump = document.getElementById('btn-random-jump');
    this.btnFav = document.getElementById('btn-fav-toggle');
    this.topFavCount = document.getElementById('top-fav-count');
    this.btnAudio = document.getElementById('btn-audio-toggle');
    this.btnInfo = document.getElementById('btn-info');

    this.modePillBtns = Array.from(document.querySelectorAll('[data-pill-mode]'));

    // 高度ルーラー
    this.ruler = document.getElementById('altitude-ruler');
    this.rulerTicks = document.getElementById('ruler-ticks');
    this.rulerMarker = document.getElementById('ruler-marker');
    this.rulerValue = document.getElementById('ruler-value');

    // 光学ターゲットブラケット
    this.bracket = document.getElementById('target-bracket');
    this.bracketLabel = document.getElementById('bracket-label');

    // 検査カード
    this.inspector = document.getElementById('inspector-card');
    this.inspId = document.getElementById('insp-id');
    this.inspRankBadge = document.getElementById('insp-rank-badge');
    this.inspFavBadge = document.getElementById('insp-fav-badge');
    this.inspFavBtn = document.getElementById('insp-fav');
    this.inspMeta = document.getElementById('insp-meta');
    this.inspChallengeLink = document.getElementById('insp-challenge-link');
    this.inspImgSquare = document.getElementById('insp-img-square');
    this.inspImgCircleLg = document.getElementById('insp-img-circle-lg');
    this.inspImgCircleMd = document.getElementById('insp-img-circle-md');
    this.inspImgCircleSm = document.getElementById('insp-img-circle-sm');
    this.inspPreviewSquare = document.getElementById('insp-preview-square');
    this.inspPreviewCircle = document.getElementById('insp-preview-circle');
    this.inspTabSquare = document.getElementById('insp-tab-square');
    this.inspTabCircle = document.getElementById('insp-tab-circle');
    this.inspSwatches = document.getElementById('insp-swatches');
    this.inspColorName = document.getElementById('insp-color-name');
    this.inspStyles = document.getElementById('insp-styles');
    this.inspStyleName = document.getElementById('insp-style-name');
    this.inspPrompt = document.getElementById('insp-prompt');
    this.inspCopy = document.getElementById('insp-copy');
    this.inspCopyMuse = document.getElementById('insp-copy-muse');
    this.inspCopyUrl = document.getElementById('insp-copy-url');
    this.inspCopyShare = document.getElementById('insp-copy-share');
    this.inspShortUrl = document.getElementById('insp-short-url');
    this.inspPrev = document.getElementById('insp-prev');
    this.inspNext = document.getElementById('insp-next');
    this.inspClose = document.getElementById('insp-close');

    // INDEX オーバーレイ
    this.indexOverlay = document.getElementById('index-overlay');
    this.indexCount = document.getElementById('index-count');
    this.indexGrid = document.getElementById('index-grid');
    this.indexFilterAll = document.getElementById('index-filter-all');
    this.indexFilterFav = document.getElementById('index-filter-fav');
    this.indexColorBar = document.getElementById('index-color-chips');
    this.indexSearch = document.getElementById('index-search');
    this.indexSort = document.getElementById('index-sort');

    // INFOモーダル
    this.infoModal = document.getElementById('info-modal');
    this.infoClose = document.getElementById('info-close');

    // DUEL HUD & 結果モーダル
    this.duelHud = document.getElementById('duel-hud');
    this.duelRound = document.getElementById('duel-round');
    this.duelStreak = document.getElementById('duel-streak');
    this.duelModeVersus = document.getElementById('duel-mode-versus');
    this.duelModeSurvival = document.getElementById('duel-mode-survival');
    this.duelSkip = document.getElementById('duel-skip');
    this.duelResultsBtn = document.getElementById('duel-results');
    this.duelExit = document.getElementById('duel-exit');
    this.duelWinnerBanner = document.getElementById('duel-winner-banner');
    this.duelWinnerText = document.getElementById('duel-winner-text');
    this.duelHoldRing = document.getElementById('duel-hold-ring');
    this.duelHoldArc = document.getElementById('duel-hold-arc');
    this.duelCardLeft = document.getElementById('duel-card-left');
    this.duelCardRight = document.getElementById('duel-card-right');
    this.duelSwatchLeft = document.getElementById('duel-swatch-left');
    this.duelSwatchRight = document.getElementById('duel-swatch-right');
    this.duelIdLeft = document.getElementById('duel-id-left');
    this.duelIdRight = document.getElementById('duel-id-right');
    this.duelFloorLeft = document.getElementById('duel-floor-left');
    this.duelFloorRight = document.getElementById('duel-floor-right');
    this.duelFavLeft = document.getElementById('duel-fav-left');
    this.duelFavRight = document.getElementById('duel-fav-right');
    this.duelPickLeft = document.getElementById('duel-pick-left');
    this.duelPickRight = document.getElementById('duel-pick-right');
    this.duelInspectLeft = document.getElementById('duel-inspect-left');
    this.duelInspectRight = document.getElementById('duel-inspect-right');
    this.duelResultModal = document.getElementById('duel-result-modal');
    this.duelResultSub = document.getElementById('duel-result-sub');
    this.duelResultClose = document.getElementById('duel-result-close');
    this.duelPodium = document.getElementById('duel-podium');
    this.duelContinue = document.getElementById('duel-continue');
    this.duelReturnTower = document.getElementById('duel-return-tower');

    // 背景巨大タイポ
    this.bgTypo = document.querySelector('.bg-typography');
  }

  _loadFavorites() {
    const set = new Set();
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.forEach((id) => {
            if (typeof id === 'string') set.add(id);
          });
        }
      }
    } catch {
      // ignore storage errors
    }
    return set;
  }

  _saveFavorites() {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify([...this.favorites]));
    } catch {
      // ignore storage errors
    }
  }

  getFavorites() {
    return new Set(this.favorites);
  }

  addFavorite(robotId, { silent = true } = {}) {
    if (!robotId || this.favorites.has(robotId)) return false;
    this.favorites.add(robotId);
    this._saveFavorites();
    this._syncFavCounts();
    this._syncInspectorFav();
    this._syncDuelFavButtons();
    this.callbacks.onFavoritesChange?.(this.getFavorites());
    if (this.favOnly) {
      this.callbacks.onFilterChange?.(this.getFilterPredicate());
    }
    this.renderIndex();
    if (!silent) {
      this.showToast(`#${robotId} を FAV ★ に保存しました`);
    }
    return true;
  }

  toggleFavorite(robotId) {
    if (!robotId) return;
    let added = false;
    if (this.favorites.has(robotId)) {
      this.favorites.delete(robotId);
      this.sound.playTick(0.85);
      this.showToast(`#${robotId} をお気に入りから解除しました`);
    } else {
      this.favorites.add(robotId);
      added = true;
      this.sound.playCopy();
      this.showToast(`#${robotId} を FAV ★ に保存しました`);
    }
    this._saveFavorites();
    this._syncFavCounts();
    this._syncInspectorFav();
    this._syncDuelFavButtons();
    this.callbacks.onFavoritesChange?.(this.getFavorites());
    if (this.favOnly) {
      this.callbacks.onFilterChange?.(this.getFilterPredicate());
    }
    this.renderIndex();
    return added;
  }

  _syncFavCounts() {
    const count = this.favorites.size;
    if (this.topFavCount) this.topFavCount.textContent = String(count);
    if (this.indexFilterFav) this.indexFilterFav.textContent = `FAV ★ (${count})`;
  }

  _syncInspectorFav() {
    const isFav = this.currentRobot ? this.favorites.has(this.currentRobot.id) : false;
    if (this.inspFavBadge) this.inspFavBadge.hidden = !isFav;
    if (this.inspFavBtn) {
      this.inspFavBtn.classList.toggle('is-active', isFav);
      this.inspFavBtn.setAttribute('aria-pressed', String(isFav));
      this.inspFavBtn.title = isFav ? 'お気に入り解除 (F)' : 'お気に入りに保存 (F)';
    }
  }

  showToast(message) {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 2200);
  }

  _buildRulerTicks() {
    if (!this.rulerTicks) return;
    const frag = document.createDocumentFragment();
    for (let i = 0; i <= 40; i++) {
      const tick = document.createElement('span');
      tick.className = 'ruler-tick';
      if (i % 10 === 0) tick.classList.add('is-major');
      else if (i % 5 === 0) tick.classList.add('is-mid');
      frag.appendChild(tick);
    }
    this.rulerTicks.appendChild(frag);
  }

  _buildColorFilterChips() {
    if (!this.indexColorBar) return;
    const frag = document.createDocumentFragment();

    const makeChip = (id, label, hex, count) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-filter-chip' + (id === 'all' ? ' is-active' : '');
      btn.dataset.colorFilter = id;
      if (hex) {
        const dot = document.createElement('span');
        dot.className = 'chip-dot';
        dot.style.backgroundColor = hex;
        btn.appendChild(dot);
      }
      const txt = document.createElement('span');
      txt.textContent = `${label} (${count})`;
      btn.appendChild(txt);
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.playTick(1.1);
        this.colorFilter = id;
        this._syncFilterControls();
        this.callbacks.onFilterChange?.(this.getFilterPredicate());
        this.renderIndex();
      });
      return btn;
    };

    frag.appendChild(makeChip('all', 'ALL', null, this.metadata.total));
    this.metadata.colorFamilies
      .filter((f) => f.count > 0)
      .forEach((f) => {
        frag.appendChild(makeChip(f.id, f.id.toUpperCase(), f.hex, f.count));
      });
    this.indexColorBar.appendChild(frag);
  }

  _buildStyleChips() {
    if (!this.inspStyles) return;
    this.inspStyles.innerHTML = '';
    STYLE_PRESETS.forEach((st) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'style-chip' + (st.id === this.selectedStyle.id ? ' is-active' : '');
      btn.dataset.styleId = st.id;
      btn.textContent = st.label;
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.playTick(1.08);
        this.selectedStyle = st;
        this.inspStyles.querySelectorAll('.style-chip').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        this._updatePrompt();
      });
      this.inspStyles.appendChild(btn);
    });
  }

  _bindEvents() {
    this.btnDuel?.addEventListener('click', () => {
      this.sound.unlock();
      this.callbacks.onDuelStart?.();
    });
    this.duelExit?.addEventListener('click', () => {
      this.sound.playTick(0.85);
      this.callbacks.onDuelExit?.();
    });
    this.duelSkip?.addEventListener('click', () => {
      this.callbacks.onDuelSkip?.();
    });
    this.duelResultsBtn?.addEventListener('click', () => {
      this.callbacks.onDuelResults?.();
    });
    this.duelModeVersus?.addEventListener('click', () => {
      this.callbacks.onDuelModeChange?.('versus');
    });
    this.duelModeSurvival?.addEventListener('click', () => {
      this.callbacks.onDuelModeChange?.('survival');
    });
    this.duelPickLeft?.addEventListener('click', () => this.callbacks.onDuelPick?.(0));
    this.duelPickRight?.addEventListener('click', () => this.callbacks.onDuelPick?.(1));
    this.duelFavLeft?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onDuelFavSide?.(0);
    });
    this.duelFavRight?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onDuelFavSide?.(1);
    });
    this.duelWinnerBanner?.addEventListener('click', () => {
      this.callbacks.onDuelInspectLastWinner?.();
    });
    this.duelInspectLeft?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onDuelInspectSide?.(0);
    });
    this.duelInspectRight?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onDuelInspectSide?.(1);
    });
    this.duelResultClose?.addEventListener('click', () => this.closeDuelResults());
    this.duelResultModal?.addEventListener('click', (ev) => {
      if (ev.target === this.duelResultModal) this.closeDuelResults();
    });
    this.duelContinue?.addEventListener('click', () => this.callbacks.onDuelContinue?.());
    this.duelReturnTower?.addEventListener('click', () => this.callbacks.onDuelReturnTower?.());

    this.btnJump?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playJump();
      this.callbacks.onRandomJump?.();
    });

    this.btnFav?.addEventListener('click', () => {
      this.sound.unlock();
      if (!this.favOnly && this.favorites.size === 0) {
        this.sound.playTick(0.9);
        this.showToast('ロボットを選んで ★ を押すとお気に入りに保存できます');
        return;
      }
      this.sound.playTick(this.favOnly ? 0.9 : 1.15);
      this.favOnly = !this.favOnly;
      this._syncFilterControls();
      this.callbacks.onFilterChange?.(this.getFilterPredicate());
      this.renderIndex();
    });

    this.btnAudio?.addEventListener('click', () => {
      this.sound.toggle();
      this._syncAudioButton();
    });

    this.btnInfo?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playTick(1.05);
      this.openInfo();
    });

    this.infoClose?.addEventListener('click', () => {
      this.sound.playTick(0.9);
      this.closeInfo();
    });

    this.infoModal?.addEventListener('click', (ev) => {
      if (ev.target === this.infoModal) {
        this.closeInfo();
      }
    });

    // 下部フロストピルバー
    this.modePillBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        const m = btn.dataset.pillMode;
        if (m && m !== this.mode) {
          this.callbacks.onModeChange?.(m);
        }
      });
    });

    // 高度ルーラー操作（クリック・ドラッグ）
    if (this.ruler) {
      let dragging = false;
      const updateFromEvent = (ev) => {
        const rect = this.ruler.getBoundingClientRect();
        const pad = 16;
        const rel = 1 - (ev.clientY - rect.top - pad) / Math.max(1, rect.height - pad * 2);
        const norm = Math.max(0, Math.min(1, rel));
        this.callbacks.onAltitudeChange?.(norm);
      };

      this.ruler.addEventListener('pointerdown', (ev) => {
        this.sound.unlock();
        this.sound.playTick(1.0);
        dragging = true;
        this.ruler.setPointerCapture(ev.pointerId);
        updateFromEvent(ev);
      });
      this.ruler.addEventListener('pointermove', (ev) => {
        if (!dragging) return;
        updateFromEvent(ev);
      });
      const end = (ev) => {
        if (!dragging) return;
        dragging = false;
        try {
          this.ruler.releasePointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
      };
      this.ruler.addEventListener('pointerup', end);
      this.ruler.addEventListener('pointercancel', end);
    }

    // 検査カード操作
    this.inspFavBtn?.addEventListener('click', () => {
      this.sound.unlock();
      if (this.currentRobot) {
        this.toggleFavorite(this.currentRobot.id);
      }
    });
    this.inspTabSquare?.addEventListener('click', () => {
      this.sound.playTick(1.05);
      this.setPreviewMode('square');
    });
    this.inspTabCircle?.addEventListener('click', () => {
      this.sound.playTick(1.15);
      this.setPreviewMode('circle');
    });
    this.inspClose?.addEventListener('click', () => {
      this.sound.playTick(0.85);
      this.callbacks.onCloseInspector?.();
    });
    this.inspPrev?.addEventListener('click', () => {
      this.sound.playTick(0.95);
      this.callbacks.onStepRobot?.(-1);
    });
    this.inspNext?.addEventListener('click', () => {
      this.sound.playTick(1.05);
      this.callbacks.onStepRobot?.(1);
    });

    this.inspCopyMuse?.addEventListener('click', () => {
      this.sound.unlock();
      if (!this.currentRobot) return;
      const msg = this._buildShortMuseMessage(this.currentRobot);
      this._copyText(msg, this.inspCopyMuse, 'COPIED ✓');
    });

    this.inspCopyUrl?.addEventListener('click', () => {
      this.sound.unlock();
      if (!this.currentRobot) return;
      const url = this._getBestUrl(this.currentRobot);
      this._copyText(url, this.inspCopyUrl, 'COPIED ✓');
    });

    this.inspCopyShare?.addEventListener('click', () => {
      this.sound.unlock();
      if (!this.currentRobot) return;
      const shareUrl = `${PUBLIC_BASE_URL}/?unit=${this.currentRobot.id}`;
      this._copyText(shareUrl, this.inspCopyShare, 'COPIED ✓');
    });

    this.inspCopy?.addEventListener('click', () => {
      this.sound.unlock();
      const text = this.inspPrompt?.value || '';
      this._copyText(text, this.inspCopy, 'COPIED ✓');
    });

    // INDEX フィルターバー
    this.indexFilterAll?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playTick(0.95);
      this.favOnly = false;
      this._syncFilterControls();
      this.callbacks.onFilterChange?.(this.getFilterPredicate());
      this.renderIndex();
    });
    this.indexFilterFav?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playTick(1.15);
      this.favOnly = true;
      this._syncFilterControls();
      this.callbacks.onFilterChange?.(this.getFilterPredicate());
      this.renderIndex();
    });
    this.indexSearch?.addEventListener('input', () => {
      this.searchQuery = this.indexSearch.value.trim().toLowerCase();
      this.renderIndex();
    });
    this.indexSort?.addEventListener('change', () => {
      this.sound.playTick(1.0);
      this.sortBy = this.indexSort.value;
      this.renderIndex();
    });
  }

  _syncAudioButton() {
    if (!this.btnAudio) return;
    const on = this.sound.isEnabled();
    this.btnAudio.classList.toggle('is-muted', !on);
    this.btnAudio.setAttribute('aria-pressed', String(on));
    const label = this.btnAudio.querySelector('.audio-label');
    if (label) label.textContent = on ? 'SFX ON' : 'SFX OFF';
  }

  _syncFilterControls() {
    this.btnFav?.classList.toggle('is-active', this.favOnly);
    this.indexFilterAll?.classList.toggle('is-active', !this.favOnly);
    this.indexFilterFav?.classList.toggle('is-active', this.favOnly);

    this.indexColorBar?.querySelectorAll('[data-color-filter]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.colorFilter === this.colorFilter);
    });
  }

  getFilterPredicate() {
    return (robot) => {
      if (this.favOnly && !this.favorites.has(robot.id)) return false;
      if (this.colorFilter !== 'all' && robot.color?.family !== this.colorFilter) return false;
      return true;
    };
  }

  setLoaderProgress(progress) {
    if (this.loaderBar) {
      this.loaderBar.style.width = `${Math.round(progress * 100)}%`;
    }
    if (this.loaderText) {
      this.loaderText.textContent = `LOADING ATLAS ${Math.round(progress * 100)}%`;
    }
  }

  hideLoader() {
    if (!this.loader) return;
    this.loader.classList.add('is-hidden');
    setTimeout(() => {
      this.loader.style.display = 'none';
    }, 450);
  }

  setMode(mode) {
    this.mode = mode;
    this.body.dataset.mode = mode;

    this.modePillBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.pillMode === mode);
    });

    if (this.indexOverlay) {
      this.indexOverlay.classList.toggle('is-open', mode === 'index');
    }

    this._updateStatusBar();
  }

  _updateStatusBar() {
    if (!this.statusEl) return;
    const activeCount = this.robots.filter(this.getFilterPredicate()).length;
    const scope = this.favOnly ? `FAV ${activeCount}` : `${activeCount} / ${this.metadata.total}`;
    const filterTag = this.colorFilter !== 'all' ? ` · ${this.colorFilter.toUpperCase()}` : '';
    this.statusEl.textContent = `SYSTEM ACTIVE: ${scope} UNITS${filterTag} // MODE: ${this.mode.toUpperCase()}`;
  }

  updateTelemetry(data) {
    if (this.coordEl) {
      const fx = data.camX.toFixed(1);
      const fy = data.camY.toFixed(1);
      const fz = data.camZ.toFixed(1);
      this.coordEl.textContent = `X: ${fx} / Y: ${fy} / Z: ${fz}`;
    }

    if (this.fovEl) {
      this.fovEl.textContent = `FOV ${Math.round(data.fov)}° // ZOOM ${data.zoomFactor.toFixed(1)}X`;
    }

    // 高度ルーラー
    if (this.rulerMarker && this.rulerValue) {
      const pct = Math.max(0, Math.min(100, data.altitude * 100));
      this.rulerMarker.style.bottom = `calc(${pct}% - 1px)`;
      const floorNum = Math.max(1, Math.min(this.metadata.total, Math.round(data.altitude * (this.metadata.total - 1)) + 1));
      this.rulerValue.textContent = `F-${String(floorNum).padStart(3, '0')}`;
    }

    // 光学ターゲットブラケット
    if (this.bracket) {
      if (data.duelActive) {
        const s = data.duelHoveredSide;
        const dRect = s >= 0 && data.duelRects ? data.duelRects[s] : null;
        const dIdx = s >= 0 && data.duelPair ? data.duelPair[s] : -1;
        if (dRect && dIdx >= 0) {
          const robot = this.robots[dIdx];
          const pad = 10;
          this.bracket.style.opacity = '1';
          this.bracket.style.transform = `translate3d(${dRect.x - pad}px, ${dRect.y - pad}px, 0)`;
          this.bracket.style.width = `${dRect.width + pad * 2}px`;
          this.bracket.style.height = `${dRect.height + pad * 2}px`;
          this.bracket.classList.add('is-locked');
          if (this.bracketLabel) {
            this.bracketLabel.textContent = `CLICK TO CHOOSE #${robot.id}`;
          }
        } else {
          this.bracket.style.opacity = '0';
        }
      } else {
        const rect = data.selectedRect || data.hoveredRect;
        const idx = data.selectedRect ? data.selectedIndex : data.hoveredIndex;
        if (rect && idx >= 0) {
          const robot = this.robots[idx];
          const isFav = this.favorites.has(robot.id);
          const floor = robot.floor ?? robot.index + 1;
          const rank = robot.rank ?? this.metadata.total - floor + 1;
          const pad = data.selectedRect ? 10 : 6;
          this.bracket.style.opacity = '1';
          this.bracket.style.transform = `translate3d(${rect.x - pad}px, ${rect.y - pad}px, 0)`;
          this.bracket.style.width = `${rect.width + pad * 2}px`;
          this.bracket.style.height = `${rect.height + pad * 2}px`;
          this.bracket.classList.toggle('is-locked', Boolean(data.selectedRect));
          if (this.bracketLabel) {
            this.bracketLabel.textContent = `UNIT #${robot.id}${isFav ? ' ★' : ''} · F-${floor} (RANK #${rank})`;
          }
        } else {
          this.bracket.style.opacity = '0';
        }
      }
    }

    // 背景巨大タイポグラフィの繊細なパララックス
    if (this.bgTypo && this.mode !== 'index') {
      const tx = Math.max(-28, Math.min(28, -data.camX * 0.65));
      const ty = Math.max(-18, Math.min(18, data.camY * 0.45));
      this.bgTypo.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    }

    this._updateStatusBar();
  }

  openInspector(robot) {
    if (!robot) {
      this.currentRobot = null;
      this.inspector?.classList.remove('is-open');
      this.body.classList.remove('has-inspector');
      return;
    }

    this.currentRobot = robot;
    this.inspector?.classList.add('is-open');
    this.body.classList.add('has-inspector');

    if (this.inspId) this.inspId.textContent = `UNIT #${robot.id}`;
    this._syncInspectorFav();
    const floor = robot.floor ?? robot.index + 1;
    const rank = robot.rank ?? this.metadata.total - floor + 1;
    if (this.inspRankBadge) {
      if (rank === 1) {
        this.inspRankBadge.hidden = false;
        this.inspRankBadge.textContent = 'CHAMPION 333F';
        this.inspRankBadge.classList.add('is-champion');
      } else if (rank <= 10) {
        this.inspRankBadge.hidden = false;
        this.inspRankBadge.textContent = `TOP ${rank}`;
        this.inspRankBadge.classList.remove('is-champion');
      } else {
        this.inspRankBadge.hidden = true;
      }
    }
    if (this.inspMeta) {
      const fam = (robot.color?.family || 'neutral').toUpperCase();
      this.inspMeta.textContent = `FLOOR ${floor} // RANK #${rank} // ${fam}`;
    }
    if (this.inspChallengeLink) {
      const params = new URLSearchParams({
        template: 'challenge-unit.yml',
        title: `Challenge UNIT #${robot.id}`,
        unit: robot.id,
      });
      this.inspChallengeLink.href = `https://github.com/torusk/jumping-singularity/issues/new?${params.toString()}`;
    }

    // チラつき防止：まずサムネイルを設定し、高画質JPGロード完了で差し替え
    const setImgs = (src) => {
      if (this.inspImgSquare) this.inspImgSquare.src = src;
      if (this.inspImgCircleLg) this.inspImgCircleLg.src = src;
      if (this.inspImgCircleMd) this.inspImgCircleMd.src = src;
      if (this.inspImgCircleSm) this.inspImgCircleSm.src = src;
    };
    setImgs(robot.thumb);
    const preload = new Image();
    preload.onload = () => {
      if (this.currentRobot?.id === robot.id) setImgs(robot.full);
    };
    preload.src = robot.full;

    // 短縮URLを即時反映 or バックグラウンド生成
    this._syncShortUrlForRobot(robot);

    // カラーチップ（先頭はオリジナルのまま）
    this._buildSwatches(robot);
    this.setPreviewMode(this.previewMode);
  }

  _loadShortUrlCache() {
    const map = new Map();
    try {
      const raw = localStorage.getItem(SHORT_URL_CACHE_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        Object.entries(obj).forEach(([k, v]) => {
          if (typeof v === 'string' && v.startsWith('http')) map.set(k, v);
        });
      }
    } catch {
      // ignore storage errors
    }
    return map;
  }

  _saveShortUrlCache() {
    try {
      const obj = Object.fromEntries(this.shortUrlCache.entries());
      localStorage.setItem(SHORT_URL_CACHE_KEY, JSON.stringify(obj));
    } catch {
      // ignore storage errors
    }
  }

  _getPublicFullUrl(robot) {
    return `${PUBLIC_BASE_URL}/${robot.full}`;
  }

  _getBestUrl(robot) {
    return this.shortUrlCache.get(robot.id) || this._getPublicFullUrl(robot);
  }

  async _ensureShortUrl(robot) {
    const fullUrl = this._getPublicFullUrl(robot);
    if (this.shortUrlCache.has(robot.id)) {
      return this.shortUrlCache.get(robot.id);
    }
    if (this.shortUrlInFlight.has(robot.id)) {
      return this.shortUrlInFlight.get(robot.id);
    }

    const promise = fetch(
      `https://is.gd/create.php?format=json&url=${encodeURIComponent(fullUrl)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const shortUrl = data && typeof data.shorturl === 'string' ? data.shorturl : null;
        if (shortUrl && shortUrl.startsWith('http')) {
          this.shortUrlCache.set(robot.id, shortUrl);
          this._saveShortUrlCache();
          return shortUrl;
        }
        return fullUrl;
      })
      .catch(() => fullUrl)
      .finally(() => {
        this.shortUrlInFlight.delete(robot.id);
      });

    this.shortUrlInFlight.set(robot.id, promise);
    return promise;
  }

  _syncShortUrlForRobot(robot) {
    const cached = this.shortUrlCache.get(robot.id);
    if (cached) {
      this.currentShortUrl = cached;
      if (this.inspShortUrl) this.inspShortUrl.textContent = cached;
      return;
    }

    const fallbackUrl = this._getPublicFullUrl(robot);
    this.currentShortUrl = fallbackUrl;
    if (this.inspShortUrl) this.inspShortUrl.textContent = '短縮URLを生成中...';

    this._ensureShortUrl(robot).then((resolvedUrl) => {
      if (this.currentRobot?.id !== robot.id) return;
      this.currentShortUrl = resolvedUrl;
      if (this.inspShortUrl) this.inspShortUrl.textContent = resolvedUrl;
      this._updatePrompt();
    });
  }

  _copyText(text, btnEl, copiedLabel) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => this._fallbackCopy(text));
    } else {
      this._fallbackCopy(text);
    }

    this.sound.playCopy();
    if (!btnEl) return;

    if (!btnEl.dataset.origHtml) {
      btnEl.dataset.origHtml = btnEl.innerHTML;
    }
    btnEl.textContent = copiedLabel;
    btnEl.classList.add('is-copied');
    clearTimeout(btnEl._copyTimer);
    btnEl._copyTimer = setTimeout(() => {
      if (btnEl.dataset.origHtml) btnEl.innerHTML = btnEl.dataset.origHtml;
      btnEl.classList.remove('is-copied');
    }, 1500);
  }

  _fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // ignore
    }
    ta.remove();
  }

  _buildSwatches(robot) {
    if (!this.inspSwatches) return;
    this.inspSwatches.innerHTML = '';

    const swatches = [];
    const seen = new Set();
    const add = (name, hex, isOriginal = false) => {
      const key = hex.toUpperCase();
      if (seen.has(key)) return;
      seen.add(key);
      swatches.push({ name, hex: key, isOriginal });
    };

    if (robot.color?.hex) add('オリジナル', robot.color.hex, true);
    (robot.color?.palette || []).forEach((h, i) => add(`Palette ${i + 1}`, h, false));
    REMIX_PRESETS.forEach((p) => add(p.name, p.hex, false));

    this.selectedColor = swatches[0] || { name: 'オリジナル', hex: '#FF521B', isOriginal: true };

    swatches.forEach((sw, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn' + (idx === 0 ? ' is-active' : '');
      btn.style.backgroundColor = sw.hex;
      btn.title = sw.isOriginal ? `オリジナル (${sw.hex})` : `${sw.name} (${sw.hex})`;
      btn.setAttribute('aria-label', `${sw.name} ${sw.hex}`);
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.playTick(1.1);
        this.selectedColor = sw;
        this.inspSwatches.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        this._updatePrompt();
      });
      this.inspSwatches.appendChild(btn);
    });

    this._updatePrompt();
  }

  _buildShortMuseMessage(robot) {
    const url = this._getBestUrl(robot);
    const parts = [];
    if (this.selectedStyle && this.selectedStyle.id !== 'original') {
      parts.push(this.selectedStyle.label);
    }
    if (this.selectedColor && !this.selectedColor.isOriginal) {
      parts.push(`${this.selectedColor.name}カラー`);
    }
    if (parts.length === 0) {
      return `${url} このリンクのアバターにして！`;
    }
    return `${url} このリンクのアバターにして！（${parts.join('・')}でアレンジ）`;
  }

  _updatePrompt() {
    if (!this.currentRobot || !this.inspPrompt || !this.selectedColor) return;
    const { name, hex, isOriginal } = this.selectedColor;
    const style = this.selectedStyle || STYLE_PRESETS[0];
    const id = this.currentRobot.id;
    const url = this._getBestUrl(this.currentRobot);

    if (this.inspColorName) {
      this.inspColorName.textContent = isOriginal ? `オリジナル · ${hex}` : `${name} · ${hex}`;
    }
    if (this.inspStyleName) {
      this.inspStyleName.textContent = style.label;
    }

    const lines = [`${url} このリンクのミニロボット（#${id}）をベースに、Museの丸アイコン用アバターにして！`];
    if (style.id !== 'original') {
      lines.push(`・テイスト：${style.desc}`);
    }
    if (!isOriginal) {
      lines.push(`・色アレンジ：${name}（${hex}）を基調に変更`);
    }
    lines.push('・背景：明るくクリーンな白背景、顔と表情が大きく映る構図');

    this.inspPrompt.value = lines.join('\n');
  }

  setPreviewMode(mode) {
    this.previewMode = mode;
    this.inspTabSquare?.classList.toggle('is-active', mode === 'square');
    this.inspTabCircle?.classList.toggle('is-active', mode === 'circle');
    if (this.inspPreviewSquare) this.inspPreviewSquare.hidden = mode !== 'square';
    if (this.inspPreviewCircle) this.inspPreviewCircle.hidden = mode !== 'circle';
  }

  renderIndex() {
    if (!this.indexGrid) return;

    const pred = this.getFilterPredicate();
    let list = this.robots.filter(pred);

    if (this.searchQuery) {
      list = list.filter((r) => {
        const hay = `${r.id} ${r.sourceId} ${r.color?.family || ''} ${r.color?.hex || ''}`.toLowerCase();
        return hay.includes(this.searchQuery);
      });
    }

    if (this.sortBy === 'rank') {
      list.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.index - b.index);
    } else if (this.sortBy === 'recommend') {
      list.sort((a, b) => Number(Boolean(b.pickup)) - Number(Boolean(a.pickup)) || a.index - b.index);
    } else if (this.sortBy === 'spectrum') {
      list.sort((a, b) => (a.color?.hue ?? 0) - (b.color?.hue ?? 0));
    } else if (this.sortBy === 'brightness') {
      list.sort((a, b) => (b.color?.brightness ?? 0) - (a.color?.brightness ?? 0));
    } else {
      list.sort((a, b) => a.index - b.index);
    }

    if (this.indexCount) {
      this.indexCount.textContent = `${list.length} UNITS`;
    }

    this.indexGrid.innerHTML = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'index-empty';
      empty.textContent = this.favOnly
        ? 'お気に入りがまだありません。気になるロボットを開いて ★ を押してね！'
        : '条件に一致するロボットが見つかりませんでした。';
      this.indexGrid.appendChild(empty);
      this._updateStatusBar();
      return;
    }

    const frag = document.createDocumentFragment();
    list.forEach((robot) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'index-card';
      card.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.playLockOn();
        this.callbacks.onIndexSelect?.(robot.index);
      });

      const imgWrap = document.createElement('div');
      imgWrap.className = 'index-card-img';
      const img = document.createElement('img');
      img.src = robot.thumb;
      img.alt = `UNIT #${robot.id}`;
      img.loading = 'lazy';
      img.decoding = 'async';
      imgWrap.appendChild(img);

      const floorBadge = document.createElement('span');
      floorBadge.className = 'index-floor-badge';
      floorBadge.textContent = `F${robot.floor ?? robot.index + 1}`;
      imgWrap.appendChild(floorBadge);

      if (this.favorites.has(robot.id)) {
        const badge = document.createElement('span');
        badge.className = 'index-pickup-dot';
        badge.title = 'FAV ★';
        imgWrap.appendChild(badge);
      }

      const meta = document.createElement('div');
      meta.className = 'index-card-meta';
      const idSpan = document.createElement('span');
      idSpan.className = 'index-card-id';
      idSpan.textContent = `#${robot.id}`;
      const swatch = document.createElement('span');
      swatch.className = 'index-card-swatch';
      swatch.style.backgroundColor = robot.color?.hex || '#CCCCCC';
      meta.appendChild(idSpan);
      meta.appendChild(swatch);

      card.appendChild(imgWrap);
      card.appendChild(meta);
      frag.appendChild(card);
    });

    this.indexGrid.appendChild(frag);
    this._updateStatusBar();
  }

  openInfo() {
    this.infoModal?.classList.add('is-open');
  }

  closeInfo() {
    this.infoModal?.classList.remove('is-open');
  }

  isInfoOpen() {
    return this.infoModal?.classList.contains('is-open') || false;
  }

  syncAudioState() {
    this._syncAudioButton();
  }

  /* ---------- DUEL UI Control ---------- */
  setDuelActive(active) {
    this.body.classList.toggle('is-duel', active);
    this.duelHud?.classList.toggle('is-active', active);
    if (!active) {
      clearTimeout(this._winnerBannerTimer);
      this.duelWinnerBanner?.classList.remove('is-visible');
      this.updateDuelHoldRing(null);
      this.setDuelHover(-1);
    }
  }

  updateDuelHoldRing(state) {
    if (!this.duelHoldRing || !this.duelHoldArc) return;
    if (!state || state.progress < 0.14) {
      this.duelHoldRing.classList.remove('is-visible');
      return;
    }
    const circ = 232.48;
    const norm = Math.min(1, (state.progress - 0.14) / 0.86);
    this.duelHoldRing.style.left = `${state.x}px`;
    this.duelHoldRing.style.top = `${state.y}px`;
    this.duelHoldArc.style.strokeDashoffset = `${circ * (1 - norm)}`;
    this.duelHoldRing.classList.add('is-visible');
  }

  _syncDuelFavButtons() {
    if (this.duelLeftRobot && this.duelFavLeft) {
      const on = this.favorites.has(this.duelLeftRobot.id);
      this.duelFavLeft.classList.toggle('is-active', on);
      this.duelFavLeft.setAttribute('aria-pressed', String(on));
    }
    if (this.duelRightRobot && this.duelFavRight) {
      const on = this.favorites.has(this.duelRightRobot.id);
      this.duelFavRight.classList.toggle('is-active', on);
      this.duelFavRight.setAttribute('aria-pressed', String(on));
    }
  }

  setDuelModeUI(mode) {
    this.duelModeVersus?.classList.toggle('is-active', mode === 'versus');
    this.duelModeSurvival?.classList.toggle('is-active', mode === 'survival');
  }

  updateDuelPair({ leftRobot, rightRobot, round, streak, mode }) {
    this.duelLeftRobot = leftRobot;
    this.duelRightRobot = rightRobot;
    this.setDuelModeUI(mode);
    if (this.duelRound) {
      this.duelRound.textContent = `ROUND ${String(round).padStart(2, '0')}`;
    }
    if (this.duelStreak) {
      const showStreak = mode === 'survival' && streak > 0;
      this.duelStreak.hidden = !showStreak;
      this.duelStreak.textContent = `STREAK ${streak}`;
    }

    if (leftRobot) {
      if (this.duelIdLeft) this.duelIdLeft.textContent = `UNIT #${leftRobot.id}`;
      if (this.duelFloorLeft) {
        this.duelFloorLeft.textContent = `F-${leftRobot.floor} · RANK #${leftRobot.rank}`;
      }
      if (this.duelSwatchLeft) {
        this.duelSwatchLeft.style.backgroundColor = leftRobot.color?.hex || '#cccccc';
      }
    }
    if (rightRobot) {
      if (this.duelIdRight) this.duelIdRight.textContent = `UNIT #${rightRobot.id}`;
      if (this.duelFloorRight) {
        this.duelFloorRight.textContent = `F-${rightRobot.floor} · RANK #${rightRobot.rank}`;
      }
      if (this.duelSwatchRight) {
        this.duelSwatchRight.style.backgroundColor = rightRobot.color?.hex || '#cccccc';
      }
    }
    this._syncDuelFavButtons();
  }

  setDuelHover(side) {
    this.duelCardLeft?.classList.toggle('is-hovered', side === 0);
    this.duelCardRight?.classList.toggle('is-hovered', side === 1);
  }

  showDuelWinner(res) {
    if (!this.duelWinnerBanner || !this.duelWinnerText || !res) return;
    const delta = res.winnerDeltaFloor;
    const deltaStr = delta > 0 ? ` (+${delta}F)` : delta === 0 ? ' (STAY)' : ` (${delta}F)`;
    const streakStr = res.streak > 1 ? ` · ${res.streak}連勝!` : '';
    this.duelWinnerText.textContent = `UNIT #${res.winner.id} → F-${res.winnerNewFloor}${deltaStr}${streakStr} · FAV登録済み`;
    this.duelWinnerBanner.classList.add('is-visible');
    clearTimeout(this._winnerBannerTimer);
    this._winnerBannerTimer = setTimeout(() => {
      this.duelWinnerBanner?.classList.remove('is-visible');
    }, 2600);
  }

  openDuelResults(topList, totalRounds) {
    if (!this.duelResultModal || !this.duelPodium) return;
    if (this.duelResultSub) {
      this.duelResultSub.textContent = `${totalRounds} ROUNDS PLAYED · クリックして即 Muse 変身`;
    }
    this.duelPodium.innerHTML = '';
    topList.forEach((entry, idx) => {
      const r = entry.robot;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'podium-card' + (idx === 0 ? ' is-first' : '');
      card.addEventListener('click', () => {
        this.callbacks.onDuelPickResultRobot?.(r.index);
      });

      const rank = document.createElement('span');
      rank.className = 'podium-rank';
      rank.textContent = idx === 0 ? '★ 1ST PICK' : idx === 1 ? '2ND PICK' : '3RD PICK';

      const img = document.createElement('img');
      img.className = 'podium-img';
      img.src = r.thumb;
      img.alt = `UNIT #${r.id}`;

      const id = document.createElement('span');
      id.className = 'podium-id';
      id.textContent = `UNIT #${r.id}`;

      const meta = document.createElement('span');
      meta.className = 'podium-meta';
      meta.textContent = `F-${r.floor} · RANK #${r.rank} · ${entry.wins}W`;

      card.append(rank, img, id, meta);
      this.duelPodium.appendChild(card);
    });
    this.duelResultModal.classList.add('is-open');
  }

  closeDuelResults() {
    this.duelResultModal?.classList.remove('is-open');
  }

  isDuelResultsOpen() {
    return this.duelResultModal?.classList.contains('is-open') || false;
  }
}
