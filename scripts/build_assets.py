#!/usr/bin/env python3
"""
JUMPING SINGULARITY — Step 1 Asset & Metadata Builder

元画像フォルダ（読み取り専用・絶対に変更しない）から以下を生成する:
1. 3D表示用の軽量WebPテクスチャアトラス (assets/atlas/atlas_*.webp, 2048x2048, 16x16=256セル/枚)
2. INDEX一覧・プレビュー用の軽量WebPサムネイル (assets/thumbs/001.webp, 320x320)
3. ダウンロード・拡大表示用の高画質JPG (assets/full/001.jpg, 1024x1024, quality=90)
4. 代表色・パレット・厳選タグ・アトラスUVを含むメタデータJSON (data/robots.json)
"""

from __future__ import annotations

import colorsys
import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageOps

SOURCE_DIR = Path("/Users/kazuki/Desktop/jump")
PICKUP_DIR = SOURCE_DIR / "厳選"
OUT_DIR = Path("/Users/kazuki/.gemini/antigravity/scratch/jumping-singularity")

FULL_DIR = OUT_DIR / "assets" / "full"
THUMB_DIR = OUT_DIR / "assets" / "thumbs"
ATLAS_DIR = OUT_DIR / "assets" / "atlas"
DATA_DIR = OUT_DIR / "data"

ALLOWED_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
MAX_ROBOTS = 333

FULL_SIZE = 1024
FULL_QUALITY = 90
THUMB_SIZE = 320
THUMB_QUALITY = 82

ATLAS_SIZE = 2048
ATLAS_GRID = 16  # 16x16 = 256 cells per sheet
ATLAS_CELL = ATLAS_SIZE // ATLAS_GRID  # 128px
ATLAS_QUALITY = 84

