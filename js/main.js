/**
 * JUMPING SINGULARITY — Application Entrypoint
 */

import { SoundEngine } from './audio.js';
import { MechanicalDial, MODES } from './dial.js';
import { GalleryScene } from './scene.js';
import { GalleryUI } from './ui.js';

function syncUrlUnit(robotId) {
  try {
    const url = new URL(window.location.href);
    if (robotId) {
      url.searchParams.set('unit', robotId);
    } else {
      url.searchParams.delete('unit');
    }
    window.history.replaceState({}, '', url);
  } catch {
    // ignore history errors
  }
}

async function bootstrap() {
  const sound = new SoundEngine();

  // 初回インタラクションでAudioContextを有効化
  const unlockOnce = () => {
    sound.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  const resp = await fetch('data/robots.json');
  if (!resp.ok) {
    throw new Error(`Failed to load data/robots.json (${resp.status})`);
  }
  const metadata = await resp.json();

  let scene = null;
  let dial = null;
  let ui = null;

  const switchMode = (mode) => {
    if (!MODES.includes(mode)) return;
    scene?.setMode(mode);
    dial?.setMode(mode);
    ui?.setMode(mode);
    ui?.openInspector(null);
    syncUrlUnit(null);
  };

  const stepSelectedRobot = (delta) => {
    if (!scene || !ui) return;
    const pred = ui.getFilterPredicate();
    const list = [];
    metadata.robots.forEach((r, i) => {
      if (pred(r)) list.push(i);
    });
    if (list.length === 0) return;

    const curPos = list.indexOf(scene.selectedIndex);
    const nextPos = curPos >= 0 ? (curPos + delta + list.length) % list.length : 0;
    const nextIdx = list[nextPos];
    scene.selectRobot(nextIdx);
  };

  ui = new GalleryUI({
    metadata,
    sound,
    callbacks: {
      onModeChange: (mode) => switchMode(mode),
      onRandomJump: () => {
        if (!scene) return;
        const prevMode = scene.mode;
        scene.jumpToRandom();
        if (prevMode === 'index') {
          dial?.setMode(scene.mode, { silent: true });
          ui?.setMode(scene.mode);
        }
      },
      onFilterChange: (pred) => {
        scene?.setFilter(pred);
      },
      onFavoritesChange: (favSet) => {
        scene?.setFavorites(favSet);
      },
      onAltitudeChange: (norm) => {
        scene?.setAltitude(norm);
      },
      onCloseInspector: () => {
        scene?.clearSelection({ silent: true });
        ui?.openInspector(null);
        syncUrlUnit(null);
      },
      onStepRobot: (delta) => stepSelectedRobot(delta),
      onIndexSelect: (robotIndex) => {
        if (!scene) return;
        const robot = metadata.robots[robotIndex];
        scene.selectedIndex = robotIndex;
        ui.openInspector(robot);
        syncUrlUnit(robot.id);
      },
    },
  });

  dial = new MechanicalDial({
    rootEl: document.getElementById('mechanical-dial'),
    sound,
    onModeChange: (mode) => {
      scene?.setMode(mode);
      ui?.setMode(mode);
      ui?.openInspector(null);
      syncUrlUnit(null);
    },
    onZoomChange: (norm) => {
      scene?.setZoom(norm);
    },
  });

  scene = new GalleryScene({
    canvas: document.getElementById('scene-canvas'),
    metadata,
    onProgress: (p) => ui.setLoaderProgress(p),
    onHover: (robot) => {
      if (robot) sound.playHover();
    },
    onSelect: (robot) => {
      if (robot) {
        sound.playLockOn();
      }
      ui.openInspector(robot);
      syncUrlUnit(robot?.id || null);
    },
    onTelemetry: (telemetry) => {
      ui.updateTelemetry(telemetry);
    },
  });

  await scene.init();
  scene.setFavorites(ui.getFavorites());
  ui.setMode('helix');
  ui.hideLoader();

  // ?unit=022 などの直接リンクを自動オープン
  const params = new URLSearchParams(window.location.search);
  const unitParam = params.get('unit');
  if (unitParam) {
    const padded = unitParam.replace(/\D/g, '').padStart(3, '0');
    const targetIdx = metadata.robots.findIndex((r) => r.id === padded);
    if (targetIdx >= 0) {
      setTimeout(() => {
        scene.selectRobot(targetIdx, { cinematicJump: true });
      }, 280);
    }
  }

  // キーボードショートカット
  window.addEventListener('keydown', (ev) => {
    const tag = ev.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if (ev.key === '1') switchMode('helix');
    else if (ev.key === '2') switchMode('zero-g');
    else if (ev.key === '3') switchMode('sphere');
    else if (ev.key === '4') switchMode('index');
    else if (ev.key === 'r' || ev.key === 'R') {
      sound.unlock();
      sound.playJump();
      const prevMode = scene.mode;
      scene.jumpToRandom();
      if (prevMode === 'index') {
        dial.setMode(scene.mode, { silent: true });
        ui.setMode(scene.mode);
      }
    } else if (ev.key === 'f' || ev.key === 'F') {
      if (ui.currentRobot) {
        sound.unlock();
        ui.toggleFavorite(ui.currentRobot.id);
      }
    } else if (ev.key === 'ArrowRight') {
      if (scene.selectedIndex >= 0) {
        sound.playTick(1.05);
        stepSelectedRobot(1);
      }
    } else if (ev.key === 'ArrowLeft') {
      if (scene.selectedIndex >= 0) {
        sound.playTick(0.95);
        stepSelectedRobot(-1);
      }
    } else if (ev.key === 'Escape') {
      if (ui.isInfoOpen()) {
        ui.closeInfo();
      } else if (scene.selectedIndex >= 0 || ui.currentRobot) {
        scene.clearSelection({ silent: true });
        ui.openInspector(null);
        syncUrlUnit(null);
      }
    } else if (ev.key === 'm' || ev.key === 'M') {
      sound.toggle();
      ui.syncAudioState();
    }
  });
}

bootstrap().catch((err) => {
  console.error('[JUMPING SINGULARITY] Initialization error:', err);
  const loaderText = document.getElementById('loader-text');
  if (loaderText) {
    loaderText.textContent = `ERROR: ${err.message}`;
  }
});
