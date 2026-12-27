/**
 * JUMPING SINGULARITY — Precision Mechanical Sound Engine (Web Audio API)
 * 外部音声ファイル不要で、極小アルミクリック＆光学ロックオン＆DUEL対戦音を生成する。
 */

const STORAGE_KEY = 'js_audio_enabled';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.lastHoverAt = 0;

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'false') this.enabled = false;
    } catch {
      // ignore storage errors
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    try {
      localStorage.setItem(STORAGE_KEY, String(this.enabled));
    } catch {
      // ignore
    }
    if (this.enabled) {
      this.unlock();
      this.playTick(1.2);
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  _ready() {
    if (!this.enabled || !this.ctx || !this.master) return false;
    if (this.ctx.state !== 'running') return false;
    return true;
  }

  /** 極小の機械式カチッ音（ダイヤル・ルーラー操作） */
  playTick(pitchScale = 1.0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(420 * pitchScale, now + 0.018);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  /** モード切替の精密ラッチ音（2段階クリック） */
  playModeSwitch() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(980, now);
    osc1.frequency.exponentialRampToValueAtTime(260, now + 0.026);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.36, now + 0.002);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    osc1.connect(g1);
    g1.connect(this.master);
    osc1.start(now);
    osc1.stop(now + 0.034);

    const osc2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(2150, now + 0.028);
    osc2.frequency.exponentialRampToValueAtTime(840, now + 0.052);
    g2.gain.setValueAtTime(0.0001, now + 0.028);
    g2.gain.linearRampToValueAtTime(0.18, now + 0.031);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc2.connect(g2);
    g2.connect(this.master);
    osc2.start(now + 0.028);
    osc2.stop(now + 0.064);
  }

  /** ホバー時の超微細光学ティック（スロットル付き） */
  playHover() {
    if (!this._ready()) return;
    const ts = performance.now();
    if (ts - this.lastHoverAt < 65) return;
    this.lastHoverAt = ts;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2400, now);
    osc.frequency.exponentialRampToValueAtTime(1600, now + 0.012);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  /** RANDOM JUMP 時の加速スイープ音 */
  playJump() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.42);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.18);
    filter.Q.value = 1.6;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  /** 選択・着地時の澄んだ光学ロックオン音 */
  playLockOn() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const freqs = [1174.66, 1760.0]; // D6 -> A6
    freqs.forEach((freq, i) => {
      const start = now + i * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.18, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  /** コピー・保存時の確認音 */
  playCopy() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.setValueAtTime(1980, now + 0.04);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** DUEL: 2体が空間から飛び出す精密スウッシュ＆ダブルクリック */
  playDuelDraw() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.28);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.28);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.32);

    // 着地ダブルアルミクリック
    [0.24, 0.29].forEach((offset, i) => {
      const c = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      c.type = 'triangle';
      c.frequency.setValueAtTime(i === 0 ? 1500 : 1920, now + offset);
      c.frequency.exponentialRampToValueAtTime(520, now + offset + 0.02);
      cg.gain.setValueAtTime(0.0001, now + offset);
      cg.gain.linearRampToValueAtTime(0.22, now + offset + 0.002);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.026);
      c.connect(cg);
      cg.connect(this.master);
      c.start(now + offset);
      c.stop(now + offset + 0.03);
    });
  }

  /** DUEL: 勝者決定時の爽快ロック＆上昇チャイム */
  playDuelWin() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 987.77, 1318.51]; // E5 -> B5 -> E6
    notes.forEach((freq, i) => {
      const start = now + i * 0.038;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(i === 2 ? 0.22 : 0.14, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  /** DUEL: 結果サマリー表示時の澄んだ3和音 */
  playDuelFinish() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5]; // C major add octave
    chord.forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.46);
    });
  }
}