# 色フィルター用のファミリー定義（UIのカラーチップ連動にそのまま利用可能）
COLOR_FAMILIES = [
    {"id": "red", "label": "RED / CORAL", "hex": "#E05A47"},
    {"id": "orange", "label": "ORANGE / AMBER", "hex": "#EB7B34"},
    {"id": "yellow", "label": "YELLOW / GOLD", "hex": "#E5B842"},
    {"id": "green", "label": "GREEN / MINT", "hex": "#4FA87B"},
    {"id": "cyan", "label": "CYAN / TEAL", "hex": "#3FA3B8"},
    {"id": "blue", "label": "BLUE / COBALT", "hex": "#4A78C2"},
    {"id": "purple", "label": "PURPLE / VIOLET", "hex": "#8B68BD"},
    {"id": "pink", "label": "PINK / ROSE", "hex": "#D96F9B"},
    {"id": "white", "label": "WHITE / SILVER", "hex": "#DCDFE3"},
    {"id": "gray", "label": "GRAY / TITANIUM", "hex": "#8E949E"},
    {"id": "black", "label": "BLACK / CARBON", "hex": "#2D3138"},
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def to_rgb_square(img: Image.Image, size: int) -> Image.Image:
    """透過がある場合は純白背景に合成し、正方形にフィットさせる。"""
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        bg.alpha_composite(rgba)
        rgb = bg.convert("RGB")
    else:
        rgb = img.convert("RGB")

    if rgb.size != (size, size):
        rgb = ImageOps.fit(rgb, (size, size), method=Image.Resampling.LANCZOS)
    return rgb


def rgb_to_hex(rgb: tuple[int, int, int] | list[int]) -> str:
    return "#{:02X}{:02X}{:02X}".format(int(rgb[0]), int(rgb[1]), int(rgb[2]))


def rgb_to_hsl_deg(rgb: tuple[int, int, int]) -> tuple[float, float, float]:
    r, g, b = (c / 255.0 for c in rgb)
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    return round(h * 360.0, 1), round(s * 100.0, 1), round(l * 100.0, 1)


def classify_color(rgb: tuple[int, int, int]) -> str:
    h, s, l = rgb_to_hsl_deg(rgb)
    # 低彩度は無彩色（白・銀 / グレー / 黒）
    if s < 14.0 or (l > 88.0 and s < 24.0) or (l < 16.0 and s < 26.0):
        if l >= 72.0:
            return "white"
        if l <= 28.0:
            return "black"
        return "gray"
    # 有彩色
    if h < 18.0 or h >= 342.0:
        return "red" if l < 64.0 else "pink"
    if h < 42.0:
        return "orange"
    if h < 66.0:
        return "yellow"
    if h < 158.0:
        return "green"
    if h < 200.0:
        return "cyan"
    if h < 252.0:
        return "blue"
    if h < 300.0:
        return "purple"
    return "pink"


def extract_colors(rgb_img: Image.Image) -> dict[str, Any]:
    """
    中央領域と全体から、代表色・アクセント色・パレット3色を自動抽出する。
    背景が白・薄グレーの画像が多いため、アクセント色は彩度重み付きで抽出する。
    """
    small = rgb_img.resize((96, 96), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32)

    # 全体平均輝度
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    brightness = float(lum.mean())

    # 全体から6色量子化でパレット取得
    quant = small.quantize(colors=6, method=Image.Quantize.MEDIANCUT)
    palette_raw = quant.getpalette() or []
    counts = sorted(quant.getcolors() or [], key=lambda x: x[0], reverse=True)
    palette_rgb: list[tuple[int, int, int]] = []
    for _cnt, idx in counts:
        base = idx * 3
        c = (int(palette_raw[base]), int(palette_raw[base + 1]), int(palette_raw[base + 2]))
        if all(sum(abs(c[i] - p[i]) for i in range(3)) > 26 for p in palette_rgb):
            palette_rgb.append(c)
        if len(palette_rgb) >= 3:
            break
    if not palette_rgb:
        palette_rgb = [(200, 200, 200)]

    dominant_rgb = palette_rgb[0]

    # 中央領域 (18%..82%) で彩度重み付きのアクセント色を取得
    h_px, w_px, _ = arr.shape
    center = arr[int(h_px * 0.16) : int(h_px * 0.84), int(w_px * 0.16) : int(w_px * 0.84)]
    flat = center.reshape(-1, 3) / 255.0
    cmax = flat.max(axis=1)
    cmin = flat.min(axis=1)
    delta = cmax - cmin
    sat = np.where(cmax > 1e-5, delta / np.maximum(cmax, 1e-5), 0.0)

    # 中央で十分彩度がある画素を優先
    vivid_mask = (sat > 0.24) & (cmax > 0.15) & (cmax < 0.98)
    if int(vivid_mask.sum()) >= 30:
        vivid_px = flat[vivid_mask]
        vivid_sat = sat[vivid_mask]
        # 最も多い色相ビン (24分割) を選ぶ
        r, g, b = vivid_px[:, 0], vivid_px[:, 1], vivid_px[:, 2]
        d = vivid_px.max(axis=1) - vivid_px.min(axis=1)
        hue = np.zeros_like(d)
        mx = vivid_px.max(axis=1)
        mask_r = (mx == r) & (d > 1e-5)
        mask_g = (mx == g) & (d > 1e-5)
        mask_b = (mx == b) & (d > 1e-5)
        hue[mask_r] = ((g[mask_r] - b[mask_r]) / d[mask_r]) % 6.0
        hue[mask_g] = ((b[mask_g] - r[mask_g]) / d[mask_g]) + 2.0
        hue[mask_b] = ((r[mask_b] - g[mask_b]) / d[mask_b]) + 4.0
        hue_deg = hue * 60.0

        bins = (hue_deg // 15.0).astype(np.int32) % 24
        scores = np.bincount(bins, weights=vivid_sat**1.5, minlength=24)
        best_bin = int(np.argmax(scores))
        # 円周距離1以内のビンをまとめて平均色を取る
        in_bin = (np.abs(bins - best_bin) <= 1) | (np.abs(bins - best_bin) >= 23)
        weights = vivid_sat[in_bin]
        accent_arr = np.average(vivid_px[in_bin], axis=0, weights=weights) * 255.0
        accent_rgb = (int(round(accent_arr[0])), int(round(accent_arr[1])), int(round(accent_arr[2])))
    else:
        accent_rgb = dominant_rgb

    h, s, l = rgb_to_hsl_deg(accent_rgb)
    family = classify_color(accent_rgb)

    return {
        "hex": rgb_to_hex(accent_rgb),
        "rgb": list(accent_rgb),
        "hsl": [h, s, l],
        "hue": h,
        "family": family,
        "dominantHex": rgb_to_hex(dominant_rgb),
        "palette": [rgb_to_hex(c) for c in palette_rgb],
        "brightness": round(brightness, 3),
    }


def main() -> None:
    if not SOURCE_DIR.is_dir():
        raise FileNotFoundError(f"Source directory not found: {SOURCE_DIR}")

    for d in (FULL_DIR, THUMB_DIR, ATLAS_DIR, DATA_DIR):
        d.mkdir(parents=True, exist_ok=True)

    # 厳選フォルダのSHA-256集合を作成（重複があれば除去）
    pickup_hashes: set[str] = set()
    pickup_file_count = 0
    pickup_by_hash: dict[str, list[str]] = defaultdict(list)
    if PICKUP_DIR.is_dir():
        for p in sorted(PICKUP_DIR.iterdir()):
            if p.is_file() and not p.name.startswith(".") and p.suffix.lower() in ALLOWED_EXTS:
                pickup_file_count += 1
                digest = sha256_file(p)
                pickup_hashes.add(digest)
                pickup_by_hash[digest].append(p.name)
    pickup_dup_groups = [v for v in pickup_by_hash.values() if len(v) > 1]

    # メインフォルダの画像をスキャンしてSHA-256重複除去
    source_files = sorted(
        p for p in SOURCE_DIR.iterdir()
        if p.is_file() and not p.name.startswith(".") and p.suffix.lower() in ALLOWED_EXTS
    )

    seen_hashes: dict[str, dict[str, Any]] = {}
    unique_entries: list[dict[str, Any]] = []
    duplicate_groups: list[list[str]] = []
    dup_map: dict[str, list[str]] = defaultdict(list)

    for p in source_files:
        digest = sha256_file(p)
        if digest in seen_hashes:
            dup_map[digest].append(p.name)
            seen_hashes[digest]["aliases"].append(p.name)
            continue
        entry = {
            "path": p,
            "sourceFile": p.name,
            "sourceId": p.stem,
            "sha256": digest,
            "pickup": digest in pickup_hashes,
            "aliases": [],
        }
        seen_hashes[digest] = entry
        unique_entries.append(entry)

    for digest, dup_names in dup_map.items():
        duplicate_groups.append([seen_hashes[digest]["sourceFile"], *dup_names])

    if MAX_ROBOTS is not None:
        unique_entries = unique_entries[:MAX_ROBOTS]

    total = len(unique_entries)
    cells_per_sheet = ATLAS_GRID * ATLAS_GRID
    sheet_count = math.ceil(total / cells_per_sheet)

    atlas_sheets: list[Image.Image] = [
        Image.new("RGB", (ATLAS_SIZE, ATLAS_SIZE), (255, 255, 255))
        for _ in range(sheet_count)
    ]

    # 変換＆メタデータ構築
    robots: list[dict[str, Any]] = []
    family_counts: dict[str, int] = defaultdict(int)

    for idx, entry in enumerate(unique_entries):
        robot_id = f"{idx + 1:03d}"
        with Image.open(entry["path"]) as raw_img:
            full_img = to_rgb_square(raw_img, FULL_SIZE)

        # 1. 高画質JPG (1024x1024, q=90)
        full_rel = f"assets/full/{robot_id}.jpg"
        full_img.save(
            OUT_DIR / full_rel,
            format="JPEG",
            quality=FULL_QUALITY,
            optimize=True,
            progressive=True,
        )

        # 2. 軽量WebPサムネイル (320x320)
        thumb_rel = f"assets/thumbs/{robot_id}.webp"
        thumb_img = full_img.resize((THUMB_SIZE, THUMB_SIZE), Image.Resampling.LANCZOS)
        thumb_img.save(
            OUT_DIR / thumb_rel,
            format="WEBP",
            quality=THUMB_QUALITY,
            method=4,
        )

        # 3. 3Dテクスチャアトラスに配置 (128x128 セル, 16x16/枚)
        sheet_idx = idx // cells_per_sheet
        cell_idx = idx % cells_per_sheet
        col = cell_idx % ATLAS_GRID
        row = cell_idx // ATLAS_GRID
        cell_img = full_img.resize((ATLAS_CELL, ATLAS_CELL), Image.Resampling.LANCZOS)
        atlas_sheets[sheet_idx].paste(cell_img, (col * ATLAS_CELL, row * ATLAS_CELL))

        # 4. 代表色・パレット抽出
        color_info = extract_colors(thumb_img)
        family_counts[color_info["family"]] += 1

        inv_grid = 1.0 / ATLAS_GRID
        robots.append(
            {
                "id": robot_id,
                "index": idx,
                "sourceId": entry["sourceId"],
                "sourceFile": entry["sourceFile"],
                "pickup": entry["pickup"],
                "aliases": entry["aliases"],
                "full": full_rel,
                "thumb": thumb_rel,
                "atlas": {
                    "sheet": sheet_idx,
                    "col": col,
                    "row": row,
                    "u": round(col * inv_grid, 6),
                    "v": round(row * inv_grid, 6),
                    "w": round(inv_grid, 6),
                    "h": round(inv_grid, 6),
                },
                "color": color_info,
                "sha256": entry["sha256"][:16],
            }
        )

        if (idx + 1) % 50 == 0 or idx + 1 == total:
            print(f"[{idx + 1:03d}/{total}] converted")

    # アトラス書き出し
    atlas_paths: list[str] = []
    for s_idx, sheet in enumerate(atlas_sheets):
        rel = f"assets/atlas/atlas_{s_idx}.webp"
        sheet.save(
            OUT_DIR / rel,
            format="WEBP",
            quality=ATLAS_QUALITY,
            method=5,
        )
        atlas_paths.append(rel)

    # メタデータJSON書き出し
    pickup_count = sum(1 for r in robots if r["pickup"])
    metadata = {
        "title": "JUMPING SINGULARITY",
        "total": total,
        "sourceCount": len(source_files),
        "duplicateCount": len(source_files) - total,
        "duplicateGroups": duplicate_groups,
        "pickupSourceCount": pickup_file_count,
        "pickupCount": pickup_count,
        "pickupDuplicateGroups": pickup_dup_groups,
        "atlas": {
            "sheets": atlas_paths,
            "size": ATLAS_SIZE,
            "grid": ATLAS_GRID,
            "cellSize": ATLAS_CELL,
            "cellsPerSheet": cells_per_sheet,
        },
        "colorFamilies": [
            {**cf, "count": family_counts.get(cf["id"], 0)}
            for cf in COLOR_FAMILIES
        ],
        "robots": robots,
    }

    json_path = DATA_DIR / "robots.json"
    with json_path.open("w", encoding="utf-8") as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)

    print("=== BUILD COMPLETE ===")
    print(f"Unique robots: {total} (from {len(source_files)} source files)")
    print(f"Pickup matched: {pickup_count} (from {pickup_file_count} files in 厳選)")
    print(f"Main duplicates removed: {duplicate_groups}")
    print(f"Pickup duplicates noted: {pickup_dup_groups}")
    print(f"Atlas sheets: {atlas_paths}")
    print(f"Color distribution: {dict(sorted(family_counts.items()))}")
    print(f"Metadata JSON: {json_path}")


if __name__ == "__main__":
    main()
