#!/usr/bin/env python3
"""
JUMPING SINGULARITY — Ranking Tower Recalculation Script

data/robots.json の votes（および任意の Issue リアクションJSON）から
全333体の floor (1..333, 333=最上階) と rank (1..333, 1=首位) を再計算する。
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
ROBOTS_JSON = ROOT_DIR / "data" / "robots.json"


def recalc_ranking(data: dict[str, Any], vote_overrides: dict[str, int] | None = None) -> dict[str, Any]:
    robots: list[dict[str, Any]] = data["robots"]
    total = len(robots)

    if vote_overrides:
        for r in robots:
            rid = r["id"]
            if rid in vote_overrides:
                r["votes"] = max(int(r.get("votes", 0)), int(vote_overrides[rid]))

    for r in robots:
        r.setdefault("votes", 0)
        r.setdefault("challenger", None)
        r.setdefault("updatedAt", None)

    # 並び順: votes 降順 -> pickup 優先 -> index 昇順
    ordered = sorted(
        robots,
        key=lambda r: (-int(r.get("votes", 0)), 0 if r.get("pickup") else 1, int(r["index"])),
    )

    for rank_idx, r in enumerate(ordered):
        r["rank"] = rank_idx + 1
        r["floor"] = total - rank_idx

    data["tower"] = {
        "floors": total,
        "season": int(data.get("tower", {}).get("season", 1)),
    }
    return data


def main() -> None:
    parser = argparse.ArgumentParser(description="Recalculate RANKING TOWER floors & ranks.")
    parser.add_argument("--json", type=Path, default=ROBOTS_JSON, help="Path to data/robots.json")
    parser.add_argument("--votes-json", type=Path, default=None, help="Optional JSON mapping unit id -> votes")
    args = parser.parse_args()

    data = json.loads(args.json.read_text(encoding="utf-8"))
    overrides = None
    if args.votes_json and args.votes_json.exists():
        raw_votes = json.loads(args.votes_json.read_text(encoding="utf-8"))
        if isinstance(raw_votes, dict):
            overrides = {str(k).zfill(3): int(v) for k, v in raw_votes.items()}

    recalc_ranking(data, overrides)
    args.json.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    top3 = sorted(data["robots"], key=lambda r: r["rank"])[:3]
    print(f"Recalculated {len(data['robots'])} units.")
    for r in top3:
        print(f"  #{r['rank']} (F-{r['floor']}): UNIT #{r['id']} votes={r['votes']} pickup={r.get('pickup')}")


if __name__ == "__main__":
    main()
