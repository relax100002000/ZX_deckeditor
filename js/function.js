/*
	Z/X -Zillions of enemy X- Deck Builder
	based on WIXOSS_deckeditor (同系列組牌器：WIXOSS → WWB → WS → Z/X)

	構築ルール (加卡時檢查)
	- メインデッキ：50枚ちょうど (スタートカードを含む)
	- 同じカード名は4枚まで (デッキ・デュナミスそれぞれ)
	- イグニッションアイコンを持つカードは20枚ちょうど
	- ライフリカバリー／ヴォイドブリンガーを持つカードはそれぞれ4枚まで
	- デュナミス：16枚まで (ゼクス エクストラ／ゼクス オーバーブースト(上部)／シフト／イベント エクストラ …)
	- プレイヤー：1枚まで (入れなくてもよい)
	- 封神指定：使用不可／伝説指定：1枚まで (js/ban_list.js)
*/

const DECK_MAX = 50;
const DYNAMIS_MAX = 16;
const PLAYER_MAX = 1;
const SAME_NAME_MAX = 4;
const IG_COUNT = 20;
const LR_MAX = 4;
const VB_MAX = 4;
const PAGE_SIZE = 10;

const DECK_LIST_KEY = "ZXDeckNameList";
const DECK_KEY_PREFIX = "ZX_deck_";
const COMMENT_SUFFIX = "_ZXcomment";
const DARK_KEY = "zx_dark_mode";

// KIND_ORDER / COLOR_* / ICON_NAME / SET_NAMES → js/zx_common.js

// 収録分類 (イグニッションパック、ブースターパック…) → 弾コード：js/card_info.js 的 SERIES
const SERIES_LIST = (typeof SERIES !== 'undefined') ? SERIES : [];

var cardById = {};
var rdeckArr = [];
var page = 0;

var deckArr = [];	// メインデッキ＋デュナミス＋プレイヤー (zoneOf で区別)

var deckNamelist = [];

var costobj = null, colorobj = null, iconobj = null;

// 日文介面 (保留 L() 以便日後加入其他語言)
function L(jp, tw) { return jp; }

/* ========================================================= */
/*  Init                                                      */
/* ========================================================= */

// function.js is loaded before jQuery, so wait for DOMContentLoaded instead of $(document).ready
window.addEventListener('DOMContentLoaded', function() {
	buildFilterControls();
	buildDeckSlots();
	buildResultSlots();
	buildCharts();
	showInfotable(null);

	document.getElementById('fileinput').addEventListener('change', readSingleFile, false);
	document.getElementById('commentFileinput').addEventListener('change', readSingleCommentFile, false);

	$("#textsearch").keydown(function(event) {
		if(event.keyCode == 13) search();
	});
	$("#selectTitle, #selectRace, #selectIcon, #selectProduct, #selectCost").change(search);

	onloaddeck();
	showAlldeck();
	updateDarkModeButton();
	applyDarkModeImages();

	var last = "";
	try { last = localStorage.getItem(LAST_TITLE_KEY) || ""; } catch(e) {}
	var si = SERIES_LIST.findIndex(function(s) { return s[2] == last; });
	if(si < 0) si = 0;
	if(SERIES_LIST[si])
	{
		$("#selectSeries").val("s" + si);
		onSeriesChange();
	}
	else search();
});

/* ========================================================= */
/*  収録分類別資料檔 (data/<file>.js) 的動態載入                  */
/* ========================================================= */

const LAST_TITLE_KEY = "zx_last_series";
var loadedFiles = {}, loadingFiles = {};

// data/<file>.js 呼叫：加入卡片與パラレル
function zxAddData(file, rows, alt)
{
	for(var i = 0; i < rows.length; i++)
	{
		if(cardById[rows[i][ID]]) continue;
		cardById[rows[i][ID]] = rows[i];
		cardData.push(rows[i]);
	}
	for(var b in (alt || {})) if(!ALT_ART[b]) ALT_ART[b] = alt[b];
	loadedFiles[file] = true;
	buildAltIndex();
	productAbbrCache = null;
	banIndex = null;
}

function loadTitleFiles(files, cb)
{
	var need = files.filter(function(f) { return f && !loadedFiles[f]; });
	if(!need.length) { if(cb) cb(); return; }
	var left = need.length;
	$("#loadingMsg").text("読み込み中…");
	need.forEach(function(f) {
		var done = function() {
			if(--left == 0)
			{
				$("#loadingMsg").text("");
				refreshAfterLoad();
				if(cb) cb();
			}
		};
		if(loadingFiles[f]) { loadingFiles[f].push(done); return; }
		loadingFiles[f] = [done];
		var s = document.createElement("script");
		s.src = "data/" + f + ".js?v=" + Date.now();
		s.onload = s.onerror = function() {
			if(!loadedFiles[f]) toast("Failed to load data/" + f + ".js");
			var cbs = loadingFiles[f]; delete loadingFiles[f];
			cbs.forEach(function(x) { x(); });
		};
		document.head.appendChild(s);
	});
}

function refreshAfterLoad()
{
	var keep = {
		series: $("#selectSeries").val(), title: $("#selectTitle").val(), race: $("#selectRace").val(),
		icon: $("#selectIcon").val(), product: $("#selectProduct").val()
	};
	buildFilterControls();
	$("#selectSeries").val(keep.series); buildTitleOptions();
	$("#selectTitle").val(keep.title);
	$("#selectRace").val(keep.race); if(!$("#selectRace").val()) $("#selectRace").val("0");
	$("#selectIcon").val(keep.icon); if(!$("#selectIcon").val()) $("#selectIcon").val("0");
	$("#selectProduct").val(keep.product); if(!$("#selectProduct").val()) $("#selectProduct").val("0");
}

// 卡號 → 該弾的資料檔 (例: IG14-034 → IG14 → イグニッションパック)
function setOfId(id) { return String(id).trim().split("-")[0]; }

function fileForCode(code)
{
	var t = setOfId(code);
	for(var i = 0; i < SERIES_LIST.length; i++) if(SERIES_LIST[i][1].indexOf(t) != -1) return SERIES_LIST[i][2];
	// 弾コードが未登録でも接頭字母 (IG / B / E …) で判斷
	var p = t.replace(/\d+$/, "");
	for(i = 0; i < SERIES_LIST.length; i++) if((SERIES_LIST[i][3] || []).indexOf(p) != -1) return SERIES_LIST[i][2];
	return null;
}

function filesForCodeText(text)
{
	var files = [];
	String(text || "").replace(/\r/g, "").split(/[\n,]/).forEach(function(x) {
		x = x.replace(/^[dp]:/, "");
		var f = fileForCode(x);
		if(f && files.indexOf(f) == -1) files.push(f);
	});
	return files;
}

function hideInfo()
{
	$('#cardinformation').css('visibility', 'hidden');
}

