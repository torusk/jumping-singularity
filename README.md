# JUMPING SINGULARITY

全333体のAIミニロボットを純白〜プラチナホワイトの3D空間で探索し、**短縮URLを貼るだけで Muse のアバターに変身できる** WebGL ギャラリー ＆ **333階 RANKING TOWER**。

公開URL：https://torusk.github.io/jumping-singularity/

## 主な機能
- **4モード3Dモーフィング**（Three.js / 2ドローコール `InstancedMesh` 最適化）
  - `HELIX`：**333階 RANKING TOWER**（1F〜333F、上にスクロールするほど上位ランカーへ近づく）
  - `ZERO-G`：無重力フィールド（カーソル反応揺らぎ）
  - `SPHERE`：色相順に並ぶ巨大浮遊球体
  - `INDEX`：ALL（333体）/ FAV（お気に入り）・色フィルター・ランキング順ソート・ID検索対応一覧
- **RANDOM JUMP（相棒召喚）**：カメラが3D空間を飛び回ってランダムな1体にズームイン着地
- **TOWER DUEL（3D 1vs1 ランダム対戦）**：いま見ている `HELIX` / `ZERO-G` / `SPHERE` 空間から2体が飛び出し、直感の2択で対戦。`VERSUS` / `SURVIVAL`（勝ち抜き連勝）対応・リアルタイム Elo レーティングで333階タワーの順位がその場で変動（ブラウザ保存）
- **マイお気に入り（`FAV ★`）**：ブラウザ保存（`localStorage`）で3D空間＆一覧にリアルタイム連動
- **フロストホワイト検査カード**：
  - `1:1原寸` / `Muse丸アイコン`（大・中・小サイズ）切替
  - カラーチップ ＆ テイスト変身チップ（`そのまま` / `ドット絵風` / `立体フィギュア` / `ゆるイラスト` / `パステル水彩` / `メカ強化`）
  - 短縮URL自動生成（`is.gd`＋キャッシュ＋直接URLフォールバック）＆ **「Muse用 変身メッセージをコピー」**
  - `?unit=022` 形式のダイレクトシェアリンク
  - **GitHub Issue 挑戦リンク**（承認で自動反映）

## GitHub による画像差し替え & ランキング更新
1. ロボットの検査カードにある **「この枠に画像で挑戦する (GitHub) ↗」**（または Issue テンプレート `challenge-unit.yml`）から、対象番号と PNG / JPG / WebP 画像（200×200px以上・15MB以下）を投稿
2. オーナーが Issue に `approved` ラベルを付けると、GitHub Actions（`approve-challenge.yml`）が `scripts/replace_unit.py` を実行
3. 正常なら `full/`・`thumbs/`・`atlas/`・`robots.json` の4箇所を自動更新＆プッシュして完了コメント＆クローズ。非対応形式や小さすぎる場合は「ごめんね」コメント＋`needs-fix` ラベルで案内
4. `sync-ranking.yml` が `vote` / `challenge` Issue の 👍 リアクションを定期集計し、333階の順位を再計算

### ローカルで1体差し替えるコマンド
```bash
uv run --offline --with pillow --with numpy python3 scripts/replace_unit.py --unit 022 --input path/to/image.png --challenger torusk
```

## 利用ガイドライン
- **OK**: Muse等のアバター利用、色変え・テイスト変換・アレンジ
- **クレジット**: 不要
- **NG**: 元画像データの再配布・販売

## バージョン履歴
- `v1.0` — 338体・JPG保存ボタン・PICKUP 91・短縮URLコピー
- `v1.1` — 333体化・JPG保存ボタン削除・マイお気に入り（`FAV ★`）・テイスト変身チップ・`?unit=XXX` シェア・OGP / ファビコン
- `v1.2` — 333階 RANKING TOWER 基盤・`replace_unit.py` / `recalc_ranking.py`・GitHub Issue 自動差し替え＆ランキング集計ワークフロー
- `v1.3` — 3D TOWER DUEL（1vs1 ランダム対戦アリーナ・SURVIVAL 連勝・リアルタイム Elo ランキング再編）
- `v1.4` — DUEL 長押しロックオン（チャージリング）、`この子に決定 ↗` / `★ キープ` ボタン常設、勝者バナーからの救済オープン
- `v1.5` — `VS DUEL` を主役ボタン化、「勝ち」→「推す」＆推すと自動 `FAV ★` 登録
