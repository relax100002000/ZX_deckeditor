# -*- coding: utf-8 -*-
"""
Z/X カードリスト (https://haronomagia.com/zxcard/) の全カードを data/*.js に変換する。

使い方:
  1. ブラウザで https://haronomagia.com/zxcard/ を開き、tools/scrape_console.js を Console で実行
     → zx_raw.json がダウンロードされる
  2. python tools/build_data.py <zx_raw.json のパス>
     → data/zx_*.js、js/card_info.js (SERIES / SET_NAMES)、js/ban_list.js を生成
"""
import json, re, sys, os, html, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
raw = json.load(open(sys.argv[1], encoding="utf-8"))
fetched = raw.get("fetched", "")[:10]

# 収録分類 (表示順)：(名稱, 檔名, 判定函式(弾コード, サイトの分類))
GROUPS = [
	("イグニッションパック (IG)", "zx_ig", lambda p, cat: p.startswith("IG")),
	("ブースターパック B26～B51", "zx_b2", lambda p, cat: re.fullmatch(r"B\d+", p) and int(p[1:]) >= 26),
	("ブースターパック B01～B25", "zx_b1", lambda p, cat: re.fullmatch(r"B\d+", p) and int(p[1:]) < 26),
	("エクストラパック (E)", "zx_e", lambda p, cat: cat == "エクストラ"),
	("カードガチャ限定 (G)", "zx_g", lambda p, cat: cat.startswith("カードガチャ")),
	("スタートダッシュ・構築済みデッキ", "zx_sd", lambda p, cat: cat.startswith("スタートダッシュ")),
	("プレミアムパック (ZP)", "zx_zp", lambda p, cat: cat == "プレミアムパック"),
	("プロモーションカード (P / PR)", "zx_pr", lambda p, cat: cat.startswith("プロモーション")),
	("その他 (CP / F / M / MC / V / Y)", "zx_other", lambda p, cat: True),
]

COLOR_ICON = {"[赤]": "赤", "[青]": "青", "[白]": "白", "[黒]": "黒", "[緑]": "緑", "[無]": "無"}

def prefix(cid):
	return cid.split("-")[0]

def clean_text(t):
	t = re.sub(r"<br\s*/?>", "\n", t)
	t = re.sub(r"<[^>]+>", "", t)
	t = html.unescape(t).replace(" ", " ")
	t = re.sub(r"《(.)(\d+)・.[０-９]+》", r"《\1\2》", t)	# 《赤1・赤１》 → 《赤1》
	t = "<br>".join(x.strip() for x in t.split("\n"))
	return t.strip()

def img_path(p):
	return re.sub(r"^\./images/", "", p or "")

# 英語版（P44 英語版、P45 英語版 等）不收錄：日版都有對應卡，且英文卡名會讓同名 4 枚檢查失效
raw["series"] = [x for x in raw["series"] if "英語版" not in x[2]]

# ---- 1. 依弾コード決定所屬分類 (同一弾コード出現在多個分類時，以張數多者為準) ----
pcount = collections.defaultdict(collections.Counter)
pname = collections.defaultdict(collections.Counter)
for cat, sid, sname in raw["series"]:
	for c in raw["res"][str(sid)]["cards"]:
		p = prefix(c["id"])
		pcount[p][cat] += 1
		nm = re.sub(r"^\S+[\s　]+", "", sname).strip()
		pname[p][nm] += 1

def group_of(p):
	cat = pcount[p].most_common(1)[0][0]
	for i, g in enumerate(GROUPS):
		if g[2](p, cat):
			return i

# ---- 2. 卡片 ----
rows = [[] for _ in GROUPS]
alts = [collections.OrderedDict() for _ in GROUPS]
base = {}	# ID → (group, row)
ban = {"封神指定": set(), "伝説指定": set()}
seen_src = collections.defaultdict(set)

