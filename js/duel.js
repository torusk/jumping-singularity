/**
 * JUMPING SINGULARITY — TOWER DUEL Manager (1vs1 Random Arena + Live Elo Ranking)
 */

const STORAGE_KEY = 'js_duel_stats_v1';
const K_FACTOR = 36;

export class DuelManager {
  constructor(metadata) {
    this.metadata = metadata;
    this.robots = metadata.robots;
    this.total = this.robots.length;

    this.mode = 'versus'; // 'versus' | 'survival'
    this.roundCount = 0;
    this.streak = 0;
    this.championIdx = -1;
    this.currentPair = [-1, -1];
    this.sessionWins = new Map(); // robotId -> wins in this session

    this.stats = this._loadStats();
    this._applyRankings();
  }

  _loadStats() {
    const map = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.assign(map, parsed);
        }
      }
    } catch {
      // ignore storage errors
    }

    for (const r of this.robots) {
      if (!map[r.id] || typeof map[r.id].rating !== 'number') {
        const baseFloor = r.floor ?? r.index + 1;
        map[r.id] = {
          rating: 1000 + baseFloor * 1.2,
          wins: 0,
          losses: 0,
        };
      }
    }
    return map;
  }

  _saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.stats));
    } catch {
      // ignore storage errors
    }
  }

  _applyRankings() {
    const ordered = [...this.robots].sort((a, b) => {
      const ra = this.stats[a.id]?.rating ?? 1000;
      const rb = this.stats[b.id]?.rating ?? 1000;
      if (rb !== ra) return rb - ra;
      return a.index - b.index;
    });

    ordered.forEach((r, rankIdx) => {
      r.rank = rankIdx + 1;
      r.floor = this.total - rankIdx;
      r.duelWins = this.stats[r.id]?.wins ?? 0;
      r.duelLosses = this.stats[r.id]?.losses ?? 0;
    });
  }

  setMode(mode) {
    if (mode !== 'versus' && mode !== 'survival') return;
    if (this.mode === mode) return;
    this.mode = mode;
    this.streak = 0;
  }

  startSession() {
    this.roundCount = 0;
    this.streak = 0;
    this.championIdx = -1;
    this.sessionWins.clear();
  }

  _pickCandidate(excludeSet) {
    // 対戦回数が少ないロボットをやや優遇しつつランダム選出
    const candidates = [];
    for (let i = 0; i < this.total; i++) {
      if (excludeSet.has(i)) continue;
      const st = this.stats[this.robots[i].id];
      const matches = (st?.wins ?? 0) + (st?.losses ?? 0);
      candidates.push({ idx: i, matches, rand: Math.random() });
    }
    if (candidates.length === 0) return 0;

    // 70%確率で対戦数少なめプールから、30%確率で完全ランダム
    if (Math.random() < 0.7) {
      candidates.sort((a, b) => a.matches - b.matches || a.rand - b.rand);
      const poolSize = Math.min(candidates.length, 48);
      return candidates[Math.floor(Math.random() * poolSize)].idx;
    }
    return candidates[Math.floor(Math.random() * candidates.length)].idx;
  }

  nextPair({ forceFresh = false } = {}) {
    const keepLeft =
      !forceFresh && this.mode === 'survival' && this.championIdx >= 0;

    let leftIdx;
    let rightIdx;

    if (keepLeft) {
      leftIdx = this.championIdx;
      const exclude = new Set([leftIdx]);
      if (this.currentPair[1] >= 0) exclude.add(this.currentPair[1]);
      rightIdx = this._pickCandidate(exclude);
    } else {
      const exclude = new Set(this.currentPair.filter((x) => x >= 0));
      leftIdx = this._pickCandidate(exclude);
      exclude.add(leftIdx);
      rightIdx = this._pickCandidate(exclude);
    }

    this.currentPair = [leftIdx, rightIdx];
    this.roundCount += 1;
    return { pair: [leftIdx, rightIdx], keepLeft, round: this.roundCount };
  }

  recordWin(winnerSide) {
    const [leftIdx, rightIdx] = this.currentPair;
    if (leftIdx < 0 || rightIdx < 0) return null;

    const winnerIdx = winnerSide === 0 ? leftIdx : rightIdx;
    const loserIdx = winnerSide === 0 ? rightIdx : leftIdx;
    const winner = this.robots[winnerIdx];
    const loser = this.robots[loserIdx];

    const oldWinnerFloor = winner.floor ?? winner.index + 1;
    const oldLoserFloor = loser.floor ?? loser.index + 1;

    const ws = this.stats[winner.id];
    const ls = this.stats[loser.id];

    const expectedW = 1 / (1 + Math.pow(10, (ls.rating - ws.rating) / 400));
    const expectedL = 1 - expectedW;

    ws.rating += K_FACTOR * (1 - expectedW);
    ls.rating += K_FACTOR * (0 - expectedL);
    ws.wins += 1;
    ls.losses += 1;

    this.sessionWins.set(winner.id, (this.sessionWins.get(winner.id) ?? 0) + 1);

    if (this.mode === 'survival') {
      if (this.championIdx === winnerIdx) {
        this.streak += 1;
      } else {
        this.championIdx = winnerIdx;
        this.streak = 1;
      }
    } else {
      this.championIdx = winnerIdx;
      this.streak = 1;
    }

    this._applyRankings();
    this._saveStats();

    return {
      winnerSide,
      winnerIdx,
      loserIdx,
      winner,
      loser,
      winnerOldFloor: oldWinnerFloor,
      winnerNewFloor: winner.floor,
      winnerDeltaFloor: winner.floor - oldWinnerFloor,
      winnerNewRank: winner.rank,
      loserDeltaFloor: loser.floor - oldLoserFloor,
      streak: this.streak,
    };
  }

  getSessionTop(limit = 3) {
    if (this.sessionWins.size > 0) {
      return [...this.sessionWins.entries()]
        .map(([id, wins]) => {
          const robot = this.robots.find((r) => r.id === id);
          return robot ? { robot, wins, totalWins: this.stats[id]?.wins ?? wins } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.wins - a.wins || a.robot.rank - b.robot.rank)
        .slice(0, limit);
    }

    return [...this.robots]
      .sort((a, b) => a.rank - b.rank)
      .slice(0, limit)
      .map((robot) => ({
        robot,
        wins: this.stats[robot.id]?.wins ?? 0,
        totalWins: this.stats[robot.id]?.wins ?? 0,
      }));
  }
}
