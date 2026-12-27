#!/usr/bin/env python3
"""
JUMPING SINGULARITY — Safe Single-Unit Image Replacement Script

ローカルファイルまたはHTTPS URL（GitHub Issue 添付画像）から
指定番号 (001..333) の以下4箇所を一括で安全に更新する:
  1. assets/full/{id}.jpg (1024x1024, JPG q90)
  2. assets/thumbs/{id}.webp (320x320, WebP q82)
  3. assets/atlas/atlas_{sheet}.webp (該当1セル 128x128 のみ貼り替え)
  4. data/robots.json (代表色再抽出・colorFamilies再集計・challenger/updatedAt/votes/rank/floor更新)

非対応形式・破損・解像度不足などの場合は終了コード 2 を返し、
--result-json にユーザー向けの丁寧な日本語「ごめんね」メッセージを書き出す。
"""

from __future__ import annotations

import argparse
import colorsys
import datetime as dt
import io
import json
import sys
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from recalc_ranking import recalc_ranking

ROOT_DIR = Path(__file__).resolve().parent.parent
ROBOTS_JSON = ROOT_DIR / "data" / "robots.json"

FULL_SIZE = 1024
FULL_QUALITY = 90
THUMB_SIZE = 320
THUMB_QUALITY = 82
ATLAS_CELL = 128
ATLAS_QUALITY = 84

MIN_DIM = 200
MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024  # 15MB
SUPPORTED_FORMATS = {"PNG", "JPEG", "WEBP", "BMP", "GIF"}


def write_result(path: Path | None, payload: dict[str, Any]) -> None:
    if not path:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def fail_friendly(message: str, result_path: Path | None, code: int = 2) -> None:
    write_result(result_path, {"ok": False, "reason": message})
    print(message, file=sys.stderr)
    sys.exit(code)


def normalize_unit_id(raw: str, total: int) -> str | None:
    digits = "".join(ch for ch in raw.strip() if ch.isdigit())
    if not digits:
        return None
    num = int(digits)
    if num < 1 or num > total:
        return None
    return f"{num:03d}"


