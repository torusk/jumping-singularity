/**
 * JUMPING SINGULARITY — UI Controller
 * 検査カード / INDEX一覧オーバーレイ / 高度ルーラー / 光学ターゲットブラケット / INFOモーダル
 */

const PUBLIC_BASE_URL = 'https://torusk.github.io/jumping-singularity';
const SHORT_URL_CACHE_KEY = 'js_short_url_cache_v1';

const REMIX_PRESETS = [
  { name: 'Signal Orange', hex: '#FF521B' },
  { name: 'Platinum White', hex: '#E8ECF2' },
  { name: 'Cobalt Blue', hex: '#3B6FE0' },
  { name: 'Mint Teal', hex: '#2EB89A' },
  { name: 'Rose Coral', hex: '#E25E8A' },
  { name: 'Carbon Black', hex: '#242933' },
];

export class GalleryUI {
  constructor({ metadata, sound, callbacks }) {
    this.metadata = metadata;
    this.robots = metadata.robots;
    this.sound = sound;
    this.callbacks = callbacks;

    this.mode = 'helix';
    this.pickupOnly = false;
    this.colorFilter = 'all';
    this.searchQuery = '';
    this.sortBy = 'id';

    this.currentRobot = null;
    this.previewMode = 'square'; // 'square' | 'circle'
    this.selectedColor = null;
    this.shortUrlCache = this._loadShortUrlCache();
    this.shortUrlInFlight = new Map();
    this.currentShortUrl = '';

    this._cacheElements();
    this._buildRulerTicks();
    this._buildColorFilterChips();
    this._bindEvents();
    this._syncAudioButton();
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

    this.btnJump = document.getElementById('btn-random-jump');
    this.btnPickup = document.getElementById('btn-pickup-toggle');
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
    this.inspPickup = document.getElementById('insp-pickup');
    this.inspMeta = document.getElementById('insp-meta');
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
    this.inspPrompt = document.getElementById('insp-prompt');
    this.inspCopy = document.getElementById('insp-copy');
    this.inspCopyMuse = document.getElementById('insp-copy-muse');
    this.inspCopyUrl = document.getElementById('insp-copy-url');
    this.inspShortUrl = document.getElementById('insp-short-url');
    this.inspDownload = document.getElementById('insp-download');
    this.inspPrev = document.getElementById('insp-prev');
    this.inspNext = document.getElementById('insp-next');
    this.inspClose = document.getElementById('insp-close');

    // INDEX オーバーレイ
    this.indexOverlay = document.getElementById('index-overlay');
    this.indexCount = document.getElementById('index-count');
    this.indexGrid = document.getElementById('index-grid');
    this.indexFilterAll = document.getElementById('index-filter-all');
    this.indexFilterPickup = document.getElementById('index-filter-pickup');
    this.indexColorBar = document.getElementById('index-color-chips');
    this.indexSearch = document.getElementById('index-search');
    this.indexSort = document.getElementById('index-sort');

    // INFOモーダル
    this.infoModal = document.getElementById('info-modal');
    this.infoClose = document.getElementById('info-close');

    // 背景巨大タイポ
    this.bgTypo = document.querySelector('.bg-typography');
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

  _bindEvents() {
    this.btnJump?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playJump();
      this.callbacks.onRandomJump?.();
    });

