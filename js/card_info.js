/*
	Z/X -Zillions of enemy X- card data (index)
	カードデータ：Z/X カードリスト (https://haronomagia.com/zxcard/) から取得 (tools/ 参照)
	各収録分類のカードは data/<file>.js (選んだときに読み込む)，収録分類と弾名は js/series_info.js
*/

const ID = 0;		// カード番号 (IG14-034 …)
const NAME = 1;		// カード名
const KANA = 2;		// 読み
const KIND = 3;		// 種類 (ゼクス / イベント / プレイヤー / ゼクス エクストラ / シフト / マーカー …)
const COLOR = 4;	// 色 (赤 / 青 / 白 / 黒 / 緑 / 無，混色は「赤黒」)
const COST = 5;		// コスト
const POWER = 6;	// パワー
const RACE = 7;		// 種族 (/区切り)
const ICON = 8;		// アイコン (空白区切り: ig / lr / vb / evol / start)
const RARE = 9;		// レアリティ
const PRODUCT = 10;	// 収録パック
const TEXT = 11;	// テキスト (<br> 改行)
const FLAVOR = 12;	// フレーバー
const SRC = 13;		// 卡圖 (IMG_BASE + SRC)
const ILLUST = 14;	// イラストレーター
const LIFE = 15;	// ライフ (プレイヤー)

const IMG_BASE = "https://haronomagia.com/zxcard/images/";

var cardData = [];
var ALT_ART = {};