def load_source_bytes(source: str, result_path: Path | None) -> bytes:
    if source.startswith(("http://", "https://")):
        if not source.startswith("https://"):
            fail_friendly(
                "ごめんね！セキュリティのため HTTPS の画像リンクだけ対応しているよ。",
                result_path,
            )
        req = urllib.request.Request(
            source,
            headers={"User-Agent": "jumping-singularity-bot/1.0"},
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                content_length = resp.headers.get("Content-Length")
                if content_length and int(content_length) > MAX_DOWNLOAD_BYTES:
                    fail_friendly(
                        "ごめんね！ファイルサイズが大きすぎるみたい（15MB以下にして試してね）。",
                        result_path,
                    )
                chunks = []
                read_bytes = 0
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    read_bytes += len(chunk)
                    if read_bytes > MAX_DOWNLOAD_BYTES:
                        fail_friendly(
                            "ごめんね！ファイルサイズが大きすぎるみたい（15MB以下にして試してね）。",
                            result_path,
                        )
                    chunks.append(chunk)
                return b"".join(chunks)
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as exc:
            fail_friendly(
                f"ごめんね！画像URLの読み込みに失敗しちゃった（{exc}）。Issueに画像を直接ドラッグ＆ドロップで貼り直してみてね。",
                result_path,
            )

    p = Path(source)
    if not p.is_file():
        fail_friendly(f"ごめんね！画像ファイルが見つからなかったよ: {source}", result_path)
    if p.stat().st_size > MAX_DOWNLOAD_BYTES:
        fail_friendly(
            "ごめんね！ファイルサイズが大きすぎるみたい（15MB以下にして試してね）。",
            result_path,
        )
    return p.read_bytes()


def to_rgb_square(img: Image.Image, size: int) -> Image.Image:
    # GIF等は1フレーム目を静止画化
    if getattr(img, "is_animated", False):
        img.seek(0)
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
    if s < 14.0 or (l > 88.0 and s < 24.0) or (l < 16.0 and s < 26.0):
        if l >= 72.0:
            return "white"
        if l <= 28.0:
            return "black"
        return "gray"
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
    small = rgb_img.resize((96, 96), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32)

    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    brightness = float(lum.mean())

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
    h_px, w_px, _ = arr.shape
    center = arr[int(h_px * 0.16) : int(h_px * 0.84), int(w_px * 0.16) : int(w_px * 0.84)]
    flat = center.reshape(-1, 3) / 255.0
    cmax = flat.max(axis=1)
    cmin = flat.min(axis=1)
    delta = cmax - cmin
    sat = np.where(cmax > 1e-5, delta / np.maximum(cmax, 1e-5), 0.0)

    vivid_mask = (sat > 0.24) & (cmax > 0.15) & (cmax < 0.98)
    if int(vivid_mask.sum()) >= 30:
        vivid_px = flat[vivid_mask]
        vivid_sat = sat[vivid_mask]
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
    parser = argparse.ArgumentParser(description="Replace a single robot unit image safely.")
    parser.add_argument("--unit", required=True, help="Target unit number (1..333)")
    parser.add_argument("--input", required=True, help="Local file path or HTTPS image URL")
    parser.add_argument("--challenger", default=None, help="GitHub username or challenger name")
    parser.add_argument("--note", default=None, help="Optional challenger note")
    parser.add_argument("--bump-votes", type=int, default=1, help="Votes to add on replacement")
    parser.add_argument("--dry-run", action="store_true", help="Validate only without modifying files")
    parser.add_argument("--result-json", type=Path, default=None, help="Optional JSON output path")
    args = parser.parse_args()

    data = json.loads(ROBOTS_JSON.read_text(encoding="utf-8"))
    total = int(data.get("total", len(data["robots"])))

    unit_id = normalize_unit_id(args.unit, total)
    if not unit_id:
        fail_friendly(
            f"ごめんね！ロボット番号「{args.unit}」が見つからなかったよ。001〜{total:03d} の間で指定してね。",
            args.result_json,
        )

    robot = next((r for r in data["robots"] if r["id"] == unit_id), None)
    if not robot:
        fail_friendly(
            f"ごめんね！UNIT #{unit_id} のデータが見つからなかったよ。",
            args.result_json,
        )

    raw_bytes = load_source_bytes(args.input, args.result_json)

    try:
        with Image.open(io.BytesIO(raw_bytes)) as raw_img:
            fmt = (raw_img.format or "").upper()
            if fmt not in SUPPORTED_FORMATS:
                fail_friendly(
                    f"ごめんね！対応していないファイル形式（{fmt or '不明'}）だったよ。PNG / JPG / WebP 形式の画像で試してみてね。",
                    args.result_json,
                )
            w, h = raw_img.size
            if w < MIN_DIM or h < MIN_DIM:
                fail_friendly(
                    f"ごめんね！画像サイズが少し小さすぎるみたい（{w}×{h}px）。{MIN_DIM}×{MIN_DIM}px以上の画像で挑戦してね！",
                    args.result_json,
                )
            full_img = to_rgb_square(raw_img, FULL_SIZE)
    except (UnidentifiedImageError, OSError, SyntaxError):
        fail_friendly(
            "ごめんね！対応していないファイル形式（または読み込めない画像）でした。PNG / JPG / WebP 形式の画像で試してみてね。",
            args.result_json,
        )

    thumb_img = full_img.resize((THUMB_SIZE, THUMB_SIZE), Image.Resampling.LANCZOS)
    cell_img = full_img.resize((ATLAS_CELL, ATLAS_CELL), Image.Resampling.LANCZOS)
    color_info = extract_colors(thumb_img)

    if args.dry_run:
        result = {
            "ok": True,
            "dryRun": True,
            "unit": unit_id,
            "sourceSize": [w, h],
            "format": fmt,
            "color": color_info,
            "message": f"UNIT #{unit_id} への差し替えチェックOK！（{fmt} {w}×{h}px → {color_info['family']} {color_info['hex']}）",
        }
        write_result(args.result_json, result)
        print(result["message"])
        return

    # 1. 高画質JPG更新
    full_path = ROOT_DIR / robot["full"]
    full_img.save(full_path, format="JPEG", quality=FULL_QUALITY, optimize=True, progressive=True)

    # 2. 軽量WebPサムネイル更新
    thumb_path = ROOT_DIR / robot["thumb"]
    thumb_img.save(thumb_path, format="WEBP", quality=THUMB_QUALITY, method=4)

    # 3. 3Dアトラス該当セル更新
    atlas_info = robot["atlas"]
    sheet_rel = data["atlas"]["sheets"][atlas_info["sheet"]]
    atlas_path = ROOT_DIR / sheet_rel
    with Image.open(atlas_path) as sheet_im:
        sheet_rgb = sheet_im.convert("RGB")
        col = int(atlas_info["col"])
        row = int(atlas_info["row"])
        sheet_rgb.paste(cell_img, (col * ATLAS_CELL, row * ATLAS_CELL))
        sheet_rgb.save(atlas_path, format="WEBP", quality=ATLAS_QUALITY, method=5)

    # 4. メタデータ更新 & ランキング再計算
    robot["color"] = color_info
    robot["votes"] = int(robot.get("votes", 0)) + max(0, int(args.bump_votes))
    if args.challenger:
        robot["challenger"] = args.challenger
    robot["updatedAt"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    fam_counts = Counter(r.get("color", {}).get("family", "") for r in data["robots"])
    for cf in data.get("colorFamilies", []):
        cf["count"] = fam_counts.get(cf["id"], 0)

    recalc_ranking(data)
    ROBOTS_JSON.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    result = {
        "ok": True,
        "unit": unit_id,
        "floor": robot["floor"],
        "rank": robot["rank"],
        "votes": robot["votes"],
        "color": color_info,
        "message": (
            f"UNIT #{unit_id} の差し替えが完了しました！"
            f"現在 **F-{robot['floor']}（RANK #{robot['rank']}）** です。\n"
            f"数分後に https://torusk.github.io/jumping-singularity/?unit={unit_id} で確認できます！"
        ),
    }
    write_result(args.result_json, result)
    print(result["message"])


if __name__ == "__main__":
    main()
