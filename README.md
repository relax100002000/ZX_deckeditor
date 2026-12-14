# ZX_deckeditor

Author: ZZZ

Z/X -Zillions of enemy X- 的組牌器，以 WIXOSS_deckeditor 系列（WIXOSS → WWB → WS）為基礎改寫。

> 卡片資料與卡圖來自 [Z/X カードリスト](https://haronomagia.com/zxcard/)（287 商品、17059 張，2026/12/13 取得）。

## 使用方式
直接用瀏覽器開啟 `index.html`。

- 右側搜尋結果點一下 → 加入（依種類自動放進メインデッキ／デュナミス／プレイヤー）；牌組中點一下 → 移除；牌組中右鍵 → 再加一張
- 滑鼠移到卡片上顯示大圖與效果；按住 ALT 可鎖定預覽
- 篩選：種類（マーカー預設不顯示）・コスト・色（混色卡只要有一色勾選就會顯示）・収録・弾・種族・アイコン・商品・關鍵字
- Deck Code：匯出／匯入牌組代碼、下載 CSV、存到 Deck List (localStorage)
- Deck View／Card List：檢視整副牌組
- Comment：每張卡可寫備註 (按「更新」儲存)，可匯出／匯入 JSON

## 構築ルール (加卡時檢查)
- メインデッキ 50 枚ちょうど（スタートカードを含む）
- 同じカード名は 4 枚まで（メインデッキ・デュナミスそれぞれ）
- イグニッションアイコンを持つカードは 20 枚ちょうど（超過時擋下，50 枚時未滿 20 會提示）
- ライフリカバリー／ヴォイドブリンガーを持つカードはそれぞれ 4 枚まで
- デュナミス 16 枚まで：ゼクス エクストラ／ゼクス オーバーブースト（上部）／シフト／イベント エクストラ
- プレイヤー 1 枚まで（入れなくてもよい）
- 封神指定：使用不可／伝説指定：1 枚まで（`js/ban_list.js`，由 Z/X カードリスト各卡備考欄自動產生）
- ※アセンション → メインデッキ、アセンション エクストラ／プレイヤー エクストラ → デュナミス 為暫定，待官方總合規則確認

## 資料
- `js/card_info.js`：欄位定義、卡圖網址 (`IMG_BASE` = haronomagia.com/zxcard/images/)
- `js/series_info.js`：収録分類 (SERIES) 與弾名 (SET_NAMES)（自動產生）
- `js/zx_common.js`：種類・色・アイコン
- `data/zx_*.js`：各収録分類的卡片 (`zxAddData(檔名, rows, 異圖)`)，選到時才載入
  - IG / B26～B51 / B01～B25 / E / G / スタートダッシュ・構築済み / ZP / プロモ / その他
- 欄位：ID / NAME / KANA / KIND / COLOR (混色為「赤黒」) / COST / POWER / RACE (/ 區隔) / ICON (ig lr vb evol start) / RARE / PRODUCT / TEXT / FLAVOR / SRC / ILLUST / LIFE
- 異圖：ホロ版 (`卡號_h`)、同卡號不同卡圖 (`卡號-P1`…)
- 搜尋結果用縮圖 (`thumb/`)，預覽用原圖 (`real/`)

## 更新卡片資料
1. 瀏覽器開 https://haronomagia.com/zxcard/ ，在 DevTools Console 貼上 `tools/scrape_console.js` 執行（約 2～3 分鐘），會下載 `zx_raw.json`
2. `python tools/build_data.py <zx_raw.json 路徑>` → 重新產生 `data/zx_*.js`、`js/series_info.js`、`js/ban_list.js`

## Release note
20261214 v1.01
1. 圓餅圖（コスト／色／アイコン）各區塊顯示張數
2. 篩選區「商品」改為獨立一行
3. deckeditor_portal 加入 Z/X 連結

20261213 v1.00
1. 全卡收錄：資料來源改為 Z/X カードリスト (haronomagia.com/zxcard)，287 商品・17059 張＋異圖 3441 張（ホロ／パラレル）
2. 封神／伝説指定改由該站備考欄自動產生（封神 50・伝説 13）
3. 新增マーカー篩選（マーカーはデッキに入れられない）、プレイヤーのライフ表示、≪自≫≪起≫等・コスト色の強調、∞ コスト的排序
4. 搜尋結果改用縮圖；`tools/` 加入抓取腳本與轉換程式

20261126 v0.10
1. First release (beta)：介面、篩選、メインデッキ／デュナミス／プレイヤー三區、構築ルール檢查（50 枚・同名 4 枚・IG 20 枚・LR／VB 各 4 枚・デュナミス 16 枚・プレイヤー 1 枚・封神／伝説指定）、圖表（コスト／色／アイコン）、牌組存讀、Comment、黑暗模式、ALT 鎖定預覽
2. 卡片資料：測試用 15 張（官網維護中，無卡圖時顯示文字版卡片）
