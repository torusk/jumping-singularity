/**
 * JUMPING SINGULARITY — Application Entrypoint (v1.3 + TOWER DUEL)
 */

import { SoundEngine } from './audio.js?v=1.5';
import { MechanicalDial, MODES } from './dial.js?v=1.5';
import { DuelManager } from './duel.js?v=1.5';
import { GalleryScene } from './scene.js?v=1.5';
import { GalleryUI } from './ui.js?v=1.5';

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

  const duel = new DuelManager(metadata);
  let scene = null;
  let dial = null;
  let ui = null;
  let duelActive = false;
  let duelBusy = false;
  let duelAdvanceTimer = null;
  let lastDuelWinnerIdx = -1;

  const drawNextDuelRound = ({ forceFresh = false } = {}) => {
    if (!scene || !ui) return;
    duelBusy = false;
    const { pair, keepLeft, round } = duel.nextPair({ forceFresh });
    scene.startDuel(pair, { keepLeft });
    ui.updateDuelPair({
      leftRobot: metadata.robots[pair[0]],
      rightRobot: metadata.robots[pair[1]],
      round,
      streak: duel.streak,
      mode: duel.mode,
    });
    sound.playDuelDraw();
  };

  const startDuelSession = () => {
    if (!scene || !ui) return;
    sound.unlock();
    clearTimeout(duelAdvanceTimer);
    ui.closeInfo();
    ui.closeDuelResults();
    ui.openInspector(null);
    syncUrlUnit(null);

    if (scene.mode === 'index') {
      const targetMode = scene.last3DMode || 'helix';
      scene.setMode(targetMode, { preserveSelection: true });
      dial?.setMode(targetMode, { silent: true });
      ui.setMode(targetMode);
    }

    duelActive = true;
    duel.startSession();
    ui.setDuelActive(true);
    drawNextDuelRound({ forceFresh: true });
  };

  const exitDuelSession = () => {
    clearTimeout(duelAdvanceTimer);
    duelActive = false;
    duelBusy = false;
    scene?.endDuel();
    ui?.setDuelActive(false);
    ui?.renderIndex();
  };

  const pickDuelWinner = (side) => {
    if (!duelActive || duelBusy || !scene || !ui) return;
    duelBusy = true;
    sound.unlock();

    const res = duel.recordWin(side);
    if (!res) {
      duelBusy = false;
      return;
    }

    lastDuelWinnerIdx = res.winnerIdx;
    ui.addFavorite(res.winner.id, { silent: true });
    sound.playDuelWin();
    scene.resolveDuel(side);
    scene.rebuildHelixLayout();
    ui.showDuelWinner(res);

    clearTimeout(duelAdvanceTimer);
    duelAdvanceTimer = setTimeout(() => {
      if (!duelActive) return;
      drawNextDuelRound();
    }, 680);
  };

  const switchMode = (mode) => {
    if (!MODES.includes(mode)) return;
    if (duelActive) exitDuelSession();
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

  const inspectUnitFromDuel = (robotIdx) => {
    if (robotIdx < 0) return;
    ui.closeDuelResults();
    exitDuelSession();
    setTimeout(() => {
      scene?.selectRobot(robotIdx, { cinematicJump: true });
    }, 120);
  };

  ui = new GalleryUI({
    metadata,
    sound,
    callbacks: {
      onModeChange: (mode) => switchMode(mode),
      onRandomJump: () => {
        if (!scene) return;
        if (duelActive) exitDuelSession();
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
      // DUEL callbacks
      onDuelStart: () => startDuelSession(),
      onDuelExit: () => exitDuelSession(),
      onDuelModeChange: (mode) => {
        duel.setMode(mode);
        ui.setDuelModeUI(mode);
        sound.playTick(1.1);
        drawNextDuelRound({ forceFresh: true });
      },
      onDuelPick: (side) => pickDuelWinner(side),
      onDuelSkip: () => {
        if (!duelActive || duelBusy) return;
        sound.playTick(0.95);
        drawNextDuelRound({ forceFresh: duel.mode === 'versus' });
      },
      onDuelInspectSide: (side) => {
        const idx = duel.currentPair[side];
        if (idx >= 0) inspectUnitFromDuel(idx);
      },
      onDuelFavSide: (side) => {
        const idx = duel.currentPair[side];
        if (idx >= 0) {
          sound.unlock();
          ui.toggleFavorite(metadata.robots[idx].id);
        }
      },
      onDuelInspectLastWinner: () => {
        if (lastDuelWinnerIdx >= 0) {
          inspectUnitFromDuel(lastDuelWinnerIdx);
        }
      },
      onDuelResults: () => {
        sound.playDuelFinish();
        const top = duel.getSessionTop(3);
        ui.openDuelResults(top, duel.roundCount);
      },
      onDuelContinue: () => {
        ui.closeDuelResults();
        if (!duelActive) startDuelSession();
      },
      onDuelReturnTower: () => {
        ui.closeDuelResults();
        exitDuelSession();
      },
      onDuelPickResultRobot: (robotIdx) => {
        inspectUnitFromDuel(robotIdx);
      },
    },
  });

  dial = new MechanicalDial({
    rootEl: document.getElementById('mechanical-dial'),
    sound,
    onModeChange: (mode) => {
      if (duelActive) exitDuelSession();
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
    onDuelHover: (side) => {
      if (side >= 0) sound.playHover();
      ui.setDuelHover(side);
    },
    onDuelPick: (side) => {
      pickDuelWinner(side);
    },
    onDuelHoldProgress: (state) => {
      ui.updateDuelHoldRing(state);
    },
    onDuelHoldSelect: (side) => {
      const idx = duel.currentPair[side];
      if (idx >= 0) {
        sound.playLockOn();
        inspectUnitFromDuel(idx);
      }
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

    if (duelActive) {
      if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        pickDuelWinner(0);
        return;
      }
      if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        pickDuelWinner(1);
        return;
      }
      if (ev.key === 'Escape') {
        if (ui.isDuelResultsOpen()) {
          ui.closeDuelResults();
        } else {
          exitDuelSession();
        }
        return;
      }
      if (ev.key === 's' || ev.key === 'S') {
        if (!duelBusy) {
          sound.playTick(0.95);
          drawNextDuelRound({ forceFresh: duel.mode === 'versus' });
        }
        return;
      }
    }

    if (ev.key === '1') switchMode('helix');
    else if (ev.key === '2') switchMode('zero-g');
    else if (ev.key === '3') switchMode('sphere');
    else if (ev.key === '4') switchMode('index');
    else if (ev.key === 'd' || ev.key === 'D') {
      startDuelSession();
    } else if (ev.key === 'r' || ev.key === 'R') {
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
      } else if (ui.isDuelResultsOpen()) {
        ui.closeDuelResults();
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