    this.btnPickup?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playTick(this.pickupOnly ? 0.9 : 1.15);
      this.pickupOnly = !this.pickupOnly;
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
      const url = this._getBestUrl(this.currentRobot);
      const msg = `${url} このリンクのアバターにして！`;
      this._copyText(msg, this.inspCopyMuse, 'COPIED ✓');
    });

    this.inspCopyUrl?.addEventListener('click', () => {
      this.sound.unlock();
      if (!this.currentRobot) return;
      const url = this._getBestUrl(this.currentRobot);
      this._copyText(url, this.inspCopyUrl, 'COPIED ✓');
    });

    this.inspCopy?.addEventListener('click', () => {
      this.sound.unlock();
      const text = this.inspPrompt?.value || '';
      this._copyText(text, this.inspCopy, 'COPIED ✓');
    });

    this.inspDownload?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playCopy();
    });

    // INDEX フィルターバー
    this.indexFilterAll?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playTick(0.95);
      this.pickupOnly = false;
      this._syncFilterControls();
      this.callbacks.onFilterChange?.(this.getFilterPredicate());
      this.renderIndex();
    });
    this.indexFilterPickup?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playTick(1.15);
      this.pickupOnly = true;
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
    this.btnPickup?.classList.toggle('is-active', this.pickupOnly);
    this.indexFilterAll?.classList.toggle('is-active', !this.pickupOnly);
    this.indexFilterPickup?.classList.toggle('is-active', this.pickupOnly);

    this.indexColorBar?.querySelectorAll('[data-color-filter]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.colorFilter === this.colorFilter);
    });
  }

  getFilterPredicate() {
    return (robot) => {
      if (this.pickupOnly && !robot.pickup) return false;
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
    const scope = this.pickupOnly ? `PICKUP ${activeCount}` : `${activeCount} / ${this.metadata.total}`;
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
      const meters = (data.altitude * 338).toFixed(0).padStart(3, '0');
      this.rulerValue.textContent = `U-${meters}`;
    }

    // 光学ターゲットブラケット
    if (this.bracket) {
      const rect = data.selectedRect || data.hoveredRect;
      const idx = data.selectedRect ? data.selectedIndex : data.hoveredIndex;
      if (rect && idx >= 0) {
        const robot = this.robots[idx];
        const pad = data.selectedRect ? 10 : 6;
        this.bracket.style.opacity = '1';
        this.bracket.style.transform = `translate3d(${rect.x - pad}px, ${rect.y - pad}px, 0)`;
        this.bracket.style.width = `${rect.width + pad * 2}px`;
        this.bracket.style.height = `${rect.height + pad * 2}px`;
        this.bracket.classList.toggle('is-locked', Boolean(data.selectedRect));
        if (this.bracketLabel) {
          this.bracketLabel.textContent = `UNIT #${robot.id}${robot.pickup ? ' ★' : ''} · MUSE READY`;
        }
      } else {
        this.bracket.style.opacity = '0';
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
    if (this.inspPickup) this.inspPickup.hidden = !robot.pickup;
    if (this.inspMeta) {
      const fam = (robot.color?.family || 'neutral').toUpperCase();
      this.inspMeta.textContent = `SRC #${robot.sourceId} // ${fam} // ${robot.color?.hex || ''}`;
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

    // ダウンロードリンク設定
    if (this.inspDownload) {
      this.inspDownload.href = robot.full;
      this.inspDownload.download = `jumping-singularity-${robot.id}.jpg`;
    }

    // 短縮URLを即時反映 or バックグラウンド生成
    this._syncShortUrlForRobot(robot);

    // カラーチップ（抽出色＋アレンジ推奨プリセット）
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
    let copied = false;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => this._fallbackCopy(text));
      copied = true;
    } else {
      this._fallbackCopy(text);
      copied = true;
    }
    if (!copied) return;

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
    const add = (name, hex, tag) => {
      const key = hex.toUpperCase();
      if (seen.has(key)) return;
      seen.add(key);
      swatches.push({ name, hex: key, tag });
    };

    if (robot.color?.hex) add(`Accent (${robot.color.family})`, robot.color.hex, 'ORIG');
    (robot.color?.palette || []).forEach((h, i) => add(`Palette ${i + 1}`, h, 'PAL'));
    REMIX_PRESETS.forEach((p) => add(p.name, p.hex, 'REMIX'));

    this.selectedColor = swatches[0] || REMIX_PRESETS[0];

    swatches.forEach((sw, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn' + (idx === 0 ? ' is-active' : '');
      btn.style.backgroundColor = sw.hex;
      btn.title = `${sw.name} (${sw.hex})`;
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

  _updatePrompt() {
    if (!this.currentRobot || !this.inspPrompt || !this.selectedColor) return;
    const { name, hex } = this.selectedColor;
    const id = this.currentRobot.id;
    const url = this._getBestUrl(this.currentRobot);

    if (this.inspColorName) {
      this.inspColorName.textContent = `${name} · ${hex}`;
    }

    this.inspPrompt.value =
      `${url} このリンクのミニロボット（#${id}）をベースに、Museの丸アイコン用アバターにして！\n` +
      `・色アレンジ：${name}（${hex}）を基調に変更\n` +
      `・背景：明るくクリーンな白背景、顔と表情が大きく映る構図`;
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

    if (this.sortBy === 'spectrum') {
      list.sort((a, b) => (a.color?.hue ?? 0) - (b.color?.hue ?? 0));
    } else if (this.sortBy === 'brightness') {
      list.sort((a, b) => (b.color?.brightness ?? 0) - (a.color?.brightness ?? 0));
    } else {
      list.sort((a, b) => a.index - b.index);
    }

    if (this.indexCount) {
      this.indexCount.textContent = `${list.length} UNITS`;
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

      if (robot.pickup) {
        const badge = document.createElement('span');
        badge.className = 'index-pickup-dot';
        badge.title = 'PICKUP';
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

    this.indexGrid.innerHTML = '';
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
}
