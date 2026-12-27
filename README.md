# JUMPING SINGULARITY

全338体のAIミニロボットを純白〜プラチナホワイトの3D空間で探索し、Museのアバター素材として高画質JPG＆プロンプト付きで保存できるWebGLギャラリー。

## 主な機能
- **4モード3Dモーフィング**（Three.js / 2ドローコール `InstancedMesh` 最適化）
  - `HELIX`：白亜の3D螺旋タワー（スクロール上昇＆遠心力・右端高度ルーラー連動）
  - `ZERO-G`：無重力フィールド（カーソル反応揺らぎ）
  - `SPHERE`：色相順に並ぶ巨大浮遊球体
  - `INDEX`：ALL（338体）/ PICKUP（91体）・色ファミリー・ID検索・ソート対応一覧
- **RANDOM JUMP（相棒召喚）**：カメラが3D空間を飛び回ってランダムな1体にズームイン着地
- **精密アルミ＆オレンジ機械式ダイヤル**：ドラッグ回転・クリック・ホイール操作＋Web Audio API機械音（ON/OFF対応）
- **フロストホワイト検査カード**：`1:1原寸` / `Muse丸アイコン`（大・中・小サイズ）切替、カラーチップ連動Museプロンプト、高画質JPG（1024px）ワンクリック保存

## 利用ガイドライン
- **OK**: Muse等のアバター利用、色変え・改変・アレンジ
- **クレジット**: 不要
- **NG**: 元画像データの再配布・販売

## ローカルプレビュー
```bash
python3 -m http.server 8765
```
ブラウザで `http://localhost:8765/` を開いてください。

## GitHub Pages 公開手順
1. リポジトリを Public に切り替えるか、プランに応じた Pages 設定を開く
2. **Settings → Pages → Build and deployment** で Source: `Deploy from a branch`、Branch: `main` / `/ (root)` を選択
3. `https://torusk.github.io/jumping-singularity/` で公開

## アセット再生成（Step 1）
```bash
uv run --offline --with pillow --with numpy python3 scripts/build_assets.py
```
元画像フォルダは読み取り専用で、一切変更されません。
