/* Z/X カード検索 — 統一規則：沒選＝不限制、選了＝只要這些；同組 OR、跨組 AND
 * 卡片資料分成多個 data/zx_*.js，需要時才載入（篩選面板最上方選要載入的収録分類） */
'use strict';
(function(){
var THEME_KEY = 'zxsearch_theme', LOADED_KEY = 'zxsearch_series', PAGE_SIZE = 60, CMT = '_ZXcomment';
var results = [], shown = 0, currentIdx = -1;
function el(id){ return document.getElementById(id); }
function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function norm(s){ return String(s).normalize('NFKC').toUpperCase(); }
function srcUrl(p){ return /^https?:/.test(p) ? p : IMG_BASE + p; }
// 縮圖：real/xxx → thumb/xxx（ホロ版 _h 沒有縮圖，用原圖）
function toThumb(p){ p = String(p || ''); return /_h\.jpg$/.test(p) ? p : p.replace(/^real\//, 'thumb/'); }
function thumbOf(c){ return srcUrl(toThumb(c[SRC])); }
function fullOf(c){ return srcUrl(c[SRC] || ''); }
function thumbPath(p){ return srcUrl(toThumb(p)); }
// 縮圖讀不到時改讀原圖
document.addEventListener('error', function(e){
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var s = img.getAttribute('src') || '';
	if(s.indexOf('/images/thumb/') != -1) img.setAttribute('src', s.replace('/images/thumb/', '/images/real/'));
}, true);

/* ===== 卡片資料（動態載入） ===== */
var SERIES_LIST = (typeof SERIES !== 'undefined') ? SERIES : [];
var BYID = {}, altBase = {}, altOrig = {}, loadedFiles = {}, loadingFiles = {};
var CARDS = [];
var KIND_LIST = KIND_ORDER.slice();
function raceList(c){ return c[RACE] ? c[RACE].split('/') : []; }
function iconList(c){ return c[ICON] ? c[ICON].split(' ').filter(Boolean) : []; }
function colorList(c){ return c[COLOR] ? c[COLOR].split('').filter(function(x){ return COLOR_HEX[x]; }) : []; }
function colorKey(c){ var l = colorList(c); return l.length > 1 ? '混' : (l[0] || '無'); }
function setOfId(id){ return String(id).trim().split('-')[0]; }
function costNum(c){ if(c[COST] === '') return null; var n = parseInt(c[COST], 10); return isNaN(n) ? Infinity : n; }
function powerNum(c){ if(c[POWER] === '') return null; var n = parseInt(c[POWER], 10); return isNaN(n) ? null : n; }
var banIndex = null;
function banOf(c){
	if(!banIndex){
		banIndex = {};
		if(typeof BAN_LIST !== 'undefined'){
			(BAN_LIST.densetsu || []).forEach(function(n){ banIndex[n] = '伝説指定'; });
			(BAN_LIST.fushin || []).forEach(function(n){ banIndex[n] = '封神指定'; });
		}
	}
	return banIndex[c[NAME]] || '';
}
function altIds(c){ return (ALT_ART[c[ID]] || []).map(function(a){ return a[0]; }); }
function buildItem(c, i){
	var cl = colorList(c), ic = iconList(c);
	return {
		c: c, idx: i,
		v: {
			type: [c[KIND]],
			color: cl.length ? cl : ['無'],
			cost: c[COST] !== '' ? [c[COST]] : [],
			race: raceList(c),
			icon: ic,
			set: [setOfId(c[ID])],
			ban: banOf(c) ? [banOf(c)] : [],
			rarity: []
		},
		power: powerNum(c), cost: costNum(c), hay: ''
	};
}
// data/zx_*.js 會呼叫這個函式加入卡片與異圖
window.zxAddData = function(file, rows, alt){
	var added = [];
	for(var i = 0; i < rows.length; i++){
		if(BYID[rows[i][ID]]) continue;
		BYID[rows[i][ID]] = rows[i];
		cardData.push(rows[i]);
		var x = buildItem(rows[i], CARDS.length); CARDS.push(x); added.push(x);
	}
	for(var b in (alt || {})) if(!ALT_ART[b]){ ALT_ART[b] = alt[b]; alt[b].forEach(function(a){ altBase[String(a[0]).toUpperCase()] = b; altOrig[String(a[0]).toUpperCase()] = a[0]; }); }
	added.forEach(setVariants);
	loadedFiles[file] = true;
};
/* ===== 稀有度（只在搜尋頁）：沒勾＝每張卡只顯示最低版本（同原本）；勾了＝搜尋結果改列出所選稀有度的各個版本（異圖各自一格） ===== */
// ALT_ART[卡號] = [[異圖卡號, 稀有度（ホロ版是「R ホロ」等）, 収録, 卡圖], …]；第一個版本＝原卡（最低版本）
function rarityOf(v){ return String(v == null ? '' : v).trim(); }
function setVariants(x){
	var c = x.c;
	x.vars = [{id: c[ID], src: c[SRC], rarity: rarityOf(c[RARE]), base: true}];
	(ALT_ART[c[ID]] || []).forEach(function(a){ x.vars.push({id: a[0], src: a[3], rarity: rarityOf(a[1])}); });
	x.v.rarity = [];
	x.vars.forEach(function(r){ if(r.rarity && x.v.rarity.indexOf(r.rarity) == -1) x.v.rarity.push(r.rarity); });
}
function variantRow(c, r){
	var row = c.slice();
	row[ID] = r.id; row[SRC] = r.src; row[RARE] = r.rarity;
	row.baseId = c[ID];
	return row;
}
function baseOf(c){ return (c && c.baseId && BYID[c.baseId]) || c; }   // 異圖格 → 原卡（組牌、指定、註解都以原卡為準）
function artOf(c){ return c && c.baseId ? c[ID] : null; }
function expandRarity(out){
	var sel = state.sel.rarity;
	if(!sel || !sel.length) return out;
	var res = [];
	out.forEach(function(x){
		(x.vars || []).forEach(function(r){
			if(sel.indexOf(r.rarity) == -1) return;
			res.push(r.base ? x : Object.assign({}, x, {c: variantRow(x.c, r), variant: true}));
		});
	});
	return res;
}
function loadFiles(files, cb){
	var need = files.filter(function(f){ return f && !loadedFiles[f]; });
	if(!need.length){ if(cb) cb(); return; }
	var left = need.length;
	setStatus('読み込み中…');
	need.forEach(function(f){
		var done = function(){ if(--left == 0){ setStatus(''); onDataLoaded(); if(cb) cb(); } };
		if(loadingFiles[f]){ loadingFiles[f].push(done); return; }
		loadingFiles[f] = [done];
		var s = document.createElement('script');
		s.src = '../data/' + f + '.js';
		s.onload = s.onerror = function(){
			if(!loadedFiles[f]) toast('data/' + f + '.js 載入失敗');
			var cbs = loadingFiles[f]; delete loadingFiles[f]; cbs.forEach(function(x){ x(); });
		};
		document.head.appendChild(s);
	});
}
function setStatus(t){ if(el('count') && t) el('count').textContent = t; }
function fileForCode(code){
	var t = setOfId(code);
	for(var i = 0; i < SERIES_LIST.length; i++) if(SERIES_LIST[i][1].indexOf(t) != -1) return SERIES_LIST[i][2];
	var p = t.replace(/\d+$/, '');
	for(i = 0; i < SERIES_LIST.length; i++) if((SERIES_LIST[i][3] || []).indexOf(p) != -1) return SERIES_LIST[i][2];
	return null;
}
function filesForCodeText(text){
	var files = [];
	String(text || '').replace(/\r/g, '').split(/[\n,]/).forEach(function(x){
		x = x.trim(); if(!x || x == 'deck') return;
		var f = fileForCode(x); if(f && files.indexOf(f) == -1) files.push(f);
	});
	return files;
}
function loadedList(){ return Object.keys(loadedFiles); }
function saveLoaded(){ try { localStorage.setItem(LOADED_KEY, JSON.stringify(loadedList())); } catch(e){} }

/* ===== 條件組定義 ===== */
function ordered(pref, all){ return pref.filter(function(v){ return all.indexOf(v) != -1; }).concat(all.filter(function(v){ return pref.indexOf(v) == -1; })); }
function allValues(key){ var a = {}; CARDS.forEach(function(x){ x.v[key].forEach(function(v){ a[v] = 1; }); }); return Object.keys(a); }
function numSort(a, b){ var x = parseInt(a, 10), y = parseInt(b, 10); x = isNaN(x) ? 999 : x; y = isNaN(y) ? 999 : y; return x - y || (a < b ? -1 : 1); }
function setKey(s){ return s.replace(/\d+/g, function(d){ return ('0000' + d).slice(-4); }); }
var COLOR_CLASS = {'赤':'k-r','青':'k-u','白':'k-w','黒':'k-b','緑':'k-g','無':'k-n'};
var labelHtmlC = {}; Object.keys(COLOR_CLASS).forEach(function(k){ labelHtmlC[k] = '<i class="color-chip" style="background:' + COLOR_HEX[k] + '"></i>' + k; });
var labelHtmlI = {}; ICON_ORDER.forEach(function(k){ labelHtmlI[k] = esc(ICON_NAME[k]); });

function typesSel(){ return state.sel.type; }
function typeAllows(list){ var s = typesSel(); return !s.length || s.some(function(t){ return list.indexOf(t) != -1; }); }
var ZXKINDS = ['ゼクス','ゼクス エクストラ','ゼクス オーバーブースト'];
// 稀有度：低 → 高，ホロ版接在原稀有度後面；其他（特殊稀有度）依字母排在後面
var RARITY_ORDER = [];
['C','N','UC','R','R+','RR','SR','SSR','UR','LR','SEC','PR','F'].forEach(function(r){ RARITY_ORDER.push(r, r + ' ホロ'); });
RARITY_ORDER.push('ホロ');
var FACETS = [
	{key:'type', label:'カード種類', values: KIND_LIST, dynamic:true},
	{key:'color', label:'色（混色は含む色すべてに入る）', values:['赤','青','白','黒','緑','無'], colorMode:true, labelHtml: labelHtmlC, modal:'cm'},
	{key:'cost', label:'コスト', values:[], dynamic:true, scroll:true},
	{key:'power', label:'パワー', range:true},
	{key:'race', label:'種族', values:[], dynamic:true, scroll:true, modal:'rm'},
	{key:'icon', label:'アイコン', values: ICON_ORDER, labelHtml: labelHtmlI, modal:'im'},
	{key:'ban', label:'指定', values:['封神指定','伝説指定']},
	{key:'rarity', label:'稀有度', values:[], dynamic:true, scroll:true},
	{key:'set', label:'弾', values:[], dynamic:true, scroll:true, labelOf:function(v){ return esc(v) + (SET_NAMES[v] ? ' <small>' + esc(SET_NAMES[v]) + '</small>' : ''); }}
];
var MODE_HINT = {any:'任一：具有任一個所選項目即可。', all:'全部：所選項目都要有，可以多出其他項目。', exact:'完全一致：剛好就是所選項目，不能多也不能少。'};
function facet(key){ return FACETS.filter(function(f){ return f.key == key; })[0]; }
function visible(f){ return !f.show || f.show(); }
function refreshFacetValues(){
	facet('type').values = ordered(KIND_ORDER, allValues('type'));
	facet('cost').values = allValues('cost').sort(numSort);
	facet('race').values = allValues('race').sort();
	var rv = allValues('rarity');
	facet('rarity').values = RARITY_ORDER.filter(function(v){ return rv.indexOf(v) != -1; }).concat(rv.filter(function(v){ return RARITY_ORDER.indexOf(v) == -1; }).sort());
	facet('set').values = allValues('set').sort(function(a, b){ return setKey(a) < setKey(b) ? -1 : 1; });
}

/* ===== 狀態（同步到網址） ===== */
var state = {q:'', sel:{}, mode:{color:'any', race:'any', icon:'any'}, range:{power:[null,null]}, sort:'id', dir:1};
FACETS.forEach(function(f){ if(!f.range) state.sel[f.key] = []; });

function toURL(){
	var p = new URLSearchParams();
	if(state.q) p.set('q', state.q);
	FACETS.forEach(function(f){
		if(f.range){ var r = state.range[f.key]; if(r[0] != null || r[1] != null) p.set(f.key, (r[0] != null ? r[0] : '') + '~' + (r[1] != null ? r[1] : '')); }
		else if(state.sel[f.key].length) p.set(f.key, state.sel[f.key].join(','));
	});
	FACETS.forEach(function(f){ if(f.modal && state.mode[f.key] != 'any') p.set(f.modal, state.mode[f.key]); });
	if(state.sort != 'id') p.set('sort', state.sort);
	if(state.dir < 0) p.set('dir', 'desc');
	var s = p.toString();
	history.replaceState(history.state, '', location.pathname + (s ? '?' + s : ''));
}
function fromURL(){
	var p = new URLSearchParams(location.search);
	state.q = p.get('q') || '';
	FACETS.forEach(function(f){
		var v = p.get(f.key); if(!v) return;
		if(f.range){ var m = v.split('~'); state.range[f.key] = [m[0] ? +m[0] : null, m[1] ? +m[1] : null]; }
		else state.sel[f.key] = v.split(',').filter(function(x){ return f.dynamic || f.values.indexOf(x) != -1; });
	});
	FACETS.forEach(function(f){ if(f.modal){ var mv = p.get(f.modal); state.mode[f.key] = (mv == 'all' || mv == 'exact') ? mv : 'any'; } });
	state.sort = p.get('sort') || 'id';
	state.dir = p.get('dir') == 'desc' ? -1 : 1;
}

/* ===== 關鍵字＋語法（類 Scryfall） =====
 * 一般字：空格＝且、-字＝排除、"片語"
 * 欄位：名:/n:  文:/o:  ID:  註:  絵:/illust:（イラスト）
 * 顏色 c：r赤 u青 w白 b黒 g緑 n無（也可直接打 赤青）
 *   c:r 含赤  c=r 剛好赤  c<=ru 只用赤青以內  c!=r 不是剛好赤
 * 數值 cost / pow：= : > >= < <=
 * t:ゼクス（種類）  r:種族  ic:ig（アイコン ig lr vb evol start）  s:IG14（弾）
 * is:/has: fushin densetsu ban alt
 */
var FIELD_ALIAS = {'名':'name','NAME':'name','N':'name','文':'text','TEXT':'text','O':'text','ID':'id','註':'memo','MEMO':'memo','絵':'illust','ILLUST':'illust'};
var COLOR_LETTER = {'R':'赤','U':'青','W':'白','B':'黒','G':'緑','N':'無','赤':'赤','青':'青','白':'白','黒':'黒','緑':'緑','無':'無'};
var KEY_ALIAS = {'C':'color','COLOR':'color','色':'color','COST':'cost','POW':'power','POWER':'power','P':'power',
	'T':'type','TYPE':'type','R':'race','RACE':'race','IC':'icon','ICON':'icon','S':'set','SET':'set','IS':'is','HAS':'is'};
function parseColors(v){
	var out = [], s = norm(v);
	s = s.split(/[,、]/).length > 1 ? s.split(/[,、]/) : s.split('');
	for(var i = 0; i < s.length; i++){ var c = COLOR_LETTER[s[i]]; if(!c) return null; if(out.indexOf(c) == -1) out.push(c); }
	return out.length ? out : null;
}
function setCompare(op, have, want){
	var hasAll = want.every(function(w){ return have.indexOf(w) != -1; });
	var within = have.length > 0 && have.every(function(h){ return want.indexOf(h) != -1; });
	if(op == ':' || op == '>=') return hasAll;
	if(op == '=') return hasAll && have.length == want.length;
	if(op == '!=') return !(hasAll && have.length == want.length);
	if(op == '<=') return within;
	if(op == '>') return hasAll && have.length > want.length;
	if(op == '<') return within && have.length < want.length;
	return false;
}
function numCompare(op, v, n){
	if(v == null || isNaN(v)) return false;
	if(op == ':' || op == '=') return v == n;
	if(op == '!=') return v != n;
	if(op == '>') return v > n; if(op == '>=') return v >= n;
	if(op == '<') return v < n; if(op == '<=') return v <= n;
	return false;
}
function buildSyntax(key, op, val){
	var k = KEY_ALIAS[norm(key)];
	if(!k) return null;
	if(k == 'color'){ var cs = parseColors(val); if(!cs) return null; return function(x){ return setCompare(op, x.v.color, cs); }; }
	if(k == 'cost' || k == 'power'){
		var n = norm(val) == '∞' ? Infinity : +val; if(isNaN(n) || val === '') return null;
		return function(x){ return numCompare(op, x[k], n); };
	}
	if(op != ':' && op != '=') return null;
	var w = norm(val);
	if(k == 'type') return function(x){ return norm(x.c[KIND]).indexOf(w) != -1; };
	if(k == 'race') return function(x){ return x.v.race.some(function(s){ return norm(s).indexOf(w) != -1; }); };
	if(k == 'icon') return function(x){ return x.v.icon.some(function(s){ return norm(s) == w || norm(ICON_NAME[s] || '').indexOf(w) != -1; }); };
	if(k == 'set') return function(x){ return x.v.set[0].toUpperCase() == w || norm(x.c[ID]).indexOf(w) == 0; };
	if(k == 'is'){
		var IS = {'BAN': function(x){ return x.v.ban.length > 0; }, 'FUSHIN': function(x){ return x.v.ban[0] == '封神指定'; }, 'DENSETSU': function(x){ return x.v.ban[0] == '伝説指定'; },
			'ALT': function(x){ return !!ALT_ART[x.c[ID]]; }};
		IS['封神'] = IS.FUSHIN; IS['伝説'] = IS.DENSETSU; IS['指定'] = IS.BAN; IS['異圖'] = IS.ALT;
		return IS[w] || null;
	}
	return null;
}
function parseQuery(q){
	var out = [], re = /(-?)(?:"([^"]*)"|(\S+))/g, m;
	while((m = re.exec(q))){
		var neg = m[1] == '-';
		if(m[2] != null){ var ph = norm(m[2]); if(ph) out.push({neg: neg, field: null, word: ph}); continue; }
		var tok = m[3];
		var sm = tok.match(/^([^\s:：=<>!]+)(>=|<=|!=|=|:|：|>|<)(.+)$/);
		if(sm){
			var op = sm[2] == '：' ? ':' : sm[2], val = sm[3].replace(/^"|"$/g, '');
			var test = buildSyntax(sm[1], op, val);
			if(test){ out.push({neg: neg, test: test}); continue; }
			var field = (op == ':') ? FIELD_ALIAS[norm(sm[1])] : null;
			if(field){ out.push({neg: neg, field: field, word: norm(val)}); continue; }
		}
		var word = norm(tok);
		if(word) out.push({neg: neg, field: null, word: word});
	}
	return out;
}
function plain(t){ return String(t).replace(/<br>/g, ' '); }
function hay(x, field, comments){
	var c = x.c;
	if(field == 'name') return norm(c[NAME] + ' ' + c[KANA]);
	if(field == 'id') return norm(c[ID] + ' ' + altIds(c).join(' '));
	if(field == 'memo') return norm(comments[c[ID]] || '');
	if(field == 'text') return norm(plain(c[TEXT]));
	if(field == 'illust') return norm(c[ILLUST] + ' ' + (ALT_ART[c[ID]] || []).map(function(a){ return a[4] || ''; }).join(' '));
	if(!x.hay) x.hay = norm([c[ID], c[NAME], c[KANA], plain(c[TEXT]), c[RACE], c[KIND], iconList(c).map(function(k){ return ICON_NAME[k] || k; }).join(' '), c[ILLUST], altIds(c).join(' '), c[PRODUCT]].join('\u0001'));
	return x.hay + '\u0001' + norm(comments[c[ID]] || '');
}
function textPass(x, terms, comments){
	for(var i = 0; i < terms.length; i++){
		var t = terms[i], hit;
		if(t.test) hit = t.test(x);
		else hit = hay(x, t.field, comments).indexOf(t.word) != -1;
		if(hit == t.neg) return false;
	}
	return true;
}

/* ===== 篩選（含各選項的張數） ===== */
function facetPass(f, x){
	if(f.range){
		var r = state.range[f.key], v = x[f.key];
		if(r[0] == null && r[1] == null) return true;
		if(v == null) return false;
		return (r[0] == null || v >= r[0]) && (r[1] == null || v <= r[1]);
	}
	var sel = state.sel[f.key];
	if(!sel.length) return true;
	var vals = x.v[f.key];
	if(f.modal && state.mode[f.key] == 'all') return sel.every(function(s){ return vals.indexOf(s) != -1; });
	if(f.modal && state.mode[f.key] == 'exact') return vals.length == sel.length && sel.every(function(s){ return vals.indexOf(s) != -1; });
	return sel.some(function(s){ return vals.indexOf(s) != -1; });
}
function isActive(f){
	if(!visible(f)) return false;
	if(f.range){ var r = state.range[f.key]; return r[0] != null || r[1] != null; }
	return state.sel[f.key].length > 0;
}
var counts = {};
function kindIdx(c){ var i = KIND_ORDER.indexOf(c[KIND]); return i == -1 ? 99 : i; }
function colorIdx(c){ var i = COLOR_ORDER.indexOf(colorKey(c)); return i == -1 ? 99 : i; }
function idKey(c){ return c[ID].replace(/\d+/g, function(d){ return ('0000' + d).slice(-4); }); }
function cmpId(a, b){ var x = idKey(a), y = idKey(b); return x < y ? -1 : (x > y ? 1 : 0); }
function compute(){
	var terms = parseQuery(state.q), comments = {};
	if(terms.length){ for(var k = 0; k < localStorage.length; k++){ var key = localStorage.key(k); if(key && key.slice(-CMT.length) == CMT) comments[key.slice(0, -CMT.length)] = localStorage.getItem(key) || ''; } }
	var act = FACETS.filter(isActive), out = [];
	counts = {}; FACETS.forEach(function(f){ counts[f.key] = {}; });
	function add(f, x){ if(f.range) return; x.v[f.key].forEach(function(v){ counts[f.key][v] = (counts[f.key][v] || 0) + 1; }); }
	CARDS.forEach(function(x){
		if(terms.length && !textPass(x, terms, comments)) return;
		var fails = [];
		for(var i = 0; i < act.length && fails.length < 2; i++) if(!facetPass(act[i], x)) fails.push(act[i]);
		if(!fails.length){ out.push(x); FACETS.forEach(function(f){ add(f, x); }); }
		else if(fails.length == 1) add(fails[0], x);
	});
	var s = state.sort, d = state.dir;
	var skey = {id:null, cost:function(x){ return x.cost; }, power:function(x){ return x.power; }, name:function(x){ return x.c[NAME]; }, color:function(x){ return colorIdx(x.c); }}[s];
	out.sort(function(a, b){
		if(skey){
			var va = skey(a), vb = skey(b);
			if(!(va == null && vb == null)){
				if(va == null) return 1; if(vb == null) return -1;
				var r = typeof va == 'string' ? va.localeCompare(vb, 'ja') : (va == vb ? 0 : va < vb ? -1 : 1);
				if(r) return r * d;
			}
		}
		var c = cmpId(a.c, b.c);
		return skey ? c : c * d;
	});
	return expandRarity(out);
}

/* ===== 畫面 ===== */
function chipHtml(f, v){
	var on = state.sel[f.key].indexOf(v) != -1, n = counts[f.key][v] || 0;
	var label = f.labelHtml && f.labelHtml[v] ? f.labelHtml[v] : f.labelOf ? f.labelOf(v) : esc(v);
	var cls = 'chip' + (f.colorMode ? ' ' + COLOR_CLASS[v] : '') + (!n && !on ? ' zero' : '');
	return '<label class="' + cls + '"><input type="checkbox" data-f="' + f.key + '" value="' + esc(v) + '"' + (on ? ' checked' : '') + '><span>' + label + ' <span class="n">' + n + '</span></span></label>';
}
function loadSectionHtml(){
	var h = '<div class="fgroup"><div class="hd"><h3>読み込む収録分類</h3><span class="sub">' + cardData.length + ' 張已載入</span></div><div class="chips">';
	SERIES_LIST.forEach(function(s){
		var on = !!loadedFiles[s[2]], busy = !!loadingFiles[s[2]];
		h += '<button class="loadbtn' + (on ? ' on' : '') + '" data-load="' + esc(s[2]) + '"' + (on || busy ? ' disabled' : '') + '>' + (on ? '✓ ' : busy ? '… ' : '⬇ ') + esc(s[0]) + '</button>';
	});
	h += '</div><div class="note">資料檔較大（全部約 16MB），選到才載入；牌組裡用到的收錄會自動載入。<button class="loadbtn" id="loadAll" style="margin-left:6px">全部載入</button></div></div>';
	return h;
}
function renderFacets(){
	var scrolls = {}; document.querySelectorAll('#facets .chips.scroll').forEach(function(e){ scrolls[e.dataset.f] = e.scrollTop; });
	var html = '<div class="helpbox">每一組：<b>沒選＝不限制</b>，選了＝只要這些。同組任一符合，不同組要同時符合。數字＝符合其他條件、且具有該選項的張數（0 的選項會變淡）。<br>' +
		'<details><summary><b>搜尋框語法</b>（可和下方條件一起用）</summary>' +
		'空格＝且，<code>-字</code>＝排除，<code>"…"</code>＝片語；<code>名:</code> <code>文:</code> <code>ID:</code> <code>註:</code> <code>絵:</code> 指定欄位<br>' +
		'<b>顏色</b> <code>c</code>：r赤 u青 w白 b黒 g緑 n無（也可打 <code>c:赤青</code>）<br>' +
		'　<code>c:r</code> 含赤　<code>c=r</code> 剛好赤　<code>c=ru</code> 剛好赤青　<code>c<=ru</code> 赤青以內　<code>c!=r</code><br>' +
		'<b>數值</b> <code>cost</code> <code>pow</code>：<code>= > >= < <=</code>，例 <code>cost<=3</code> <code>pow>=10000</code><br>' +
		'<code>t:ゼクス</code> 種類　<code>r:ヴァンパイア</code> 種族　<code>ic:ig</code> アイコン（ig lr vb evol start）　<code>s:IG14</code> 弾<br>' +
		'<code>is:fushin</code> <code>is:densetsu</code> <code>is:ban</code> <code>is:alt</code>（前面加 <code>-</code> 為否定）</details></div>' + loadSectionHtml();
	FACETS.forEach(function(f){
		if(!visible(f)) return;
		var sub = f.ctx ? '<span class="sub">（' + f.ctx + '）</span>' : '';
		var clr = isActive(f) ? '<button data-clear="' + f.key + '">清除</button>' : '';
		html += '<div class="fgroup' + (f.ctx && typesSel().length ? ' ctx' : '') + '"><div class="hd"><h3>' + f.label + sub + '</h3>' + clr + '</div>';
		if(f.range){
			var r = state.range[f.key];
			html += '<div class="range"><input type="number" inputmode="numeric" data-r="' + f.key + '" data-i="0" placeholder="最小" value="' + (r[0] != null ? r[0] : '') + '">〜' +
				'<input type="number" inputmode="numeric" data-r="' + f.key + '" data-i="1" placeholder="最大" value="' + (r[1] != null ? r[1] : '') + '"></div>';
		} else {
			html += '<div class="chips' + (f.scroll ? ' scroll' : '') + '" data-f="' + f.key + '">' + f.values.map(function(v){ return chipHtml(f, v); }).join('') + '</div>';
			if(f.modal){ var md = state.mode[f.key]; html += '<div class="coloropts"><div class="seg small"><span class="seglabel">比對</span><button data-mf="' + f.key + '" data-mode="any" class="' + (md == 'any' ? 'on' : '') + '">任一</button><button data-mf="' + f.key + '" data-mode="all" class="' + (md == 'all' ? 'on' : '') + '">全部</button><button data-mf="' + f.key + '" data-mode="exact" class="' + (md == 'exact' ? 'on' : '') + '">完全一致</button></div></div>' + '<div class="note">' + MODE_HINT[md] + '</div>'; }
		}
		html += '</div>';
	});
	el('facets').innerHTML = html;
	document.querySelectorAll('#facets .chips.scroll').forEach(function(e){ if(scrolls[e.dataset.f]) e.scrollTop = scrolls[e.dataset.f]; });
}
function renderActive(){
	var html = '', n = 0;
	FACETS.forEach(function(f){
		if(!isActive(f)) return;
		var txt;
		if(f.range){ var r = state.range[f.key]; txt = (r[0] != null ? r[0] : '') + '〜' + (r[1] != null ? r[1] : ''); }
		else { var md = f.modal ? state.mode[f.key] : 'any'; txt = state.sel[f.key].map(esc).join(md == 'any' ? '／' : '＋') + (md == 'exact' ? ' のみ' : ''); }
		html += '<button class="achip" data-rm="' + f.key + '"><i>' + f.label.replace(/（.*/, '') + '</i><b>' + txt + '</b><span class="x">✕</span></button>'; n++;
	});
	if(n > 1) html += '<button class="achip clearall" id="chipClearAll">全部清除</button>';
	el('activeChips').innerHTML = html;
	var b = el('filterBadge'); b.hidden = !n; b.textContent = n;
}
function banCls(c){ var b = banOf(c); return b == '封神指定' ? ' banned' : (b ? ' banned2' : ''); }
function cardTile(x, i){
	var c = x.c, dn = deckCopies(baseOf(c));
	return '<button class="card" data-idx="' + i + '"><div class="imgwrap' + banCls(baseOf(c)) + '"><img loading="lazy" decoding="async" src="' + esc(thumbOf(c)) + '" alt="">' + (dn ? '<span class="inDeck">×' + dn + '</span>' : '') + '</div>' +
		'<div class="cap"><div class="cid">' + esc(c[ID]) + '</div><div class="cname">' + esc(c[NAME]) + '</div></div></button>';
}
var RES = [];
function renderMore(){
	if(shown >= results.length) return;
	var end = Math.min(shown + PAGE_SIZE, results.length), html = '';
	for(var i = shown; i < end; i++) html += cardTile(RES[i], i);
	el('grid').insertAdjacentHTML('beforeend', html);
	shown = end;
}
function run(keepScroll){
	RES = compute();
	results = RES.map(function(x){ return x.c; });
	shown = 0;
	el('grid').innerHTML = results.length ? '' : '<div class="empty">' + (cardData.length ? '沒有符合條件的卡片' : '尚未載入卡片資料（⚙ 選擇要載入的收錄分類）') + '</div>';
	renderMore();
	el('count').textContent = results.length + ' / ' + cardData.length + ' 張（已載入' + (state.sel.rarity && state.sel.rarity.length ? '；列出所選稀有度的各版本' : '') + '）';
	el('count2').textContent = results.length;
	el('sort').value = state.sort; el('dir').textContent = state.dir > 0 ? '↑' : '↓';
	renderActive();
	if(el('filterSheet').classList.contains('open')) renderFacets();
	toURL();
	if(!keepScroll) window.scrollTo(0, 0);
}
function onDataLoaded(){ refreshFacetValues(); saveLoaded(); run(true); if(typeof renderDock == 'function') { renderDock(); refreshBadges(); } }
var timer = null;
function runLater(){ clearTimeout(timer); timer = setTimeout(run, 200); }

function clearFacet(key){ var f = facet(key); if(f.range) state.range[key] = [null, null]; else state.sel[key] = []; if(f.modal) state.mode[key] = 'any'; }
function clearAll(){ FACETS.forEach(function(f){ clearFacet(f.key); }); }

/* ===== 事件 ===== */
el('facets').addEventListener('change', function(e){
	var t = e.target;
	if(t.dataset.f){
		var s = state.sel[t.dataset.f], i = s.indexOf(t.value);
		if(t.checked && i == -1) s.push(t.value);
		if(!t.checked && i != -1) s.splice(i, 1);
		var f = facet(t.dataset.f); s.sort(function(a, b){ return f.values.indexOf(a) - f.values.indexOf(b); });
		run(true);
	} else if(t.dataset.r){
		state.range[t.dataset.r][+t.dataset.i] = t.value === '' ? null : +t.value;
		run(true);
	}
});
el('facets').addEventListener('click', function(e){
	var m = e.target.closest('[data-mode]'), c = e.target.closest('[data-clear]'), l = e.target.closest('[data-load]');
	if(m){ state.mode[m.dataset.mf] = m.dataset.mode; run(true); }
	if(c){ clearFacet(c.dataset.clear); run(true); }
	if(l){ loadFiles([l.dataset.load], function(){ renderFacets(); }); renderFacets(); }
	if(e.target.id == 'loadAll'){ if(confirm('全部收錄分類約 16MB，確定要載入嗎？')) { loadFiles(SERIES_LIST.map(function(s){ return s[2]; }), function(){ renderFacets(); }); renderFacets(); } }
});
el('activeChips').addEventListener('click', function(e){
	var b = e.target.closest('.achip'); if(!b) return;
	if(b.id == 'chipClearAll') clearAll(); else clearFacet(b.dataset.rm);
	run();
});
el('clearAll').addEventListener('click', function(){ clearAll(); run(true); });
el('q').addEventListener('input', function(){ state.q = this.value; el('searchbox').classList.toggle('has', !!this.value); runLater(); });
el('q').addEventListener('keydown', function(e){ if(e.key == 'Enter'){ this.blur(); run(); } });
el('clearText').addEventListener('click', function(){ el('q').value = state.q = ''; el('searchbox').classList.remove('has'); run(); });
el('sort').addEventListener('change', function(){ state.sort = this.value; state.dir = (this.value == 'power') ? -1 : 1; run(); });
el('dir').addEventListener('click', function(){ state.dir = -state.dir; run(); });
el('shareBtn').addEventListener('click', function(){
	var b = this;
	(navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(function(){ b.textContent = '✓'; }, function(){ prompt('網址', location.href); }).then(function(){ setTimeout(function(){ b.textContent = '🔗'; }, 1200); });
});
el('filterBtn').addEventListener('click', function(){ renderFacets(); openSheet('filterSheet'); });
new IntersectionObserver(function(en){ if(en[0].isIntersecting) renderMore(); }, {rootMargin: '800px'}).observe(el('sentinel'));

var openStack = [];
function openSheet(id){ var s = el(id); if(!s.classList.contains('open')){ s.classList.add('open'); openStack.push(id); history.pushState({sheet: id}, '', location.href); document.body.style.overflow = 'hidden'; } }
function closeTop(){ var id = openStack.pop(); if(id) el(id).classList.remove('open'); if(!openStack.length) document.body.style.overflow = ''; }
window.addEventListener('popstate', closeTop);
document.querySelectorAll('[data-close]').forEach(function(b){ b.addEventListener('click', function(){ if(openStack.length) history.back(); }); });

function applyTheme(){ var t = localStorage.getItem(THEME_KEY); if(t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
el('themeBtn').addEventListener('click', function(){
	var dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme == 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
	localStorage.setItem(THEME_KEY, dark ? 'light' : 'dark'); applyTheme();
});

/* ===== 詳情 ===== */
function colorChips(c){
	var cl = colorList(c);
	if(!cl.length) return '<i class="color-chip" style="background:' + COLOR_HEX['無'] + '"></i>無';
	return cl.map(function(k){ return '<i class="color-chip" style="background:' + COLOR_HEX[k] + '"></i>' + k; }).join(' ');
}
function formatText(t){
	return String(t).split('<br>').map(function(line){
		var s = esc(line);
		s = s.replace(/(\[(?:自|常|起|☆|S|Zo|Lv)\]|≪(?:自|常|起|S|イベント|ゼロオプティマ|○)≫)/g, '<b style="color:#1565c0">$1</b>');
		s = s.replace(/(《(?:赤|青|白|黒|緑|無)\d+》)/g, '<b style="color:#c77700">$1</b>');
		s = s.replace(/(【(?:有効|誘発|効果|コスト)】)/g, '<b style="color:#6a1b9a">$1</b>');
		return s;
	}).join('<br>');
}
function infoTable(c, art){
	var rows = [];
	function r(label, val){ if(val !== '' && val != null) rows.push('<tr><th>' + label + '</th><td>' + val + '</td></tr>'); }
	r('カード番号', esc(art.key));
	r('カード名', esc(c[NAME]));
	r('種類', esc(c[KIND]));
	r('色', colorChips(c));
	r('コスト', esc(c[COST]));
	r('パワー', esc(c[POWER]));
	r('ライフ', esc(c[LIFE]));
	if(c[RACE]) r('種族', raceList(c).map(function(f){ return '[' + esc(f) + ']'; }).join(' '));
	if(c[ICON]) r('アイコン', iconList(c).map(function(k){ return esc(ICON_NAME[k] || k); }).join('／'));
	var b = banOf(c);
	if(b) rows.push('<tr class="ban"><th>使用制限</th><td>' + esc(b) + '　' + (b == '封神指定' ? '使用不可' : '1枚まで') + '</td></tr>');
	var sc = setOfId(c[ID]);
	if(c[TEXT]) rows.push('<tr><td colspan="2">' + formatText(c[TEXT]) + '</td></tr>');
	// 風味文字（フレーバー）暫不顯示
	return '<table class="info">' + rows.join('') + '</table>';
}
function artsOf(c){
	var list = [{key: c[ID], src: fullOf(c), thumb: thumbOf(c)}];
	(ALT_ART[c[ID]] || []).forEach(function(a){ list.push({key: a[0], src: srcUrl(a[3]), thumb: thumbPath(a[3])}); });
	return list;
}
function showDetail(idx){
	currentIdx = idx;
	var d = baseOf(results[idx]), arts = artsOf(d), art0 = artOf(results[idx]);
	var k0 = Math.max(0, arts.map(function(a){ return a.key; }).indexOf(art0));
	el('detailTitle').textContent = arts[k0].key;
	var cm = localStorage.getItem(d[ID] + CMT) || '';
	el('detailBody').innerHTML =
		'<div class="navrow"><button class="btn" id="prevCard"' + (idx <= 0 ? ' disabled' : '') + '>‹ 上一張</button>' +
		'<span class="note">' + (idx + 1) + ' / ' + results.length + '</span>' +
		'<button class="btn" id="nextCard"' + (idx >= results.length - 1 ? ' disabled' : '') + '>下一張 ›</button></div>' +
		'<img class="detail-img" id="detailImg" src="' + esc(arts[k0].src) + '" alt="' + esc(arts[k0].key) + '">' +
		altArtBlock(arts, k0) +
		deckRowHtml() +
		infoTable(d, arts[k0]) +
		'<div class="comment"><h3>註解（與 deckeditor 共用，可被關鍵字搜尋）</h3><textarea id="comment">' + esc(cm) + '</textarea>' +
		'<button class="btn" id="saveComment">更新</button></div>';
	el('detailBody').scrollTop = 0;
	wireAltArt(arts);
	wireDetailDeck(d);
	if(k0) detailArt = arts[k0].key;   // 從異圖格點進來：預設加入牌組的就是這張圖
	el('prevCard').onclick = function(){ if(idx > 0) showDetail(idx - 1); };
	el('nextCard').onclick = function(){ if(idx < results.length - 1) showDetail(idx + 1); };
	el('saveComment').onclick = function(){
		var v = el('comment').value;
		if(v != '') localStorage.setItem(d[ID] + CMT, v); else localStorage.removeItem(d[ID] + CMT);
		this.textContent = '已儲存 ✓'; var b = this; setTimeout(function(){ b.textContent = '更新'; }, 1200);
	};
	openSheet('detailSheet');
}
function altArtBlock(arts, k0){
	if(arts.length <= 1) return '';
	return '<div class="altart"><button class="btn" id="altArtBtn">🖼 看所有異圖（' + arts.length + ' 張）</button>' +
		'<div class="note" id="altArtNow"' + (k0 ? '>上方顯示：' + esc(arts[k0].key) : ' hidden>') + '</div>' +
		'<div class="altart-grid" id="altArtGrid" hidden>' + arts.map(function(a, k){
			return '<button class="altart-item' + (k == (k0 || 0) ? ' on' : '') + '" data-k="' + k + '">' +
				'<img loading="lazy" src="' + esc(a.thumb) + '" alt="" onerror="this.style.opacity=.3"><span>' + esc(a.key) + '</span></button>';
		}).join('') + '</div></div>';
}
function wireAltArt(arts){
	var btn = el('altArtBtn'); if(!btn) return;
	var grid = el('altArtGrid'), now = el('altArtNow'), n = arts.length;
	btn.onclick = function(){
		grid.hidden = !grid.hidden;
		btn.textContent = grid.hidden ? '🖼 看所有異圖（' + n + ' 張）' : '收起異圖';
	};
	grid.onclick = function(e){
		var it = e.target.closest('.altart-item'); if(!it) return;
		var a = arts[+it.dataset.k];
		detailArt = +it.dataset.k == 0 ? null : a.key;
		grid.querySelectorAll('.altart-item').forEach(function(x){ x.classList.toggle('on', x === it); });
		el('detailImg').src = a.src;
		el('detailTitle').textContent = a.key;
		el('detailBody').querySelectorAll('table.info tr').forEach(function(tr){
			var th = tr.querySelector('th'), td = tr.querySelector('td'); if(!th || !td) return;
			if(th.textContent == 'カード番号') td.textContent = a.key;
		});
		now.hidden = +it.dataset.k == 0;
		now.textContent = '上方顯示：' + a.key;
		el('detailBody').scrollTo({top: 0, behavior: 'smooth'});
	};
}

/* ===== 組牌：Z/X 設定 ===== */
var KIND_ZONE = {};
DYNAMIS_KINDS.forEach(function(k){ KIND_ZONE[k] = 'd'; });
MAIN_KINDS.forEach(function(k){ KIND_ZONE[k] = 'm'; });
KIND_ZONE['プレイヤー'] = 'p';
function inZone(z, pred){ return deck[z].filter(function(e){ return pred(e.c); }).length; }
function hasIcon(c, i){ return iconList(c).indexOf(i) != -1; }
var GAME = {
	deckKey: 'zxsearch_deck', ZONES: ['m','d','p'], ZHEAD: {m:'deck', d:'deck', p:'deck'}, ZLABEL: {m:'メインデッキ', d:'デュナミス', p:'プレイヤー'}, ZMAX: {m:50, d:16, p:1},
	namesKey: 'ZXDeckNameList', codeKey: function(n){ return 'ZX_deck_' + n; },
	invalidName: function(n){ return false; },
	zoneOf: function(c){ return KIND_ZONE[c[KIND]] || null; },
	check: function(c, z){
		var all = function(){ return true; };
		if(deck[z].length >= GAME.ZMAX[z]) return GAME.ZLABEL[z] + 'は' + GAME.ZMAX[z] + '枚までです';
		if(z != 'p' && inZone(z, function(x){ return x[NAME] == c[NAME]; }) >= 4) return '同じカード名は4枚までです';
		if(z == 'm' && hasIcon(c, 'ig') && inZone('m', function(x){ return hasIcon(x, 'ig'); }) >= 20) return 'イグニッションアイコンを持つカードは20枚ちょうどです';
		if(z == 'm' && hasIcon(c, 'lr') && inZone('m', function(x){ return hasIcon(x, 'lr'); }) >= 4) return 'ライフリカバリーを持つカードは4枚までです';
		if(z == 'm' && hasIcon(c, 'vb') && inZone('m', function(x){ return hasIcon(x, 'vb'); }) >= 4) return 'ヴォイドブリンガーを持つカードは4枚までです';
		var b = banOf(c);
		if(b == '封神指定') return '封神指定のカードは使用できません';
		if(b == '伝説指定' && GAME.ZONES.some(function(zz){ return inZone(zz, function(x){ return x[NAME] == c[NAME]; }) >= 1; })) return '伝説指定のカードは1枚までです';
		return '';
	},
	add: function(c, art, z){ deck[z].push({c: c, art: art && art != c[ID] ? art : null}); },
	sort: function(z){
		deck[z].sort(function(a, b){
			var x = a.c, y = b.c;
			return kindIdx(x) - kindIdx(y) || (costNum(x) == null ? 99 : costNum(x)) - (costNum(y) == null ? 99 : costNum(y)) || colorIdx(x) - colorIdx(y) || cmpId(x, y) || (GAME.codeId(a) < GAME.codeId(b) ? -1 : GAME.codeId(a) > GAME.codeId(b) ? 1 : 0);
		});
	},
	codeId: function(e){ return e.art || e.c[ID]; },
	entrySrc: function(e){
		if(!e.art) return thumbOf(e.c);
		var a = (ALT_ART[e.c[ID]] || []).filter(function(x){ return x[0] == e.art; })[0];
		return a ? thumbPath(a[3]) : thumbOf(e.c);
	},
	resolve: function(id){
		id = String(id).trim();
		var up = id.toUpperCase();
		if(BYID[id] || BYID[up]) return {c: BYID[id] || BYID[up], art: null};
		var b = altBase[up];
		return b && BYID[b] ? {c: BYID[b], art: altOrig[up]} : null;
	},
	artsOf: function(c){ return artsOf(c).map(function(a){ return {key: a.key, src: a.thumb}; }); },
	applyArt: function(e, key){ e.art = key == e.c[ID] ? null : key; },
	same: function(e, c){ return e.c[ID] == c[ID]; },
	base: function(c){ return c; },
	// Z/X 的 Deck Code 是單行：deck,卡號,卡號,…（メイン→デュナミス→プレイヤー）
	encode: function(){ return ['deck'].concat(['m','d','p'].reduce(function(a, z){ return a.concat(deck[z].map(GAME.codeId)); }, [])).join(','); },
	decode: function(code, cb){
		loadFiles(filesForCodeText(code), function(){
			['m','d','p'].forEach(function(z){ deck[z] = []; });
			var unknown = [];
			String(code || '').replace(/\r/g, '').split(/[\n,]/).map(function(x){ return x.trim(); }).filter(function(x){ return x && x != 'deck'; }).forEach(function(id){
				var e = GAME.resolve(id); if(!e){ unknown.push(id); return; }
				var z = GAME.zoneOf(e.c); if(z) deck[z].push(e);
			});
			['m','d','p'].forEach(GAME.sort);
			if(unknown.length) toast('不明なカード番号: ' + unknown.join(', '));
			cb();
		});
	}
};

/* ===== 組牌（與 ../index.html 共用 localStorage 的牌組清單與 Deck Code） ===== */
/* 需要先定義 GAME：ZONES / ZHEAD / ZLABEL / ZMAX / namesKey / codeKey(name) / zoneOf(c) / check(c, z) / add(c, art, z)
 * sort(z) / codeId(e) / entrySrc(e) / resolve(id) / artsOf(c) → [{key, src}] / applyArt(e, key) / same(e, c) / base(c) / invalidName(name) */
var DECK_KEY = GAME.deckKey, ZONES = GAME.ZONES, ZHEAD = GAME.ZHEAD, ZMAX = GAME.ZMAX, ZLABEL = GAME.ZLABEL;
var deck = {name: '', dirty: false};   // 各區 deck[z] = [{c: 卡, art: 異圖或 null}]
ZONES.forEach(function(z){ deck[z] = []; });
function codeId(e){ return GAME.codeId(e); }
function deckCount(){ return ZONES.reduce(function(t, z){ return t + deck[z].length; }, 0); }
function deckCopies(c){ var z = GAME.zoneOf(c); return z ? deck[z].filter(function(e){ return GAME.same(e, c); }).length : 0; }
// 回傳空字串＝成功，否則是失敗原因
function deckAdd(c, art){
	var z = GAME.zoneOf(c);
	if(!z) return '這類卡不能加入牌組';
	var r = GAME.check(c, z); if(r) return r;
	GAME.add(c, art, z); GAME.sort(z); deckChanged(); return '';
}
function deckRemove(c){
	var z = GAME.zoneOf(c); if(!z) return;
	for(var i = deck[z].length - 1; i >= 0; i--) if(GAME.same(deck[z][i], c)){ deck[z].splice(i, 1); deckChanged(); return; }
}
function deckCode(){ if(GAME.encode) return GAME.encode(); return ZONES.map(function(z){ return [ZHEAD[z]].concat(deck[z].map(codeId)).join(','); }).join('\n'); }
function loadCode(code, cb){
	if(GAME.decode){ GAME.decode(code, function(){ if(cb) cb(); }); return; }
	var rows = {};
	String(code || '').replace(/\r/g, '').split('\n').forEach(function(ln){ var p = ln.trim().split(','); rows[p[0]] = p.slice(1); });
	ZONES.forEach(function(z){ deck[z] = (rows[ZHEAD[z]] || []).map(function(id){ return GAME.resolve(id.trim()); }).filter(Boolean); GAME.sort(z); });
	if(cb) cb();
}

/* 與 index.html 共用的牌組清單 */
function readNames(){
	var raw = localStorage.getItem(GAME.namesKey); if(!raw) return [];
	try { var j = JSON.parse(raw); if(Array.isArray(j)) return j; } catch(e){}
	return raw.split(',').filter(Boolean);
}
function writeNames(a){ localStorage.setItem(GAME.namesKey, JSON.stringify(a)); }
function persistDeck(){ try { localStorage.setItem(DECK_KEY, JSON.stringify({name: deck.name, dirty: deck.dirty, code: deckCode()})); } catch(e){} }
function toast(msg){
	var t = el('toast'); t.textContent = msg; t.classList.add('show');
	clearTimeout(toast.t); toast.t = setTimeout(function(){ t.classList.remove('show'); }, 1600);
}
function deckChanged(){ deck.dirty = true; persistDeck(); renderDock(); refreshBadges(); refreshDetailDeck(); }
function refreshBadges(){
	document.querySelectorAll('#grid .card').forEach(function(t){
		var c = results[+t.dataset.idx]; if(!c) return;
		var n = deckCopies(baseOf(c)), b = t.querySelector('.inDeck');
		if(n){ if(!b){ b = document.createElement('span'); b.className = 'inDeck'; t.querySelector('.imgwrap').appendChild(b); } b.textContent = '×' + n; }
		else if(b) b.remove();
	});
}

function renderDock(){
	el('dockName').textContent = (deck.name || '（未命名）') + (deck.dirty ? ' *' : '');
	el('dockCounts').textContent = ZONES.map(function(z){ return deck[z].length + '/' + ZMAX[z]; }).join('　');
	if(!el('dockPanel').classList.contains('open')) return;
	var names = readNames();
	el('deckSel').innerHTML = '<option value="">（目前工作中的牌組）</option>' + names.map(function(n){ return '<option value="' + esc(n) + '"' + (n == deck.name ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
	var html = '<div class="note" style="margin:0 0 4px">點上方卡庫的卡＝加入牌組，長按＝看詳細；長按（電腦：右鍵）牌組裡的卡圖可換卡圖</div>';
	ZONES.forEach(function(z){
		var groups = [];
		deck[z].forEach(function(e, i){ var k = codeId(e), g = groups[groups.length - 1]; if(g && g.k == k) g.n++; else groups.push({k: k, e: e, i: i, n: 1}); });
		html += '<div class="dzone"><h4>' + ZLABEL[z] + ' <span>' + deck[z].length + ' / ' + ZMAX[z] + '</span></h4><div class="dgrid">' +
			(groups.length ? groups.map(function(g){
				return '<div class="dcard"><img loading="lazy" src="' + esc(GAME.entrySrc(g.e)) + '" alt="" data-z="' + z + '" data-i="' + g.i + '" data-key="' + esc(g.k) + '">' +
					(g.n > 1 ? '<span class="inDeck">×' + g.n + '</span>' : '') +
					'<div class="dbtn"><button data-dm="' + z + ':' + g.i + '">−</button><button data-dp="' + z + ':' + g.i + '">＋</button></div></div>';
			}).join('') : '<div class="note">尚無卡片</div>') + '</div></div>';
	});
	el('dockBody').innerHTML = html;
}
function setDockOpen(open){
	el('dockPanel').classList.toggle('open', open);
	el('dockArrow').textContent = open ? '▼' : '▲';
	document.body.classList.toggle('dockOpen', open);
	if(open) renderDock();
}
function entryAt(s){ var p = s.split(':'); return {z: p[0], e: deck[p[0]][+p[1]]}; }
el('dockBar').addEventListener('click', function(){ setDockOpen(!el('dockPanel').classList.contains('open')); });
el('dockBody').addEventListener('click', function(e){
	var m = e.target.closest('[data-dm]'), p = e.target.closest('[data-dp]'), r;
	if(m){ r = entryAt(m.dataset.dm); if(r.e){ deck[r.z].splice(+m.dataset.dm.split(':')[1], 1); deckChanged(); } }
	else if(p){ r = entryAt(p.dataset.dp); if(r.e){ var msg = deckAdd(r.e.c, r.e.art); if(msg) toast(msg); } }
	else if(e.target.tagName == 'IMG'){ r = entryAt(e.target.dataset.z + ':' + e.target.dataset.i); var b = r.e && GAME.base(r.e.c), i = results.indexOf(b); if(b && i != -1) showDetail(i); else if(b) toast('此卡不在目前搜尋結果中'); }
});
function confirmDiscard(){ return !deck.dirty || deckCount() == 0 || confirm('目前牌組有未儲存的變更，要放棄嗎？'); }
function afterLoad(){ persistDeck(); renderDock(); refreshBadges(); refreshDetailDeck(); }
el('deckSel').addEventListener('change', function(){
	var n = this.value;
	if(!n || !confirmDiscard()){ renderDock(); return; }
	loadCode(localStorage.getItem(GAME.codeKey(n)) || '', function(){ deck.name = n; deck.dirty = false; afterLoad(); });
});
function saveAs(name){
	if(!name){ toast('請輸入牌組名稱'); return; }
	if(GAME.invalidName(name)){ toast('名稱不可用'); return; }
	var names = readNames(), exist = names.indexOf(name) != -1;
	if(exist && name != deck.name && !confirm('已有同名牌組，要覆蓋嗎？')) return;
	localStorage.setItem(GAME.codeKey(name), deckCode());
	if(!exist){ names.push(name); writeNames(names); }
	deck.name = name; deck.dirty = false; persistDeck(); renderDock(); toast('已儲存「' + name + '」（index.html 也看得到）');
}
el('deckSave').addEventListener('click', function(){ if(deck.name) saveAs(deck.name); else { var n = prompt('牌組名稱'); if(n) saveAs(n.trim()); } });
el('deckSaveAs').addEventListener('click', function(){ var n = prompt('另存為（牌組名稱）', deck.name); if(n) saveAs(n.trim()); });
el('deckClear').addEventListener('click', function(){ if(!confirm('清空目前牌組？（不會刪除已儲存的牌組）')) return; ZONES.forEach(function(z){ deck[z] = []; }); deck.name = ''; deck.dirty = false; afterLoad(); });
if(el('deckDelete')) el('deckDelete').addEventListener('click', function(){   // 刪除已儲存的牌組（與 deckeditor 主頁共用）
	var n = el('deckSel').value || deck.name, names = readNames();
	if(!n || names.indexOf(n) == -1){ toast('請先在上方選擇要刪除的已儲存牌組'); return; }
	if(!confirm('刪除已儲存的牌組「' + n + '」？\n（deckeditor 主頁也會一起刪除，無法復原）')) return;
	localStorage.removeItem((typeof GAME !== 'undefined' && GAME.codeKey) ? GAME.codeKey(n) : n);
	writeNames(names.filter(function(x){ return x != n; }));
	if(deck.name == n){ deck.name = ''; deck.dirty = ZONES.some(function(z){ return deck[z].length; }); persistDeck(); }
	renderDock(); toast('已刪除「' + n + '」');
});
el('deckCopy').addEventListener('click', function(){ el('codeText').value = deckCode(); el('codeCopy').textContent = '複製'; openSheet('codeSheet'); });
el('codeCopy').addEventListener('click', function(){
	var t = el('codeText'), b = this; t.select();
	(navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(function(){ b.textContent = '已複製 ✓'; }, function(){ try { document.execCommand('copy'); b.textContent = '已複製 ✓'; } catch(e){ toast('請手動複製'); } });
});
el('deckImport').addEventListener('click', function(){
	var code = prompt('貼上 Deck Code'); if(!code) return;
	if(!confirmDiscard()) return;
	loadCode(code.replace(/\\n/g, '\n'), function(){ deck.name = ''; deck.dirty = true; afterLoad(); });
});
(function restoreDeck(){
	try { var s = JSON.parse(localStorage.getItem(DECK_KEY) || 'null'); if(s){ loadCode(s.code, function(){ deck.name = s.name || ''; deck.dirty = !!s.dirty; renderDock(); refreshBadges(); }); } } catch(e){}
	renderDock();
})();

/* 長按（或右鍵）牌組裡的卡 → 換卡圖 */
var artPick = null;
function openArtPick(c, key){
	var arts = GAME.artsOf(c);
	if(arts.length <= 1){ toast('這張卡沒有其他卡圖'); return; }
	artPick = {c: c, key: key};
	el('artPickTitle').textContent = c[NAME];
	var n = ZONES.reduce(function(t, z){ return t + deck[z].filter(function(e){ return codeId(e) == key; }).length; }, 0);
	el('artPickAll').parentNode.hidden = n < 2;
	el('artPickAll').checked = false;
	el('artPickGrid').innerHTML = arts.map(function(a){
		return '<button class="altart-item' + (a.key == key ? ' on' : '') + '" data-key="' + esc(a.key) + '"><img loading="lazy" src="' + esc(a.src) + '" alt="" onerror="this.style.opacity=.3"><span>' + esc(a.key) + '</span></button>';
	}).join('');
	openSheet('artSheet');
}
el('artPickGrid').addEventListener('click', function(e){
	var it = e.target.closest('.altart-item'); if(!it || !artPick) return;
	var key = artPick.key, all = el('artPickAll').checked, done = 0;
	ZONES.forEach(function(z){
		deck[z].forEach(function(en){
			if(codeId(en) != key) return;
			if(done && !all) return;
			GAME.applyArt(en, it.dataset.key); done++;
		});
	});
	if(done){ ZONES.forEach(GAME.sort); deckChanged(); }
	if(openStack.length) history.back();
	toast('已更換卡圖' + (done > 1 ? '（' + done + ' 張）' : ''));
});
(function(){
	var timer = null, fired = false;
	function clear(){ clearTimeout(timer); timer = null; }
	el('dockBody').addEventListener('pointerdown', function(e){
		var img = e.target.closest('.dcard img'); if(!img || e.button === 2) return;
		fired = false; clear();
		timer = setTimeout(function(){ fired = true; var r = entryAt(img.dataset.z + ':' + img.dataset.i); if(r.e) openArtPick(r.e.c, img.dataset.key); }, 1000);
	});
	['pointerup','pointerleave','pointercancel','pointermove'].forEach(function(ev){ el('dockBody').addEventListener(ev, clear); });
	el('dockBody').addEventListener('contextmenu', function(e){
		var img = e.target.closest('.dcard img'); if(!img) return;
		e.preventDefault(); clear(); fired = true; var r = entryAt(img.dataset.z + ':' + img.dataset.i); if(r.e) openArtPick(r.e.c, img.dataset.key);
	});
	el('dockBody').addEventListener('click', function(e){ if(fired && e.target.closest('.dcard img')){ e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
})();

/* 卡庫：牌組列收起＝點卡看詳細；展開＝點卡加入牌組、長按看詳細 */
(function(){
	var timer = null, fired = false;
	function dockOpen(){ return el('dockPanel').classList.contains('open'); }
	function clear(){ clearTimeout(timer); timer = null; }
	el('grid').addEventListener('pointerdown', function(e){
		var t = e.target.closest('.card'); if(!t || !dockOpen() || e.button === 2) return;
		fired = false; clear();
		timer = setTimeout(function(){ fired = true; showDetail(+t.dataset.idx); }, 1000);
	});
	['pointerup','pointerleave','pointercancel','pointermove'].forEach(function(ev){ el('grid').addEventListener(ev, clear); });
	el('grid').addEventListener('contextmenu', function(e){ if(dockOpen() && e.target.closest('.card')) e.preventDefault(); });
	el('grid').addEventListener('click', function(e){
		var t = e.target.closest('.card'); if(!t) return;
		if(fired){ fired = false; return; }
		if(dockOpen()){ var rc = results[+t.dataset.idx], r = deckAdd(baseOf(rc), artOf(rc)); if(r) toast(r); return; }
		showDetail(+t.dataset.idx);
	});
})();

/* 詳情頁的加入／移除 */
var detailArt = null, detailCard = null;
function deckRowHtml(){ return '<div class="deckrow"><button class="btn" id="dkMinus">－</button><span id="dkInfo"></span><button class="btn primary" id="dkPlus">＋ 加入牌組</button></div>'; }
function refreshDetailDeck(){
	if(!detailCard || !el('dkInfo')) return;
	var z = GAME.zoneOf(detailCard);
	el('dkInfo').textContent = z ? '牌組內 ' + deckCopies(detailCard) + ' 張（' + ZLABEL[z] + ' ' + deck[z].length + '/' + ZMAX[z] + '）' : '此類卡不能加入牌組';
}
function wireDetailDeck(d){
	detailCard = d; detailArt = null;
	if(!el('dkPlus')) return;
	el('dkPlus').onclick = function(){ var r = deckAdd(d, detailArt); if(r) toast(r); };
	el('dkMinus').onclick = function(){ deckRemove(d); };
	refreshDetailDeck();
}

/* ===== 安裝 App / service worker ===== */
var deferredPrompt = null;
// 安裝 App：瀏覽器支援時直接跳出安裝視窗；不支援（iPhone Safari 等）或已被關過時，顯示手動安裝步驟
(function(){
  var btn = el('installBtn'); if(!btn) return;
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  if(standalone){ btn.hidden = true; return; }
  window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); deferredPrompt = e; });
  window.addEventListener('appinstalled', function(){ deferredPrompt = null; btn.hidden = true; });
  btn.addEventListener('click', function(){
    if(deferredPrompt){
      var p = deferredPrompt; deferredPrompt = null; p.prompt();
      if(p.userChoice) p.userChoice.then(function(r){ if(r && r.outcome == 'accepted') btn.hidden = true; });
      return;
    }
    showInstallHelp();
  });
  function showInstallHelp(){
    var ua = navigator.userAgent;
    var ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var android = /Android/.test(ua);
    var steps, note = '';
    if(ios){
      steps = ['用 Safari 開啟這一頁', '點下方工具列的「分享」按鈕（方框加向上箭頭）', '往下找到「加入主畫面」，再點「新增」'];
      note = 'iOS 16.4 以上的 Chrome／Edge 也可從分享選單加入主畫面。';
    } else if(android){
      steps = ['用 Chrome 開啟這一頁', '點右上角的「⋮」選單', '選「安裝應用程式」或「加到主畫面」，再點「安裝」'];
      note = '若選單裡沒有這個選項，可能已經安裝過了，請到手機主畫面或應用程式列表找。';
    } else {
      steps = ['用 Chrome 或 Edge 開啟這一頁', '點網址列右側的「安裝」圖示', '或從右上角選單選「投放、儲存及分享」→「安裝網頁應用程式」（Edge：「應用程式」→「安裝此網站為應用程式」）'];
      note = 'macOS Safari 可用選單「檔案」→「加入 Dock」。';
    }
    var box = el('installHelp');
    if(!box){
      box = document.createElement('div'); box.id = 'installHelp';
      box.addEventListener('click', function(e){ if(e.target === box || e.target.className == 'close') box.hidden = true; });
      document.body.appendChild(box);
    }
    box.innerHTML = '<div class="box" role="dialog" aria-label="安裝 App"><h3>安裝 App</h3><ol>' +
      steps.map(function(s){ return '<li>' + s + '</li>'; }).join('') + '</ol>' +
      (note ? '<p>' + note + '</p>' : '') + '<button class="close" type="button">知道了</button></div>';
    box.hidden = false;
  }
})();
if('serviceWorker' in navigator) window.addEventListener('load', function(){ navigator.serviceWorker.register('sw.js'); });
window.__proto = {state: state, compute: compute, run: run, parseQuery: parseQuery, deck: deck, deckAdd: deckAdd, deckRemove: deckRemove, deckCode: deckCode, loadCode: loadCode, saveAs: saveAs, readNames: readNames, loadFiles: loadFiles, SERIES_LIST: SERIES_LIST, getCARDS: function(){ return CARDS; }, ALT_ART: ALT_ART};
fromURL(); el('q').value = state.q; el('searchbox').classList.toggle('has', !!state.q);
applyTheme(); refreshFacetValues(); run();
(function initData(){
	var init = [];
	try { init = JSON.parse(localStorage.getItem(LOADED_KEY) || '[]') || []; } catch(e){}
	if(!init.length && SERIES_LIST.length) init = [SERIES_LIST[0][2]];
	loadFiles(init);
})();
})();

/* ===== 卡片詳細：左右滑切換上一張／下一張（手機） ===== */
(function(){
	var body = document.getElementById('detailBody'); if(!body) return;
	var sx = 0, sy = 0, st = 0, track = false;
	function scrollsSideways(node){   // 從手指位置往上找：有可以左右捲動的區塊（例如異圖列）就交給它，不切換卡片
		for(; node && node !== body; node = node.parentElement){
			if(node.scrollWidth > node.clientWidth + 1){ var ox = getComputedStyle(node).overflowX; if(ox == 'auto' || ox == 'scroll') return true; }
		}
		return false;
	}
	body.addEventListener('touchstart', function(e){
		track = e.touches.length == 1 && !e.target.closest('input, textarea, select') && !scrollsSideways(e.target);
		if(!track) return;
		sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
	}, {passive: true});
	body.addEventListener('touchmove', function(e){ if(track && e.touches.length > 1) track = false; }, {passive: true});
	body.addEventListener('touchend', function(e){
		if(!track) return; track = false;
		var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
		if(Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - st > 800) return;   // 要夠長、夠水平、夠快
		var b = document.getElementById(dx < 0 ? 'nextCard' : 'prevCard');   // 往左滑＝下一張、往右滑＝上一張
		if(b && !b.disabled) b.click();
	}, {passive: true});
})();

/* ===== 卡圖讀取失敗自動重試（手機快速捲動時，官網圖片偶爾會載入失敗） =====
 * 只處理搜尋結果的卡圖與詳細頁大圖：失敗後隔 1.5／4／8 秒重試；仍失敗就等它下次捲回畫面時再試。 */
(function(){
	var DELAYS = [1500, 4000, 8000];
	function target(img){ return img && img.tagName === 'IMG' && img.closest && (img.closest('#grid') || img.id === 'detailImg'); }
	function withRetry(url, n){
		if(/^data:/.test(url)) return url;
		var base = url.replace(/([?&])_r=\d+(&|$)/, function(m, a, b){ return b ? a : ''; });
		return base + (base.indexOf('?') == -1 ? '?' : '&') + '_r=' + n;
	}
	var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function(en){
		en.forEach(function(e){
			if(!e.isIntersecting) return;
			io.unobserve(e.target);
			var img = e.target; img._retryN = 0;
			img.setAttribute('src', withRetry(img._retryOrig || img.getAttribute('src'), Date.now() % 100000));
		});
	}, {rootMargin: '200px'}) : null;
	document.addEventListener('error', function(e){
		var img = e.target;
		if(!target(img)) return;
		var failed = img.getAttribute('src') || '';
		if(!failed) return;   // 取消讀取（src 被拿掉）不算失敗
		setTimeout(function(){
			if(!img.isConnected || (img.getAttribute('src') || '') !== failed) return;   // 已換成別的圖（例如縮圖改原圖、切換到下一張）就不管
			var n = img._retryN || 0;
			if(!img._retryOrig) img._retryOrig = failed;
			if(n < DELAYS.length){
				img._retryN = n + 1;
				setTimeout(function(){
					if(img.isConnected && (img.getAttribute('src') || '') === failed) img.setAttribute('src', withRetry(img._retryOrig, n + 1));
				}, DELAYS[n]);
			} else if(io){ io.observe(img); }
		}, 0);
	}, true);
	document.addEventListener('load', function(e){ var img = e.target; if(target(img)){ img._retryN = 0; img._retryOrig = null; } }, true);
})();

/* ===== 卡片詳細：舊卡原圖只有 260px 寬，放大到和其他卡差不多大（最寬 420px，不超過畫面寬與 62% 高） ===== */
(function(){
	var MIN_W = 400, TARGET = 420;
	function fit(img){
		if(!img || img.id != 'detailImg') return;
		var w = img.naturalWidth, h = img.naturalHeight;
		if(!w || w >= MIN_W){ img.style.width = ''; return; }
		var box = img.parentElement ? img.parentElement.clientWidth : TARGET;
		img.style.width = Math.floor(Math.min(TARGET, box, window.innerHeight * 0.62 * w / h)) + 'px';
	}
	document.addEventListener('load', function(e){ fit(e.target); }, true);
	window.addEventListener('resize', function(){ fit(document.getElementById('detailImg')); });
})();

/* ===== 卡圖依捲動位置優先讀取 =====
 * 搜尋結果的卡圖先不給 src，進入畫面（上下各預留 300px）才開始讀；
 * 快速捲過、還沒讀完就離開畫面的卡圖會取消讀取，讓頻寬留給目前看得到的卡。 */
(function(){
	var grid = document.getElementById('grid');
	if(!grid || !('IntersectionObserver' in window) || !('MutationObserver' in window)) return;
	var io = new IntersectionObserver(function(entries){
		entries.forEach(function(e){
			var img = e.target, want = img.getAttribute('data-src');
			if(e.isIntersecting){
				if(want){ img.setAttribute('src', want); img.removeAttribute('data-src'); }
			} else if(!img.complete && img.getAttribute('src')){   // 還沒讀完就捲走：取消，回到畫面時再讀
				img.setAttribute('data-src', img.getAttribute('src'));
				img.removeAttribute('src');
			}
		});
	}, {rootMargin: '300px 0px'});
	function adopt(img){
		if(img.__vis) return; img.__vis = true;
		var s = img.getAttribute('src');
		if(s){ img.setAttribute('data-src', s); img.removeAttribute('src'); }
		io.observe(img);
	}
	function scan(node){
		if(node.nodeType != 1) return;
		if(node.tagName == 'IMG') adopt(node);
		else node.querySelectorAll('img').forEach(adopt);
	}
	scan(grid);
	new MutationObserver(function(ms){
		ms.forEach(function(m){
			m.addedNodes.forEach(scan);
			m.removedNodes.forEach(function(n){ if(n.nodeType == 1) (n.tagName == 'IMG' ? [n] : n.querySelectorAll('img')).forEach(function(i){ io.unobserve(i); }); });
		});
	}).observe(grid, {childList: true, subtree: true});
})();
