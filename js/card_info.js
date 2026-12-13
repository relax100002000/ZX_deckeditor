/*
	Z/X -Zillions of enemy X- card data (index)
	※公式サイト (zxtcg.com) が 2026/10 からメンテナンス中のため、現在はテスト用サンプルのみ。
	  復旧後に公式カードリストから全カードを取得し、data/<file>.js を生成する予定。
	各収録分類の卡片在 data/<file>.js (選到時才載入)
*/

const ID = 0;		// カード番号 (IG14-034 …)
const NAME = 1;		// カード名
const KANA = 2;		// 読み
const KIND = 3;		// 種類 (ゼクス / イベント / プレイヤー / ゼクス エクストラ / シフト …)
const COLOR = 4;	// 色 (赤 / 青 / 白 / 黒 / 緑 / 無，混色は「赤黒」)
const COST = 5;		// コスト
const POWER = 6;	// パワー
const RACE = 7;		// 種族 (/区切り)
const ICON = 8;		// アイコン (空白区切り: ig / lr / vb / evol / start)
const RARE = 9;		// レアリティ
const PRODUCT = 10;	// 収録商品名
const TEXT = 11;	// テキスト (<br> 改行)
const FLAVOR = 12;	// フレーバー
const SRC = 13;		// 卡圖 (IMG_BASE + SRC，空白 = 文字版卡圖)
const ILLUST = 14;	// イラストレーター
const BAN = 15;		// (予備)

const IMG_BASE = "https://www.zxtcg.com/card/card_img/";

// 収録分類：[名稱, [弾コード...], 資料檔, [弾コード接頭字母...]]
const SERIES = [
	["テスト用サンプル", ["IG06", "IG14", "B34", "B45", "E44", "C05", "PR06"], "zx_sample", []]
];

var cardData = [];
var ALT_ART = {};