function escapeHtml(s)
{
	return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* ========================================================= */
/*  Card helpers                                              */
/* ========================================================= */

// 種類 → 置き場：main (メインデッキ) / dyna (デュナミス) / player (プレイヤー) / none (デッキに入れられない)
function zoneOf(c)
{
	var k = c[KIND];
	if(DYNAMIS_KINDS.indexOf(k) != -1) return "dyna";
	if(k == "プレイヤー") return "player";
	if(MAIN_KINDS.indexOf(k) != -1) return "main";
	return "none";
}
function isZX(c) { return /^ゼクス/.test(c[KIND]); }
function isCX(c) { return false; }	// (異圖選擇器用：Z/X 沒有橫向卡)

function raceList(c) { return c[RACE] ? c[RACE].split("/") : []; }
function iconList(c) { return c[ICON] ? c[ICON].split(" ") : []; }
function hasIcon(c, i) { return iconList(c).indexOf(i) != -1; }

// 色：「赤黒」のような混色は1文字ずつ
function colorList(c) { return c[COLOR] ? c[COLOR].split("") .filter(function(x) { return COLOR_HEX[x]; }) : []; }
function colorKey(c) { var l = colorList(c); return l.length > 1 ? "混" : (l[0] || "無"); }
function colorBg(c)
{
	var l = colorList(c);
	if(l.length <= 1) return COLOR_HEX[l[0]] || COLOR_HEX["無"];
	return "linear-gradient(90deg," + l.map(function(x) { return COLOR_HEX[x]; }).join(",") + ")";
}
function colorChip(c) { return "<i class='color-chip' style='background:" + colorBg(c) + "'></i>"; }

function titleLabel(code)
{
	var n = SET_NAMES[code];
	return n ? "[" + code + "] " + n : code;
}

function productLabel(code)
{
	return code || "";
}

var productAbbrCache = null;
function productAbbr(code) { return ""; }

// 商品選單：已載入的卡片的収録商品
function productCodes()
{
	var list = [];
	for(var i = 0; i < cardData.length; i++)
	{
		var p = cardData[i][PRODUCT];
		if(p && list.indexOf(p) == -1) list.push(p);
	}
	return list.sort();
}

function buildFilterControls()
{
	var i, str;

	// 収録分類
	var series = SERIES_LIST;
	str = "<option value=\"0\">--All 収録--</option>";
	for(i = 0; i < series.length; i++) str += "<option value=\"s" + i + "\">" + escapeHtml(series[i][0]) + "</option>";
	$("#selectSeries").html(str);
	buildTitleOptions();

	// 種族
	var races = [];
	for(i = 0; i < cardData.length; i++)
	{
		var rs = raceList(cardData[i]);
		for(var k = 0; k < rs.length; k++) if(races.indexOf(rs[k]) == -1) races.push(rs[k]);
	}
	races.sort();
	str = "<option value=\"0\">--All 種族--</option>";
	for(i = 0; i < races.length; i++) str += "<option value=\"" + escapeHtml(races[i]) + "\">[" + escapeHtml(races[i]) + "]</option>";
	$("#selectRace").html(str);

	// アイコン
	str = "<option value=\"0\">--All アイコン--</option><option value=\"none\">アイコンなし</option>";
	ICON_ORDER.forEach(function(k) { str += "<option value=\"" + k + "\">" + escapeHtml(ICON_NAME[k]) + "</option>"; });
	$("#selectIcon").html(str);

	// 商品
	str = "<option value=\"0\">--All Product--</option>";
	var pcs = productCodes();
	for(i = 0; i < pcs.length; i++) str += "<option value=\"" + escapeHtml(pcs[i]) + "\">" + escapeHtml(pcs[i]) + "</option>";
	$("#selectProduct").html(str);
}

// 弾 (小分類)：依選擇的収録分類列出已載入的弾
function buildTitleOptions()
{
	var sel = seriesOf($("#selectSeries").val());
	var codes = [];
	for(var i = 0; i < cardData.length; i++)
	{
		var s = setOfId(cardData[i][ID]);
		if(codes.indexOf(s) != -1) continue;
		if(sel && sel[1].indexOf(s) == -1 && (sel[3] || []).indexOf(s.replace(/\d+$/, "")) == -1) continue;
		codes.push(s);
	}
	codes.sort(function(a, b) { return setKey(a) < setKey(b) ? -1 : 1; });
	var keep = $("#selectTitle").val();
	var str = "<option value=\"0\">--All 弾--</option>";
	for(i = 0; i < codes.length; i++) str += "<option value=\"" + escapeHtml(codes[i]) + "\">" + escapeHtml(titleLabel(codes[i])) + "</option>";
	$("#selectTitle").html(str);
	$("#selectTitle").val(codes.indexOf(keep) != -1 ? keep : "0");
}
function setKey(s) { return s.replace(/\d+/g, function(d) { return ("0000" + d).slice(-4); }); }

function seriesOf(v)
{
	if(!v || v == "0") return null;
	return SERIES_LIST[+String(v).slice(1)] || null;
}

function onSeriesChange()
{
	var sel = seriesOf($("#selectSeries").val());
	if(sel) { try { localStorage.setItem(LAST_TITLE_KEY, sel[2]); } catch(e) {} }
	var files = sel ? [sel[2]] : SERIES_LIST.map(function(s) { return s[2]; });
	loadTitleFiles(files, function() { buildTitleOptions(); search(); });
}

/* ========================================================= */
/*  Slots                                                     */
/* ========================================================= */

// 牌組分三區：メインデッキ (deck_i)、デュナミス (dyna_j)、プレイヤー (player_0)
// deckArr 排序後依 main → dyna → player 排列 (zoneRank)
function slotImg(id, w, h)
{
	return "<img id=\"" + id + "\" class=\"deck-slot card-img\" width=\"" + w + "px\" height=\"" + h + "px\" src=\"img/empty.jpg\" alt=\"\"" +
		" onmouseover=\"onmouseShow(this, 'deck');\"" +
		" onclick=\"delSlot(this);\"" +
		" oncontextmenu=\"addDeck(this); return false;\">";
}

function buildDeckSlots()
{
	var str = "";
	for(var i = 0; i < DECK_MAX; i++)
	{
		str += slotImg("deck_" + i, 86, 120);
		if(i % 10 == 9 && i != DECK_MAX - 1) str += "<br>";
	}
	$("#deckZone").html(str);

	str = "";
	for(i = 0; i < DYNAMIS_MAX; i++)
	{
		str += slotImg("dyna_" + i, 66, 92);
		if(i == 7) str += "<br>";
	}
	$("#dynaZone").html(str);
	$("#playerZone").html(slotImg("player_0", 66, 92));
}

function zoneCards(z) { return deckArr.filter(function(c) { return zoneOf(c) == z; }); }

// 牌組格子 id → deckArr 的 index (空格子回傳 -1)
function slotIndex(id)
{
	var m = id ? String(id).match(/^(deck|dyna|player)_(\d+)$/) : null;
	if(!m) return -1;
	var z = m[1] == "deck" ? "main" : m[1];
	var n = -1, i = +m[2];
	for(var k = 0; k < deckArr.length; k++)
	{
		if(zoneOf(deckArr[k]) != z) continue;
		if(++n == i) return k;
	}
	return -1;
}

function delSlot(x)
{
	var idx = slotIndex(x.id);
	if(idx >= 0) delDeck(idx, x.id);
}

function buildResultSlots()
{
	var i, s0 = "", s1 = "";
	for(i = 0; i < PAGE_SIZE; i++)
	{
		var tag = "<img id=\"rdeck_" + i + "\" class=\"card-img\" onmouseover=\"onmouseShow(this, 'search');\" onclick=\"addDeck(this)\" oncontextmenu=\"return false;\" alt=\"\" height=\"172px\" width=\"123px\" src=\"img/empty.jpg\" style=\"cursor: pointer; vertical-align: bottom;\"> ";
		if(i < PAGE_SIZE / 2) s0 += tag; else s1 += tag;
	}
	$("#resultRow0").html(s0);
	$("#resultRow1").html(s1);
}

/* ========================================================= */
/*  Card image (text placeholder when there is no image)      */
/* ========================================================= */

var placeholderCache = {};
var failedSrc = {};
var srcCard = {};

function cardImgSrc(card)
{
	if(!card) return "img/empty.jpg";
	var src = card[SRC] ? (/^https?:|^img\//.test(card[SRC]) ? card[SRC] : IMG_BASE + card[SRC]) : "";
	if(src && !failedSrc[src]) { srcCard[src] = card; return src; }
	return makePlaceholder(card);
}

// 卡圖讀取失敗 (官網維護中 / 離線) 時改用文字版卡圖
document.addEventListener('error', function(e) {
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var src = img.getAttribute('src') || "";
	// 縮圖讀不到 → 改讀原圖
	if(src.indexOf("/images/thumb/") != -1) { failedSrc[src] = true; img.setAttribute('src', src.replace("/images/thumb/", "/images/real/")); return; }
	var c = srcCard[src];
	if(!c) return;
	failedSrc[src] = true;
	img.setAttribute('src', makePlaceholder(c));
}, true);

// 搜尋結果用縮圖 (real/xxx → thumb/xxx，其餘用原圖)
function cardThumbSrc(card)
{
	if(card && /^real\//.test(card[SRC] || "") && !/_h\.jpg$/.test(card[SRC]))
	{
		var t = card.slice();
		t[SRC] = card[SRC].replace(/^real\//, "thumb/");
		var src = IMG_BASE + t[SRC];
		if(!failedSrc[src]) { srcCard[src] = card; return src; }
	}
	return cardImgSrc(card);
}

function makePlaceholder(card)
{
	var pk = card[ID] + "|" + card[SRC];
	if(placeholderCache[pk]) return placeholderCache[pk];

	var cols = colorList(card);
	if(!cols.length) cols = ["無"];
	var name = card[NAME];
	var stat = card[KIND] + (card[COST] !== "" ? "  コスト" + card[COST] : "");
	var stat2 = (card[POWER] ? "P" + card[POWER] + "  " : "") + iconList(card).map(function(x) { return ICON_SHORT[x] || x; }).join(" ");
	var esc = function(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
	var fs = Math.min(40, Math.floor(480 / Math.max(name.length, 1)));
	var grad = "<defs><linearGradient id='g' x1='0' x2='1'>" + cols.map(function(c, i) {
		return "<stop offset='" + (cols.length == 1 ? 0 : i / (cols.length - 1)) + "' stop-color='" + COLOR_HEX[c] + "'/>";
	}).join("") + "</linearGradient></defs>";
	var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='573' height='800' viewBox='0 0 573 800'>" + grad +
		"<rect width='573' height='800' rx='30' fill='#1e1e28'/>" +
		"<rect x='18' y='18' width='537' height='764' rx='22' fill='url(#g)' opacity='0.85'/>" +
		"<rect x='40' y='150' width='493' height='420' rx='14' fill='#ffffff' opacity='0.85'/>" +
		"<text x='286' y='80' font-size='36' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='#fff'>" + esc(card[ID]) + "</text>" +
		"<text x='286' y='330' font-size='" + fs + "' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='#222'>" + esc(name) + "</text>" +
		"<text x='286' y='470' font-size='30' font-family='sans-serif' text-anchor='middle' fill='#444'>" + (card[SRC] ? "IMAGE NOT LOADED" : "NO IMAGE") + "</text>" +
		"<text x='286' y='650' font-size='34' font-family='sans-serif' text-anchor='middle' fill='#fff'>" + esc(stat) + "</text>" +
		"<text x='286' y='705' font-size='30' font-family='sans-serif' text-anchor='middle' fill='#fff'>" + esc(stat2) + "</text>" +
		"</svg>";
	var uri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
	placeholderCache[pk] = uri;
	return uri;
}

/* ========================================================= */
/*  Search                                                    */
/* ========================================================= */

function search()
{
	var i;
	var keywords = $("#textsearch").val().replace(/　/g, " ").trim().toLowerCase().split(/\s+/).filter(function(s){ return s != ""; });
	var title = $("#selectTitle").val();
	var sel = seriesOf($("#selectSeries").val());
	var race = $("#selectRace").val();
	var icon = $("#selectIcon").val();
	var product = $("#selectProduct").val();
	var cost = $("#selectCost").val();

	rdeckArr = [];

	for(i = 0; i < cardData.length; i++)
	{
		var c = cardData[i];

		var kc = KIND_CHECK[c[KIND]];
		if(kc && !$("#" + kc).prop("checked")) continue;

		var cl = colorList(c);
		if(!cl.length) cl = ["無"];
		if(!cl.some(function(x) { return $("#" + COLOR_CHECK[x]).prop("checked"); })) continue;

		var setc = setOfId(c[ID]);
		if(sel && sel[1].indexOf(setc) == -1 && (sel[3] || []).indexOf(setc.replace(/\d+$/, "")) == -1) continue;
		if(title != "0" && setc != title) continue;
		if(race != "0" && raceList(c).indexOf(race) == -1) continue;
		if(icon != "0" && (icon == "none" ? iconList(c).length : !hasIcon(c, icon))) continue;
		if(product != "0" && c[PRODUCT] != product && !altHasProduct(c, product)) continue;
		if(cost != "0")
		{
			if(c[COST] === "") continue;
			var cn = parseInt(c[COST], 10);
			if(cost == "10" ? cn < 10 : cn != parseInt(cost, 10)) continue;
		}

		if(keywords.length > 0)
		{
			var hay = (c[ID] + " " + c[NAME] + " " + c[KANA] + " " + c[TEXT].replace(/<br>/g, " ") + " " + c[RACE] + " " + c[KIND] + " " + iconList(c).map(function(x) { return ICON_NAME[x] || x; }).join(" ") + " " + altIds(c).join(" ")).toLowerCase();
			var ok = true;
			for(var k = 0; k < keywords.length; k++)
			{
				if(hay.indexOf(keywords[k]) == -1) { ok = false; break; }
			}
			if(!ok) continue;
		}

		rdeckArr.push(c);
	}

	var sortMode = $("#selectSort").val();
	if(sortMode == "1") rdeckArr.sort(function(a, b) { return kindIdx(a) - kindIdx(b) || costNum(a) - costNum(b) || colorIdx(a) - colorIdx(b) || cmpId(a, b); });
	else if(sortMode == "2") rdeckArr.sort(function(a, b) { return colorIdx(a) - colorIdx(b) || kindIdx(a) - kindIdx(b) || costNum(a) - costNum(b) || cmpId(a, b); });
	else if(sortMode == "3") rdeckArr.sort(function(a, b) { return kindIdx(a) - kindIdx(b) || powerNum(b) - powerNum(a) || cmpId(a, b); });
	else rdeckArr.sort(cmpId);

	page = 0;
	showrdeck();
}

function checkall()
{
	$("input[type=checkbox]").prop("checked", true);
}

function uncheckall()
{
	$("input[type=checkbox]").prop("checked", false);
	$("#textsearch").val("");
	// 篩選用的下拉選單回到預設 (第一個選項)；牌組清單・排序・語言不動
	var series = $("#selectSeries").val();
	$("select[id^=select]").not("#selectDeck, #selectSort, #selectLang").each(function() { this.selectedIndex = 0; });
	// タイトル有變時，重建作品清單並讀取對應資料
	if($("#selectSeries").val() != series) onSeriesChange();
}

function clickSpan(x)
{
	var cb = $(x).prev("input[type=checkbox]");
	cb.prop("checked", !cb.prop("checked"));
}

function showrdeck()
{
	for(var i = 0; i < PAGE_SIZE; i++)
	{
		var idx = page * PAGE_SIZE + i;
		if(idx < rdeckArr.length) $("#rdeck_" + i).attr("src", cardThumbSrc(rdeckArr[idx])).attr("alt", rdeckArr[idx][ID]);
		else $("#rdeck_" + i).attr("src", "img/empty.jpg").attr("alt", "");
	}
	applyDarkModeImages();

	$("#totalCard").html(rdeckArr.length);
	if(rdeckArr.length == 0) $("#page").html("0 / 0");
	else $("#page").html((page + 1) + " / " + Math.ceil(rdeckArr.length / PAGE_SIZE));
}

function changePage(x)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	if(x == "back") page = (page > 0) ? page - 1 : maxPage;
	else page = (page < maxPage) ? page + 1 : 0;
	showrdeck();
}

/* ========================================================= */
/*  Sort helpers                                              */
/* ========================================================= */

function kindIdx(c) { var i = KIND_ORDER.indexOf(c[KIND]); return i == -1 ? 99 : i; }
function colorIdx(c) { var i = COLOR_ORDER.indexOf(colorKey(c)); return i == -1 ? 99 : i; }
function costNum(c) { var n = parseInt(c[COST], 10); return c[COST] === "" ? 99 : (isNaN(n) ? 98 : n); }
function powerNum(c) { return c[POWER] === "" ? -1 : parseInt(c[POWER], 10); }
function idKey(c) { return c[ID].replace(/\d+/g, function(d) { return ("0000" + d).slice(-4); }); }
function cmpId(a, b) { var x = idKey(a), y = idKey(b); return x < y ? -1 : (x > y ? 1 : 0); }
function zoneRank(c) { return {main: 0, dyna: 1, player: 2}[zoneOf(c)]; }

function sortDeck()
{
	deckArr.sort(function(a, b) {
		return zoneRank(a) - zoneRank(b) || kindIdx(a) - kindIdx(b) || costNum(a) - costNum(b) || colorIdx(a) - colorIdx(b) || cmpId(a, b) || (deckCardId(a) < deckCardId(b) ? -1 : (deckCardId(a) > deckCardId(b) ? 1 : 0));
	});
}

/* ========================================================= */
/*  Add / Delete                                              */
/* ========================================================= */

function countIn(zone, pred)
{
	var n = 0;
	for(var i = 0; i < deckArr.length; i++) if(zoneOf(deckArr[i]) == zone && pred(deckArr[i])) n++;
	return n;
}

var toastTimer = null;
function toast(msg)
{
	var el = document.getElementById("zxToast");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "zxToast";
		el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(40,40,40,0.92);color:#fff;padding:8px 16px;border-radius:8px;z-index:3000;font-size:14px;pointer-events:none;transition:opacity .2s;";
		document.body.appendChild(el);
	}
	el.textContent = msg;
	el.style.opacity = "1";
	clearTimeout(toastTimer);
	toastTimer = setTimeout(function(){ el.style.opacity = "0"; }, 2400);
}

// 加入檢查 (quiet = 不顯示訊息，給異圖選擇器用)
function canAdd(c, quiet)
{
	var z = zoneOf(c), msg = "";
	var all = function() { return true; };
	if(z == "none") msg = c[KIND] + "はデッキに入れられません";
	else if(z == "main" && countIn("main", all) >= DECK_MAX) msg = "メインデッキは50枚までです";
	else if(z == "dyna" && countIn("dyna", all) >= DYNAMIS_MAX) msg = "デュナミスは16枚までです";
	else if(z == "player" && countIn("player", all) >= PLAYER_MAX) msg = "プレイヤーは1枚までです";
	else if(z != "player" && countIn(z, function(x) { return x[NAME] == c[NAME]; }) >= SAME_NAME_MAX) msg = "同じカード名は4枚までです";
	else if(z == "main" && hasIcon(c, "ig") && countIn("main", function(x) { return hasIcon(x, "ig"); }) >= IG_COUNT) msg = "イグニッションアイコンを持つカードは20枚ちょうどです";
	else if(z == "main" && hasIcon(c, "lr") && countIn("main", function(x) { return hasIcon(x, "lr"); }) >= LR_MAX) msg = "ライフリカバリーを持つカードは4枚までです";
	else if(z == "main" && hasIcon(c, "vb") && countIn("main", function(x) { return hasIcon(x, "vb"); }) >= VB_MAX) msg = "ヴォイドブリンガーを持つカードは4枚までです";
	else msg = banCheck(c);
	if(msg && !quiet) toast(msg);
	return !msg;
}

function addDeck(x)
{
	var id = x.alt;
	if(!id) return;
	var c = cardById[id];
	if(!c) return;

	var si = slotIndex(x.id);
	if(pendingArtKey) c = withArt(c, pendingArtKey);
	else if(si >= 0 && deckArr[si][ID] == c[ID]) c = deckArr[si];

	if(!canAdd(c)) return;
	deckArr.push(c);
	sortDeck();
	showAlldeck();
}

function delDeck(idx, slotId)
{
	if(!deckArr[idx]) return;
	if(window.event && window.event.altKey && cardArts(deckArr[idx]).length > 1)
	{
		openArtPicker(cardById[deckArr[idx][ID]], {index: idx});
		return;
	}
	deckArr.splice(idx, 1);
	showAlldeck();

	var img = slotId ? document.getElementById(slotId) : null;
	if(img) onmouseShow(img, 'deck');
}

function cleardeck()
{
	if(!confirm("It will clear current deck. Are you sure?")) return;
	dataInit();
}

function dataInit()
{
	deckArr = [];
	showAlldeck();
}

/* ========================================================= */
/*  Render deck                                               */
/* ========================================================= */

function fillZone(prefix, max, arr)
{
	for(var i = 0; i < max; i++)
	{
		var img = $("#" + prefix + i);
		if(i < arr.length) img.attr("src", cardImgSrc(arr[i])).attr("alt", arr[i][ID]);
		else img.attr("src", "img/empty.jpg").attr("alt", "");
	}
}

function countLabel(n, max, exact)
{
	var cls = n == max ? "ok" : (n > max ? "ng" : "");
	return "<span class='" + cls + "'>" + n + " / " + max + "</span>";
}

// 構築チェック：違反の一覧 (デッキ完成時に表示)
function deckProblems()
{
	var main = zoneCards("main"), out = [];
	if(main.length != DECK_MAX) out.push("メインデッキ " + main.length + " / 50枚");
	var ig = main.filter(function(c) { return hasIcon(c, "ig"); }).length;
	if(ig != IG_COUNT) out.push("イグニッションアイコン " + ig + " / 20枚");
	return out.concat(deckViolations());
}

function showAlldeck()
{
	var main = zoneCards("main"), dyna = zoneCards("dyna"), player = zoneCards("player");
	fillZone("deck_", DECK_MAX, main);
	fillZone("dyna_", DYNAMIS_MAX, dyna);
	fillZone("player_", PLAYER_MAX, player);

	$("#deckCount").html(countLabel(main.length, DECK_MAX));
	$("#dynaCount").html(countLabel(dyna.length, DYNAMIS_MAX));
	$("#playerCount").html(countLabel(player.length, PLAYER_MAX));

	var ig = main.filter(function(c) { return hasIcon(c, "ig"); }).length;
	var lr = main.filter(function(c) { return hasIcon(c, "lr"); }).length;
	var vb = main.filter(function(c) { return hasIcon(c, "vb"); }).length;
	var zx = main.filter(isZX).length;
	var ev = main.length - zx;
	var probs = deckProblems();
	$("#deckDetail").html("ゼクス " + zx + "　イベント他 " + ev +
		"　｜　IG " + countLabel(ig, IG_COUNT) + "　LR " + countLabel(lr, LR_MAX) + "　VB " + countLabel(vb, VB_MAX) +
		(main.length == DECK_MAX ? (probs.length ? probs.map(function(v) { return "<br><span class='ng'>⚠ " + escapeHtml(v) + "</span>"; }).join("") : "<br><span class='ok'>✔ 構築ルールOK</span>") :
			deckViolations().map(function(v) { return "<br><span class='ng'>⚠ " + escapeHtml(v) + "</span>"; }).join("")));

	applyDarkModeImages();
	updatechart();
}

/* ========================================================= */
/*  Charts                                                    */
/* ========================================================= */

function getLegendColor()
{
	return document.body.classList.contains('dark-mode') ? '#e6e6e6' : 'rgb(0, 0, 0)';
}

// 圓餅圖各區塊上顯示數量
const sliceCountPlugin = {
	id: 'sliceCount',
	afterDatasetsDraw: function(chart) {
		var ctx = chart.ctx;
		chart.data.datasets.forEach(function(ds, di) {
			var meta = chart.getDatasetMeta(di);
			if(meta.hidden) return;
			meta.data.forEach(function(arc, i) {
				var v = ds.data[i];
				if(!v || !chart.getDataVisibility(i)) return;
				var p = arc.tooltipPosition();
				ctx.save();
				ctx.font = "bold 12px sans-serif";
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.lineWidth = 3;
				ctx.strokeStyle = "rgba(0,0,0,0.65)";
				ctx.fillStyle = "#fff";
				ctx.strokeText(String(v), p.x, p.y);
				ctx.fillText(String(v), p.x, p.y);
				ctx.restore();
			});
		});
	}
};

function makeDoughnut(id, labels, colors)
{
	return new Chart(document.getElementById(id), {
		type: 'doughnut',
		data: {
			labels: labels,
			datasets: [{ data: labels.map(function(){ return 0; }), backgroundColor: colors, hoverOffset: 4 }]
		},
		plugins: [sliceCountPlugin],
		options: {
			plugins: {
				legend: { display: true, labels: { color: getLegendColor(), font: { size: 11 }, boxWidth: 12 } }
			}
		}
	});
}

const COST_BUCKETS = ["0-1", "2", "3", "4", "5-6", "7+", "イベント"];
function costBucket(c)
{
	if(!isZX(c)) return 6;
	var n = costNum(c);
	return n <= 1 ? 0 : (n == 2 ? 1 : (n == 3 ? 2 : (n == 4 ? 3 : (n <= 6 ? 4 : 5))));
}

function buildCharts()
{
	if(typeof Chart === 'undefined') return;
	costobj = makeDoughnut('levelChart', COST_BUCKETS.map(function(x) { return x == "イベント" ? x : "コスト" + x; }),
		['#e0e0e0', '#c2c2c2', '#a3a3a3', '#858585', '#666666', '#444444', '#f28e2b']);
	colorobj = makeDoughnut('colorChart', COLOR_ORDER, COLOR_ORDER.map(function(c) { return COLOR_HEX[c]; }));
	iconobj = makeDoughnut('triggerChart', ["IG", "LR", "VB", "その他IG", "アイコンなし"], ['#4e79a7', '#59a14f', '#e15759', '#9c9c9c', '#dddddd']);
}

function updatechart()
{
	if(!costobj) return;
	var main = zoneCards("main");
	var cost = COST_BUCKETS.map(function(){ return 0; });
	var col = COLOR_ORDER.map(function(){ return 0; });
	var ic = [0, 0, 0, 0, 0];
	main.forEach(function(c) {
		cost[costBucket(c)]++;
		var ci = COLOR_ORDER.indexOf(colorKey(c));
		if(ci >= 0) col[ci]++;
		if(hasIcon(c, "lr")) ic[1]++;
		else if(hasIcon(c, "vb")) ic[2]++;
		else if(hasIcon(c, "ig")) ic[3]++;
		else ic[4]++;
	});
	ic[0] = ic[1] + ic[2] + ic[3];
	// IG = 合計 (LR / VB / その他 の内訳)
	iconobj.data.labels = ["IG計 " + ic[0], "LR " + ic[1], "VB " + ic[2], "その他IG " + ic[3], "アイコンなし " + ic[4]];
	costobj.data.datasets[0].data = cost; costobj.update();
	colorobj.data.datasets[0].data = col; colorobj.update();
	iconobj.data.datasets[0].data = [0, ic[1], ic[2], ic[3], ic[4]]; iconobj.update();
}

function updateChartsTheme()
{
	var color = getLegendColor();
	[costobj, colorobj, iconobj].forEach(function(obj) {
		if(obj) { obj.options.plugins.legend.labels.color = color; obj.update(); }
	});
}

/* ========================================================= */
/*  Card preview                                              */
/* ========================================================= */

var bigPicLocked = false;
(function setupBigPicAltLock(){
	function setLocked(v) {
		if(v === bigPicLocked) return;
		bigPicLocked = v;
		window.bigPicLocked = v;
		document.body.classList.toggle('bigpic-locked', v);
	}
	function sync(e) { setLocked(!!e.altKey); }
	window.addEventListener('keydown', function(e) {
		if((e.key === 'Alt' || e.keyCode === 18) && !e.ctrlKey && !e.shiftKey && !e.metaKey) e.preventDefault();
		sync(e);
	}, true);
	window.addEventListener('keyup', sync, true);
	window.addEventListener('mousemove', sync, true);
	window.addEventListener('mouseover', sync, true);
	window.addEventListener('mousedown', sync, true);
	window.addEventListener('blur', function() { setLocked(false); });
})();

var bigPicSource = "", bigPicIdx = -1;

function onmouseShow(x, source)
{
	if(bigPicLocked) return;
	if(!x.alt) return;

	if(source == 'search') $('#cardinformation').css('margin', '150px 0px 0px 40px');
	else $('#cardinformation').css('margin', '150px 0px 0px 960px');

	var c = cardById[x.alt];
	bigPicSource = source; bigPicIdx = -1;
	var si = (source == 'deck') ? slotIndex(x.id) : -1;
	if(si >= 0 && c && deckArr[si][ID] == c[ID])
	{
		bigPicIdx = si;
		c = deckArr[bigPicIdx];
	}
	if(!c)
	{
		$("#cardinformation").css("visibility", "hidden");
		return;
	}

	$("#cardinformation").css("visibility", "visible");
	$("#big_pic").attr({width: "358px", height: "500px"});
	$("#big_pic").attr("src", cardImgSrc(c)).attr("alt", c[ID]);
	showInfotable(c);
}

function infoRow(label, value)
{
	return "<tr><td class='label'>" + label + "</td><td>" + value + "</td></tr>";
}

function showInfotable(c)
{
	var str = "";
	if(!c)
	{
		str += infoRow("カード番号", "");
		str += infoRow("カード名", "");
		str += infoRow("種類", "");
		$("#infoTable").html(str);
		$("#bigPicArt").html("");
		return;
	}

	str += infoRow("カード番号", escapeHtml(deckCardId(c)));
	str += infoRow("カード名", escapeHtml(c[NAME]));
	str += infoRow("種類", escapeHtml(c[KIND]) + "　<span style='font-size:12px;color:#888;'>(" + {main: "メインデッキ", dyna: "デュナミス", player: "プレイヤー", none: "デッキ外"}[zoneOf(c)] + ")</span>");
	str += infoRow("色", colorChip(c) + escapeHtml(c[COLOR] || "無"));
	if(c[COST] !== "") str += infoRow("コスト", escapeHtml(c[COST]));
	if(c[POWER] !== "") str += infoRow("パワー", escapeHtml(c[POWER]));
	if(c[LIFE]) str += infoRow("ライフ", escapeHtml(c[LIFE]));
	if(c[RACE]) str += infoRow("種族", raceList(c).map(function(f) { return "[" + escapeHtml(f) + "]"; }).join(" "));
	if(c[ICON]) str += infoRow("アイコン", iconList(c).map(function(x) { return "<span class='zx-icon zx-icon-" + x + "'>" + escapeHtml(ICON_NAME[x] || x) + "</span>"; }).join(" "));
	var banHtml = banInfoHtml(c);
	if(banHtml) str += infoRow("<span style='color:#c62828;margin-top:0;'>使用制限</span>", banHtml);

	if(c[TEXT]) str += "<tr><td colspan='2'>" + formatText(c[TEXT]) + "</td></tr>";

	var comment = "";
	try { comment = localStorage.getItem(c[ID] + COMMENT_SUFFIX) || ""; } catch(e) {}
	str += "<tr><td colspan='2'><textarea id='comment' placeholder='Comment' style='width: 270px; height: 40px; resize: vertical; vertical-align: middle;'>" + escapeHtml(comment) + "</textarea>" +
		"<button class='small-btn' style='vertical-align: middle; margin-left: 6px;' onclick=\"setComment('" + escapeHtml(c[ID]) + "')\">更新</button>" +
		"<span id='commentMsg' style='font-size:12px;color:#2e7d32;margin:0 0 0 6px;'></span></td></tr>";

	$("#infoTable").html(str);

	var nArts = cardArts(c).length;
	$("#bigPicArt").html("<b>" + escapeHtml(c[RARE]) + "</b>　" + escapeHtml(titleLabel(setOfId(c[ID]))) + (c[PRODUCT] ? "<br>" + escapeHtml(c[PRODUCT]) : "") +
		(nArts > 1 ? "<br><span class='bigPicArtCount'>🖼 異圖 " + nArts + " 張（點卡圖切換）</span>" : ""));
}

function formatText(t)
{
	return t.split("<br>").map(function(line) {
		var s = escapeHtml(line);
		s = s.replace(/(\[(?:自|常|起|☆|S|Zo|Lv)\]|≪(?:自|常|起|S|イベント|ゼロオプティマ|○)≫)/g, "<b style='color:#1565c0'>$1</b>");
		s = s.replace(/(《(?:赤|青|白|黒|緑|無)\d+》)/g, "<b style='color:#c77700'>$1</b>");
		s = s.replace(/(【(?:有効|誘発|効果|コスト)】)/g, "<b style='color:#6a1b9a'>$1</b>");
		return s;
	}).join("<br>");
}

function setComment(id)
{
	try {
		var v = $("#comment").val();
		if(v != "") localStorage.setItem(id + COMMENT_SUFFIX, v);
		else localStorage.removeItem(id + COMMENT_SUFFIX);
		$("#commentMsg").text(v != "" ? "保存しました" : "削除しました");
	} catch(e) {
		$("#commentMsg").text("Failed");
	}
}

/* ========================================================= */
/*  Popup windows                                             */
/* ========================================================= */

function showPopup(containerId)
{
	var el = document.getElementById(containerId);
	el.style.display = "block";
	window.onmousedown = function(e) {
		if(e.target == el) el.style.display = "none";
	};
}

function openWindow(x)
{
	if(x == "view")
	{
		showDeckView();
		showPopup("window-container");
	}
	else
	{
		showList();
		showPopup("window-container-list");
	}
}

function viewRow(title, arr, w, h)
{
	var s = "<div class='view-row'><span class='view-title'>" + title + " (" + arr.length + ")</span>";
	for(var i = 0; i < arr.length; i++)
	{
		s += "<img class='card-img' width='" + w + "px' height='" + h + "px' src='" + cardImgSrc(arr[i]) + "' alt='' title='" + escapeHtml(deckCardId(arr[i]) + " " + arr[i][NAME]) + "'>";
	}
	return s + "</div>";
}

function showDeckView()
{
	var str = "";
	var title = $("#selectDeck").val() || "";
	if(title) str += "<div style='font-size:20px;font-weight:bold;margin-bottom:8px;'>" + escapeHtml(title) + "</div>";
	var main = zoneCards("main");
	var ig = main.filter(function(c) { return hasIcon(c, "ig"); });
	var noig = main.filter(function(c) { return !hasIcon(c, "ig"); });
	if(ig.length) str += viewRow("イグニッションアイコン", ig, 115, 160);
	if(noig.length) str += viewRow("アイコンなし", noig, 115, 160);
	var dyna = zoneCards("dyna");
	if(dyna.length) str += viewRow("デュナミス", dyna, 115, 160);
	var pl = zoneCards("player");
	if(pl.length) str += viewRow("プレイヤー", pl, 115, 160);
	$("#deckView").html(str || "Deck is empty.");
}

function groupList(arr)
{
	var list = [];
	for(var i = 0; i < arr.length; i++)
	{
		var found = false;
		for(var j = 0; j < list.length; j++)
		{
			if(deckCardId(list[j][0]) == deckCardId(arr[i])) { list[j][1]++; found = true; break; }
		}
		if(!found) list.push([arr[i], 1]);
	}
	return list;
}

function listTable(title, arr)
{
	var g = groupList(arr);
	var s = "<br><b>" + title + " (" + arr.length + ")</b><br><br><table>";
	for(var i = 0; i < g.length; i++)
	{
		var c = g[i][0];
		var info = (c[COST] !== "" ? "C" + c[COST] : "") + (iconList(c).length ? " " + iconList(c).map(function(x) { return ICON_SHORT[x] || x; }).join("/") : "");
		var nm = c[NAME];
		var bl = banOf(c);
		if(bl.length) nm += "　[" + bl.join(" / ") + "]";
		s += "<tr><td style='width: 30px;'>" + g[i][1] + "</td><td style='width: 120px;'>" + escapeHtml(deckCardId(c)) + "</td><td style='width: 30px;'>" + colorChip(c) + "</td><td style='width: 90px;'>" + escapeHtml(info) + "</td><td>" + escapeHtml(nm) + "</td></tr>";
	}
	return s + "</table>";
}

function showList()
{
	var main = zoneCards("main");
	var str = "<table><tr><td style='vertical-align: top;'>";
	str += listTable("ゼクス", main.filter(isZX));
	str += "</td><td style='vertical-align: top; padding-left: 60px;'>";
	str += listTable("イベント他", main.filter(function(c) { return !isZX(c); }));
	str += listTable("デュナミス", zoneCards("dyna"));
	str += listTable("プレイヤー", zoneCards("player"));
	str += "</td></tr></table>";
	$("#decklist").html(str);
}

/*  Deck code / save / load                                   */
/* ========================================================= */

function buildCode()
{
	return ["deck"].concat(deckArr.map(deckCardId)).join(",");
}

function parseCode(text)
{
	var out = [], unknown = [];
	var parts = String(text || "").replace(/\r/g, "").split(/[\n,]/).map(function(x) { return x.trim(); }).filter(function(x) { return x != ""; });
	for(var j = 0; j < parts.length; j++)
	{
		if(parts[j] == "deck") continue;
		var c = cardFromCode(parts[j]);
		if(!c) { unknown.push(parts[j]); continue; }
		out.push(c);
	}
	return { deck: out, unknown: unknown };
}

// 讀入牌組代碼 (先載入牌組用到的タイトル資料檔)；cb: 讀完後呼叫
function applyCode(text, cb)
{
	loadTitleFiles(filesForCodeText(text), function() {
		var r = parseCode(text);
		deckArr = r.deck;
		sortDeck();
		showAlldeck();
		if(r.unknown.length) toast("不明なカード番号: " + r.unknown.join(", "));
		if(cb) cb();
	});
}

function openCodeWindow()
{
	$("#textCode").val(buildCode());
	$("#deckTitle").val($("#selectDeck").val() || $("#deckTitle").val() || "Simple Deck");
	$("#deckStr").html("&emsp;");
	showPopup("window-container-code");
}

function loadFromCode()
{
	applyCode($("#textCode").val());
	$("#deckStr").html("Deck code loaded.");
}

function downloadDeck()
{
	var content = buildCode();
	$("#textCode").val(content);
	var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', ($("#deckTitle").val() || "deck") + ".csv");
	a.click();
}

function readSingleFile(evt)
{
	var f = evt.target.files[0];
	if(!f) { alert("Failed to load file"); return; }
	$("#deckTitle").val(f.name.replace(/\.(csv|txt)$/i, ""));
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCode").val(e.target.result);
		applyCode(e.target.result);
		$("#deckStr").html("Deck file loaded.");
	};
	r.readAsText(f);
	$("#fileinput").val("");
}

function copyClipboard()
{
	var t = document.querySelector('#textCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#deckStr").html("Deck code copied!");
}

function saveDeckNameList()
{
	try { localStorage.setItem(DECK_LIST_KEY, JSON.stringify(deckNamelist)); } catch(e) {}
}

function onloaddeck()
{
	try {
		deckNamelist = JSON.parse(localStorage.getItem(DECK_LIST_KEY)) || [];
	} catch(e) {
		deckNamelist = [];
	}
	updateDecklist("");
}

function updateDecklist(select)
{
	var str = "<option value=''>--Select Deck--</option>";
	for(var i = 0; i < deckNamelist.length; i++)
	{
		var n = escapeHtml(deckNamelist[i]);
		str += "<option value='" + n + "'" + (select == deckNamelist[i] ? " selected" : "") + ">" + n + "</option>";
	}
	$("#selectDeck").html(str);
}

function selectDeck()
{
	var deck = $("#selectDeck").val();
	if(!deck) { dataInit(); return; }
	var code = "";
	try { code = localStorage.getItem(DECK_KEY_PREFIX + deck) || ""; } catch(e) {}
	applyCode(code);
}

function addDecklist()
{
	var title = $.trim($("#deckTitle").val());
	if(title == "") { alert("Do not set empty string as title."); return; }

	var exists = deckNamelist.indexOf(title) != -1;
	if(exists && !confirm("Deck exist. Do you want to overwrite it?")) return;

	applyCode($("#textCode").val(), function() {
		try { localStorage.setItem(DECK_KEY_PREFIX + title, buildCode()); } catch(e) { alert("Failed to save deck."); return; }
		if(!exists) deckNamelist.push(title);
		saveDeckNameList();
		updateDecklist(title);
		$("#deckStr").html("Deck has been added.");
	});
}

function deletedecklist()
{
	var deck = $("#selectDeck").val();
	if(!deck) return;
	if(!confirm("It will delete this deck. Are you sure?")) return;
	try { localStorage.removeItem(DECK_KEY_PREFIX + deck); } catch(e) {}
	var idx = deckNamelist.indexOf(deck);
	if(idx != -1) deckNamelist.splice(idx, 1);
	saveDeckNameList();
	updateDecklist("");
	dataInit();
}

function resetAllDecks()
{
	if(!confirm("Delete ALL saved decks? This cannot be undone.")) return;
	for(var i = 0; i < deckNamelist.length; i++)
	{
		try { localStorage.removeItem(DECK_KEY_PREFIX + deckNamelist[i]); } catch(e) {}
	}
	deckNamelist = [];
	saveDeckNameList();
	updateDecklist("");
	$("#deckStr").html("All saved decks were deleted.");
}

/* ========================================================= */
/*  Comment manager                                           */
/* ========================================================= */

function collectCurrentComments()
{
	var obj = {};
	try {
		for(var i = 0; i < localStorage.length; i++)
		{
			var k = localStorage.key(i);
			if(k && k.length > COMMENT_SUFFIX.length && k.slice(-COMMENT_SUFFIX.length) == COMMENT_SUFFIX)
			{
				obj[k.slice(0, -COMMENT_SUFFIX.length)] = localStorage.getItem(k);
			}
		}
	} catch(e) {}
	return obj;
}

function openCommentManager()
{
	$("#textCommentCode").val(JSON.stringify(collectCurrentComments(), null, 2));
	$("#commentStr").html("&emsp;");
	showPopup("window-container-comment");
}

function applyCommentText()
{
	var obj;
	try { obj = JSON.parse($("#textCommentCode").val()); } catch(e) { $("#commentStr").html("Invalid JSON."); return; }
	var n = 0;
	for(var k in obj)
	{
		if(!cardById[k]) continue;
		try {
			if(obj[k]) localStorage.setItem(k + COMMENT_SUFFIX, String(obj[k]));
			else localStorage.removeItem(k + COMMENT_SUFFIX);
			n++;
		} catch(e) {}
	}
	$("#commentStr").html(n + " comment(s) applied.");
}

function downloadCommentBlob()
{
	var content = JSON.stringify(collectCurrentComments(), null, 2);
	var blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', "zx_comment.json");
	a.click();
}

function copyCommentClipboard()
{
	var t = document.querySelector('#textCommentCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#commentStr").html("Comment copied!");
}

function readSingleCommentFile(evt)
{
	var f = evt.target.files[0];
	if(!f) return;
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCommentCode").val(e.target.result);
		applyCommentText();
	};
	r.readAsText(f);
	$("#commentFileinput").val("");
}

function resetAllComments()
{
	if(!confirm("Delete ALL comments? This cannot be undone.")) return;
	var obj = collectCurrentComments();
	for(var k in obj)
	{
		try { localStorage.removeItem(k + COMMENT_SUFFIX); } catch(e) {}
	}
	$("#textCommentCode").val("{}");
	$("#commentStr").html("All comments were deleted.");
}

/* ========================================================= */
/*  Dark mode                                                 */
/* ========================================================= */

function updateDarkModeButton()
{
	var btn = document.getElementById('darkModeToggle');
	if(btn) btn.textContent = document.body.classList.contains('dark-mode') ? '☀ Light' : '🌙 Dark';
}

function swapImageForDarkMode(img, isDark)
{
	var src = img.getAttribute('src');
	if(!src || src.indexOf("img/") != 0) return;
	var pairs = [["empty.jpg", "empty_black.jpg"], ["cancel_icon.png", "cancel_icon_black.png"], ["larrow.png", "larrow_black.png"], ["rarrow.png", "rarrow_black.png"]];
	for(var i = 0; i < pairs.length; i++)
	{
		if(isDark && src == "img/" + pairs[i][0]) { img.setAttribute('src', "img/" + pairs[i][1]); return; }
		if(!isDark && src == "img/" + pairs[i][1]) { img.setAttribute('src', "img/" + pairs[i][0]); return; }
	}
}

function applyDarkModeImages()
{
	var isDark = document.body.classList.contains('dark-mode');
	var imgs = document.getElementsByTagName('img');
	for(var i = 0; i < imgs.length; i++) swapImageForDarkMode(imgs[i], isDark);
}

function toggleDarkMode()
{
	document.body.classList.toggle('dark-mode');
	var isDark = document.body.classList.contains('dark-mode');
	try { localStorage.setItem(DARK_KEY, isDark ? '1' : '0'); } catch(e) {}
	updateDarkModeButton();
	updateChartsTheme();
	applyDarkModeImages();
}

/* ========================================================= */
/* ========================================================= */
/*  About                                                     */
/* ========================================================= */

function showVersion()
{
	var str = "";
	str += "Z/X -Zillions of enemy X- Deck Builder\n";
	str += "(based on WIXOSS_deckeditor by ZZZ)\n";
	str += "\n";
	str += "20261225 v1.09\n";
	str += "1.新增 battle.html：Z/X 對戰模擬器（vs 電腦），卡片效果全自動處理\n";
	str += "2.支付コスト可自選リソース、誘發能力可自選順序、ライフシールド可選擇是否チャージ\n";
	str += "\n";
	str += "20261223 v1.07\n";
	str += "1.移除英語版カード (P44／P45 英語版 67 枚，日本語版に対応カードあり)\n";
	str += "\n";
	str += "20261222 v1.05\n";
	str += "1.搜尋頁卡片庫：禁止卡加紅色實線框、制限卡加橘色虛線框\n";
	str += "\n20261222 v1.04\n";
	str += "1.手機版牌組列展開時縮小高度\n";
	str += "\n20261222 v1.03\n";
	str += "1.修正ホロ版等縮圖不存在的卡圖讀不出來（改讀原圖）\n";
	str += "\n";
	str += "20261222 v1.02\n";
	str += "1.search/ 卡片搜尋頁 (可安裝成 App)：收録分類別載入、搜尋語法、異圖切換、底部可收合牌組列 (與 index.html 共用牌組)\n";
	str += "\n";
	str += "20261214 v1.01\n";
	str += "1.圓餅圖各區塊顯示張數、篩選區「商品」獨立一行\n";
	str += "\n20261213 v1.00\n";
	str += "1.全カード収録：Z/X カードリスト (haronomagia.com/zxcard) の 287 商品・17059 枚 (パラレル／ホロは異圖)\n";
	str += "2.封神／伝説指定を同サイトの備考欄から取得、マーカー篩選、搜尋結果は縮圖、ライフ表示\n";
	str += "\n20261126 v0.10 (beta)\n";
	str += "1.First release：介面・篩選・構築ルール檢查\n";
	str += "2.カードデータ：テスト用サンプル (公式サイト メンテナンス中のため、復旧後に全カードを収録予定)\n";
	str += "3.構築ルール：デッキ50枚・同名4枚・IG20枚ちょうど・LR/VB各4枚まで・デュナミス16枚・プレイヤー1枚・封神/伝説指定\n";
	str += "\n";
	str += "資料來源: Z/X カードリスト (haronomagia.com/zxcard)\n";
	alert(str);
}

/* ========================================================= */
/*  異圖（パラレル）: js/alt_art.js                             */
/* ========================================================= */
/* 牌組列是基本卡的複本：SRC / RARE / PRODUCT 換成該パラレル、ART 欄記パラレル卡號 (例: GA01/S131-102SP)。
 * 同名 4 枚 / CX 8 枚的計算照舊；存檔寫パラレル卡號本身，讀回時還原；註解以基本卡號存取。 */
const ART = 16;
var altBase = {};	// パラレル卡號 → 基本卡號

function buildAltIndex()
{
	if(typeof ALT_ART === 'undefined') return;
	for(var b in ALT_ART) ALT_ART[b].forEach(function(a) { altBase[a[0]] = b; });
}

function cardArts(card)
{
	var base = cardById[card[ID]] || card;
	var list = [{key: base[ID], src: IMG_BASE + base[SRC], rarity: base[RARE], product: base[PRODUCT]}];
	var v = (typeof ALT_ART !== 'undefined' && ALT_ART[base[ID]]) || [];
	v.forEach(function(a) { list.push({key: a[0], src: IMG_BASE + a[3], rarity: a[1], product: a[2], pic: a[3]}); });
	return list;
}

function altIds(c)
{
	var v = (typeof ALT_ART !== 'undefined' && ALT_ART[c[ID]]) || [];
	return v.map(function(a) { return a[0]; });
}

function altHasProduct(c, product)
{
	var v = (typeof ALT_ART !== 'undefined' && ALT_ART[c[ID]]) || [];
	return v.some(function(a) { return a[2] == product; });
}

function withArt(card, key)
{
	var base = card && cardById[card[ID]];
	if(!base) return card;
	if(!key || key == base[ID]) return base;
	var a = cardArts(base).filter(function(x) { return x.key == key; })[0];
	if(!a) return base;
	var c = base.slice();
	c[SRC] = a.pic;
	c[RARE] = a.rarity;
	c[PRODUCT] = a.product;
	c[ART] = key;
	return c;
}

function deckCardId(row) { return row[ART] || row[ID]; }

// 存檔的 1 項目 (基本卡號 or パラレル卡號) → 牌組列
function cardFromCode(code)
{
	code = String(code).trim().toUpperCase();
	if(cardById[code]) return cardById[code];
	var b = altBase[code];
	return b ? withArt(cardById[b], code) : null;
}

function onBigPicClick(x)
{
	if(!x || !x.alt) return;
	var c = cardById[x.alt];
	if(!c) return;
	if(cardArts(c).length <= 1) { addDeck(x); return; }
	if(bigPicSource == "deck" && bigPicIdx >= 0 && deckArr[bigPicIdx] && deckArr[bigPicIdx][ID] == c[ID])
	{
		openArtPicker(c, {index: bigPicIdx});
		return;
	}
	openArtPicker(c, null);
}

function deckCopies(card)
{
	var out = [];
	deckArr.forEach(function(r, i) { if(r[ID] == card[ID]) out.push(i); });
	return out;
}

function replaceDeckCard(index, row)
{
	if(!deckArr[index]) return;
	deckArr[index] = row;
	sortDeck();
	showAlldeck();
}

function artPickerTouch() { return !!(window.matchMedia && window.matchMedia('(hover: none)').matches); }

var pendingArtKey = null;

function openArtPicker(card, replace)
{
	closeArtPicker();
	var arts = cardArts(card);
	var copies = replace ? [] : deckCopies(card);
	var pmode = "add", target = 0;
	var current = replace ? deckCardId(deckArr[replace.index]) : card[ID];
	var touch = artPickerTouch();
	var cx = isCX(card);
	var ov = document.createElement("div");
	ov.id = "artPicker";
	ov.setAttribute("style", "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;padding:16px;box-sizing:border-box;");
	var html = '<div style="width:100%;max-width:1100px;display:flex;align-items:center;gap:12px;color:#fff;margin-bottom:10px;">' +
		'<b style="font-size:18px;flex:1;color:#fff;">' + escapeHtml(card[ID] + "　" + card[NAME]) + '　異圖 ' + arts.length + ' 張' + (replace ? '　<span style="color:#f0c040;">［替換卡圖］</span>' : '') + '</b>' +
		'<span id="artPickerMsg" style="color:#9f9;font-size:14px;"></span>' +
		'<button type="button" id="artPickerClose" style="font-size:16px;padding:4px 14px;cursor:pointer;height:auto;">✕</button></div>' +
		'<div style="color:#ddd;font-size:13px;width:100%;max-width:1100px;margin-bottom:8px;">' +
		(replace ? '點選卡圖即替換牌組裡的這一張（只換這一張）。' : '點選卡圖即以該卡圖加入牌組（存檔記錄該パラレル的卡號）。' + (copies.length ? '牌組已有這張卡，可切換成「替換」。' : '')) +
		'點背景或按 Esc 關閉。</div>' +
		(copies.length ? '<div id="artPickerMode" style="width:100%;max-width:1100px;color:#fff;font-size:14px;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;"></div>' : '') +
		'<div id="artPickerGrid" style="width:100%;max-width:1100px;flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (touch ? 110 : (cx ? 220 : 160)) + 'px,1fr));gap:10px;align-content:start;">';
	arts.forEach(function(a) {
		html += '<div class="artPickerItem" data-art="' + escapeHtml(a.key) + '" style="cursor:pointer;background:#222;border-radius:8px;padding:6px;text-align:center;' + (a.key == current ? 'outline:3px solid #f0c040;' : '') + '">' +
			'<img loading="lazy" src="' + escapeHtml(a.src) + '" alt="" style="width:100%;border-radius:6px;display:block;border:none;" onerror="this.style.opacity=.3">' +
			'<div style="color:#fff;font-size:13px;margin-top:4px;">' + escapeHtml(a.key + "　" + (a.rarity || "")) + (a.key == current ? '（目前）' : '') + '</div>' +
			'<div style="color:#aaa;font-size:11px;">' + escapeHtml(productLabel(a.product)) + '</div></div>';
	});
	html += '</div><img id="artPickerZoom" alt="" style="position:fixed;display:none;pointer-events:none;z-index:10000;width:' + (cx ? 560 : 400) + 'px;max-width:45vw;max-height:90vh;object-fit:contain;border-radius:14px;box-shadow:0 6px 30px rgba(0,0,0,.8);background:#111;border:none;">';
	ov.innerHTML = html;
	document.body.appendChild(ov);

	var modeBar = document.getElementById("artPickerMode");
	function renderMode()
	{
		if(!modeBar) return;
		var btn = function(m, label) { return '<button type="button" data-pmode="' + m + '" style="height:auto;padding:5px 12px;border-radius:999px;cursor:pointer;border:1px solid #f0c040;' + (pmode == m ? 'background:#f0c040;color:#000;font-weight:bold;' : 'background:transparent;color:#f0c040;') + '">' + label + '</button>'; };
		var h = btn("add", "加入一張") + btn("rep", "替換牌組裡的一張（" + copies.length + " 張）");
		if(pmode == "rep")
		{
			h += '<span style="margin-left:6px;color:#ddd;margin-top:0;">要換哪一張：</span>';
			copies.forEach(function(idx, n) {
				var row = deckArr[idx];
				h += '<span data-copy="' + n + '" style="cursor:pointer;display:inline-flex;flex-direction:column;align-items:center;font-size:11px;color:#fff;padding:2px;margin-top:0;border-radius:6px;' + (n == target ? 'outline:3px solid #f0c040;' : 'outline:1px solid #555;') + '">' +
					'<img src="' + escapeHtml(cardImgSrc(row)) + '" alt="" style="height:64px;border-radius:4px;border:none;">' + escapeHtml(row[RARE] || "") + '</span>';
			});
		}
		modeBar.innerHTML = h;
	}
	renderMode();

	var zoom = document.getElementById("artPickerZoom");
	function placeZoom(e)
	{
		var w = zoom.offsetWidth || 400, h = zoom.offsetHeight || 560, gap = 24;
		var x = e.clientX + gap, y = e.clientY - h / 2;
		if(x + w > window.innerWidth - 8) x = e.clientX - gap - w;
		if(x < 8) x = 8;
		y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
		zoom.style.left = x + "px"; zoom.style.top = y + "px";
	}
	ov.addEventListener("mouseover", function(e) {
		if(touch) return;
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) { zoom.style.display = "none"; return; }
		var src = item.querySelector("img").getAttribute("src");
		if(zoom.getAttribute("src") != src) zoom.setAttribute("src", src);
		zoom.style.display = "block";
		placeZoom(e);
	});
	ov.addEventListener("mousemove", function(e) { if(zoom.style.display == "block") placeZoom(e); });
	ov.addEventListener("mouseleave", function() { zoom.style.display = "none"; });

	ov.addEventListener("click", function(e) {
		if(e.target === ov || e.target.id == "artPickerClose") { closeArtPicker(); return; }
		var pm = e.target.closest ? e.target.closest("[data-pmode]") : null;
		if(pm) { pmode = pm.getAttribute("data-pmode"); renderMode(); return; }
		var cpEl = e.target.closest ? e.target.closest("[data-copy]") : null;
		if(cpEl) { target = +cpEl.getAttribute("data-copy"); renderMode(); return; }
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) return;
		var key = item.getAttribute("data-art");
		var msg = document.getElementById("artPickerMsg");
		if(replace)
		{
			replaceDeckCard(replace.index, withArt(card, key));
			closeArtPicker();
			return;
		}
		if(pmode == "rep" && copies[target] !== undefined)
		{
			replaceDeckCard(copies[target], withArt(card, key));
			copies = deckCopies(card);
			if(target >= copies.length) target = 0;
			renderMode();
			if(msg) msg.textContent = "已替換成：" + key;
			return;
		}
		var row = withArt(card, key);
		if(canAdd(row, true))
		{
			pendingArtKey = key;
			try { addDeck({alt: card[ID]}); } finally { pendingArtKey = null; }
			if(!modeBar) { closeArtPicker(); openArtPicker(card, null); var m2 = document.getElementById("artPickerMsg"); if(m2) m2.textContent = "已加入：" + key; }
			else { copies = deckCopies(card); renderMode(); if(msg) msg.textContent = "已加入：" + key; }
		}
		else if(copies.length)
		{
			pmode = "rep"; renderMode();
			if(msg) msg.textContent = "無法再加入，已切換成「替換」：選要換的那張，再點卡圖";
		}
		else if(msg) msg.textContent = "無法加入（牌組已滿／同名已4張／CX已8張）";
	});
	document.addEventListener("keydown", artPickerKey);
}