for cat, sid, sname in raw["series"]:
	for c in raw["res"][str(sid)]["cards"]:
		cid = c["id"]
		gi = group_of(prefix(cid))
		src = img_path(c["img"])
		holo = img_path(c["holo"])
		for b in c["bikou"]:
			m = re.search(r"「(封神指定|伝説指定)」されています", b)
			if m: ban[m.group(1)].add(c["name"])
		if cid in base:
			# 同じカード番号：画像が違えばパラレル
			g0, r0 = base[cid]
			if src and src not in seen_src[cid]:
				seen_src[cid].add(src)
				k = len([a for a in alts[g0].get(cid, []) if not a[0].endswith("_h")]) + 1
				alts[g0].setdefault(cid, []).append([cid + "-P" + str(k), c["rare"], c["rec"], src])
			continue
		colors = "".join(COLOR_ICON[i] for i in c["icons"] if i in COLOR_ICON)
		if len(colors) > 1: colors = colors.replace("無", "")
		text = clean_text(c["text"])
		icons = []
		if any("イグニッション" in i for i in c["icons"]): icons.append("ig")
		if re.search(r"(^|<br>)≪S≫ライフリカバリー", text): icons.append("lr")
		if re.search(r"(^|<br>)≪S≫ヴォイドブリンガー", text): icons.append("vb")
		if any("エヴォルシード" in i for i in c["icons"]): icons.append("evol")
		if re.search(r"(^|<br>)≪常≫スタートカード", text): icons.append("start")
		if c["noentry"]:
			text = ("（公式サイト未掲載：テキストは暫定）<br>" + text) if text else "（公式サイト未掲載）"
		row = [cid, c["name"], c["kana"], c["type"], colors, c["cost"], c["power"],
			c["race"].replace("／", "/").replace(" ", ""), " ".join(icons), c["rare"], c["rec"],
			text, html.unescape(c["flavor"]), src, c["illust"], c["life"]]
		rows[gi].append(row)
		base[cid] = (gi, row)
		seen_src[cid].add(src)
		if holo and holo not in seen_src[cid]:
			seen_src[cid].add(holo)
			alts[gi].setdefault(cid, []).append([cid + "_h", c["rare"] + " ホロ", c["rec"], holo])

# ---- 3. 出力 ----
def js(v):
	return json.dumps(v, ensure_ascii=False)

os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
series_js = []
for i, (gname, fname, _) in enumerate(GROUPS):
	r = rows[i]
	codes = sorted(set(prefix(x[0]) for x in r), key=lambda s: re.sub(r"\d+", lambda m: m.group(0).zfill(4), s))
	series_js.append([gname, codes, fname, []])
	with open(os.path.join(ROOT, "data", fname + ".js"), "w", encoding="utf-8", newline="\n") as f:
		f.write("// %s — Z/X カードリスト (haronomagia.com/zxcard) より %s 取得，%d 枚\n" % (gname, fetched, len(r)))
		f.write("// [ID, NAME, KANA, KIND, COLOR, COST, POWER, RACE, ICON, RARE, PRODUCT, TEXT, FLAVOR, SRC, ILLUST, LIFE]\n")
		f.write('zxAddData("%s", [\n' % fname)
		f.write(",\n".join("\t" + js(x) for x in r))
		f.write("\n], {\n")
		f.write(",\n".join("\t%s: %s" % (js(k), js(v)) for k, v in alts[i].items()))
		f.write("\n});\n")
	print(fname, len(r), "cards,", sum(len(v) for v in alts[i].values()), "alts")

set_names = {p: pname[p].most_common(1)[0][0] for p in pcount}  # (英語版は上で除外済み)
with open(os.path.join(ROOT, "js", "series_info.js"), "w", encoding="utf-8", newline="\n") as f:
	f.write("// 自動生成 (tools/build_data.py)：Z/X カードリスト (haronomagia.com/zxcard) %s 取得\n" % fetched)
	f.write("// 収録分類：[名稱, [弾コード...], 資料檔, [弾コード接頭字母...]]\n")
	f.write("const SERIES = [\n" + ",\n".join("\t" + js(s) for s in series_js) + "\n];\n\n")
	f.write("// 弾コード → 商品名\nconst SET_NAMES = {\n")
	f.write(",\n".join("\t%s: %s" % (js(k), js(set_names[k])) for k in sorted(set_names, key=lambda s: re.sub(r"\d+", lambda m: m.group(0).zfill(4), s))))
	f.write("\n};\n")

with open(os.path.join(ROOT, "js", "ban_list.js"), "w", encoding="utf-8", newline="\n") as f:
	f.write("/*\n\tZ/X 封神指定・伝説指定\n\t出典: Z/X カードリスト (haronomagia.com/zxcard) 各カードの備考欄，%s 取得 (tools/build_data.py で自動生成)\n*/\n" % fetched)
	f.write("const BAN_LIST = {\n\tupdated: %s,\n" % js("Z/X カードリスト " + fetched + " 時点"))
	f.write("\tfushin: %s,\n\tdensetsu: %s\n};\n" % (js(sorted(ban["封神指定"])), js(sorted(ban["伝説指定"] - ban["封神指定"]))))
print("total", len(base), "封神", len(ban["封神指定"]), "伝説", len(ban["伝説指定"]))
