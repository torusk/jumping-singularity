/**
 * JUMPING SINGULARITY — Precision Aluminum & Signal-Orange Mechanical Dial
 * 4モード切替（HELIX / ZERO-G / SPHERE / INDEX）＋ 縦スライダー（ズーム/遠心力調整）
 */

export const MODES = ['helix', 'zero-g', 'sphere', 'index'];
const MODE_ANGLES = {
  helix: -135,
  'zero-g': -45,
  sphere: 45,
  index: 135,
};

// SVG arc geometry (r = 46, cx = 54, cy = 54)
// 270 deg sweep from -135 deg (bottom-left) to +135 deg (bottom-right)
const ARC_RADIUS = 46;
const ARC_CIRCUMFERENCE = 2 * Math.PI * ARC_RADIUS;
const ARC_SWEEP = ARC_CIRCUMFERENCE * 0.75; // 270 deg

export class MechanicalDial {
  constructor({ rootEl, sound, onModeChange, onZoomChange }) {
    this.root = rootEl;
    this.sound = sound;
    this.onModeChange = onModeChange;
    this.onZoomChange = onZoomChange;

    this.knobEl = this.root.querySelector('#dial-knob');
    this.rotorEl = this.root.querySelector('#dial-rotor');
    this.arcEl = this.root.querySelector('#dial-arc-active');
    this.arcTrackEl = this.root.querySelector('#dial-arc-track');
    this.readoutEl = this.root.querySelector('#dial-readout');
    this.modeButtons = Array.from(this.root.querySelectorAll('[data-dial-mode]'));
    this.zoomInput = this.root.querySelector('#dial-zoom-slider');
    this.zoomPlus = this.root.querySelector('#dial-zoom-plus');
    this.zoomMinus = this.root.querySelector('#dial-zoom-minus');

    this.currentMode = 'helix';
    this.isDragging = false;
    this.dragMoved = false;
    this.dragStartAngle = 0;

    this._initArc();
    this._bindEvents();
    this.setMode('helix', { silent: true });
  }

  _initArc() {
    if (!this.arcTrackEl || !this.arcEl) return;
    this.arcTrackEl.style.strokeDasharray = `${ARC_SWEEP} ${ARC_CIRCUMFERENCE}`;
    this.arcEl.style.strokeDasharray = `0 ${ARC_CIRCUMFERENCE}`;
  }

  _bindEvents() {
    // モードラベルボタンクリック
    this.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        const mode = btn.dataset.dialMode;
        if (mode && mode !== this.currentMode) {
          this.setMode(mode);
          this.onModeChange?.(mode);
        }
      });
    });

    // ノブの回転ドラッグ & シングルクリック
    if (this.knobEl) {
      const pointerAngle = (ev) => {
        const rect = this.knobEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = ev.clientX - cx;
        const dy = ev.clientY - cy;
        // 上が0度、右が+90度、左が-90度
        return (Math.atan2(dx, -dy) * 180) / Math.PI;
      };

      const angleToMode = (deg) => {
        const clamped = Math.max(-155, Math.min(155, deg));
        if (clamped < -90) return 'helix';
        if (clamped < 0) return 'zero-g';
        if (clamped < 90) return 'sphere';
        return 'index';
      };

      this.knobEl.addEventListener('pointerdown', (ev) => {
        this.sound.unlock();
        this.isDragging = true;
        this.dragMoved = false;
        this.dragStartAngle = pointerAngle(ev);
        this.knobEl.setPointerCapture(ev.pointerId);
        this.knobEl.classList.add('is-dragging');
        ev.preventDefault();
      });

      this.knobEl.addEventListener('pointermove', (ev) => {
        if (!this.isDragging) return;
        const deg = pointerAngle(ev);
        if (Math.abs(deg - this.dragStartAngle) > 8) {
          this.dragMoved = true;
        }
        if (this.dragMoved) {
          const nextMode = angleToMode(deg);
          if (nextMode !== this.currentMode) {
            this.setMode(nextMode);
            this.onModeChange?.(nextMode);
          }
        }
      });

      const endDrag = (ev) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        this.knobEl.classList.remove('is-dragging');
        try {
          this.knobEl.releasePointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
        if (!this.dragMoved) {
          // クリックだけで次モードへカチッと送る
          const nextIdx = (MODES.indexOf(this.currentMode) + 1) % MODES.length;
          const nextMode = MODES[nextIdx];
          this.setMode(nextMode);
          this.onModeChange?.(nextMode);
        }
      };

      this.knobEl.addEventListener('pointerup', endDrag);
      this.knobEl.addEventListener('pointercancel', endDrag);

      // ノブ上ホイールでモード切替
      this.knobEl.addEventListener(
        'wheel',
        (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          this.sound.unlock();
          const dir = ev.deltaY > 0 ? 1 : -1;
          const nextIdx = (MODES.indexOf(this.currentMode) + dir + MODES.length) % MODES.length;
          const nextMode = MODES[nextIdx];
          if (nextMode !== this.currentMode) {
            this.setMode(nextMode);
            this.onModeChange?.(nextMode);
          }
        },
        { passive: false }
      );
    }

    // 縦スライダー（カメラ距離/ズーム）
    if (this.zoomInput) {
      this.zoomInput.addEventListener('input', () => {
        this.sound.unlock();
        const val = parseFloat(this.zoomInput.value);
        this.onZoomChange?.(val);
      });
    }

    if (this.zoomPlus && this.zoomInput) {
      this.zoomPlus.addEventListener('click', () => {
        this.sound.unlock();
        const next = Math.min(1, parseFloat(this.zoomInput.value) + 0.12);
        this.zoomInput.value = next.toFixed(2);
        this.sound.playTick(1.15);
        this.onZoomChange?.(next);
      });
    }

    if (this.zoomMinus && this.zoomInput) {
      this.zoomMinus.addEventListener('click', () => {
        this.sound.unlock();
        const next = Math.max(0, parseFloat(this.zoomInput.value) - 0.12);
        this.zoomInput.value = next.toFixed(2);
        this.sound.playTick(0.85);
        this.onZoomChange?.(next);
      });
    }
  }

  setMode(mode, { silent = false } = {}) {
    if (!MODES.includes(mode)) return;
    const changed = this.currentMode !== mode;
    this.currentMode = mode;

    const angle = MODE_ANGLES[mode];
    if (this.rotorEl) {
      this.rotorEl.style.transform = `rotate(${angle}deg)`;
    }

    if (this.arcEl) {
      const idx = MODES.indexOf(mode);
      const frac = (idx + 1) / MODES.length;
      const len = ARC_SWEEP * frac;
      this.arcEl.style.strokeDasharray = `${len} ${ARC_CIRCUMFERENCE}`;
    }

    if (this.readoutEl) {
      this.readoutEl.textContent = mode.toUpperCase();
    }

    this.modeButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.dialMode === mode);
    });

    if (changed && !silent) {
      this.sound.playModeSwitch();
    }
  }

  setZoomValue(norm) {
    if (!this.zoomInput) return;
    const clamped = Math.max(0, Math.min(1, norm));
    this.zoomInput.value = clamped.toFixed(2);
  }
}