function artPickerKey(e) { if(e.key == "Escape") closeArtPicker(); }

function closeArtPicker()
{
	var ov = document.getElementById("artPicker");
	if(ov) ov.parentNode.removeChild(ov);
	document.removeEventListener("keydown", artPickerKey);
}

/* ========================================================= */
/* ========================================================= */
/*  封神指定 / 伝説指定: js/ban_list.js                         */
/* ========================================================= */
/* BAN_LIST = { fushin: [カード名...], densetsu: [カード名...] }
 * 封神指定：デッキに入れられない／伝説指定：1枚まで (カード名で比對，異圖・再録も同じ) */
var banIndex = null;

function buildBanIndex()
{
	banIndex = {};
	if(typeof BAN_LIST === 'undefined') return;
	(BAN_LIST.densetsu || []).forEach(function(n) { banIndex[n] = "伝説指定"; });
	(BAN_LIST.fushin || []).forEach(function(n) { banIndex[n] = "封神指定"; });	// 封神優先
}

// 該卡的指定 (陣列，沒有的話空陣列)
function banOf(c)
{
	if(!banIndex) buildBanIndex();
	return banIndex[c[NAME]] ? [banIndex[c[NAME]]] : [];
}

// 加入時檢查：回傳錯誤訊息 ("" = OK)
function banCheck(c)
{
	var b = banOf(c)[0];
	if(b == "封神指定") return "封神指定のカードは使用できません";
	if(b == "伝説指定")
	{
		var n = deckArr.filter(function(x) { return x[NAME] == c[NAME]; }).length;
		if(n >= 1) return "伝説指定のカードは1枚までです";
	}
	return "";
}

// 目前牌組違反的項目
function deckViolations()
{
	var out = [], seen = {};
	deckArr.forEach(function(c) {
		var b = banOf(c)[0];
		if(!b || seen[c[NAME]]) return;
		seen[c[NAME]] = true;
		var n = deckArr.filter(function(x) { return x[NAME] == c[NAME]; }).length;
		if(b == "封神指定") out.push(b + "「" + c[NAME] + "」" + n + "枚");
		else if(n > 1) out.push(b + "「" + c[NAME] + "」" + n + "枚 (1枚まで)");
	});
	return out;
}

function banInfoHtml(c)
{
	var b = banOf(c)[0];
	if(!b) return "";
	return "<b>" + b + "</b>　" + (b == "封神指定" ? "使用不可" : "1枚まで") + (typeof BAN_LIST !== "undefined" && BAN_LIST.updated ? "<br><span style='font-size:11px;color:#888;'>" + escapeHtml(BAN_LIST.updated) + "</span>" : "");
}
