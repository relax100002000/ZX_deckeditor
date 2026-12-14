/*
	Z/X カードリスト (https://haronomagia.com/zxcard/) 全カード取得スクリプト
	使い方：ブラウザで https://haronomagia.com/zxcard/ を開き、このスクリプトを DevTools Console に貼って実行。
	287 商品を 3 並列で取得 (約 2～3 分)、終わると zx_raw.json がダウンロードされる。
	その後：python tools/build_data.py <zx_raw.json のパス>
*/
(async () => {
	const series = [];
	let cat = "";
	document.querySelectorAll(".series_popup_body ul.submenu > li").forEach(li => {
		if(li.classList.contains("subtitle")) cat = li.textContent.trim();
		else {
			const a = li.querySelector("a");
			const m = a && a.href.match(/series_id=(\d+)/);
			if(m) series.push([cat, +m[1], a.textContent.trim()]);
		}
	});
	const txt = e => { if(!e) return ""; const c = e.cloneNode(true); c.querySelector("span")?.remove(); return c.textContent.replace(/ /g, " ").replace(/\s+/g, " ").trim(); };
	const richHtml = e => {
		if(!e) return "";
		const c = e.cloneNode(true);
		c.querySelectorAll("img").forEach(i => i.replaceWith(document.createTextNode(i.alt || "")));
		c.querySelectorAll("span.no_entry_card").forEach(s => s.remove());
		return c.innerHTML.replace(/<\/?p[^>]*>/g, "").replace(/<br\s*\/?>/g, "<br>").replace(/\s*\n\s*/g, "").replace(/&nbsp;/g, " ").trim();
	};
	const parseCard = dl => {
		const g = s => dl.querySelector(s);
		const img = g("dt.card_image img");
		return {
			id: g(".card_number")?.textContent.trim(), kana: g(".furi")?.textContent.trim(), name: g(".name")?.textContent.trim(),
			icons: [...dl.querySelectorAll("dd.icon img")].map(i => i.alt),
			type: txt(g("dd.type")), race: txt(g("dd.race")), rare: txt(g("dd.rare")), cost: txt(g("dd.cost")), power: txt(g("dd.power")), life: txt(g("dd.life")),
			text: richHtml(g("dd.cardtext_wrap .cardtext")), noentry: !!g("span.no_entry_card"),
			rec: txt(g("dd.recorded:not(.card_mark)")), mark: txt(g("dd.card_mark")), illust: txt(g("dd.illust")), flavor: txt(g("dd.flavor")),
			bikou: [...dl.querySelectorAll("dd.bikou p")].map(p => (p.classList.contains("caution") ? "!" : "") + p.textContent.trim()),
			img: img?.dataset.card_image_local_url || "",
			holo: g("dd.change_image_wrap") ? (img?.dataset.card_image_holo_local_url || "") : ""
		};
	};
	const res = {}, err = [];
	let done = 0;
	const job = async s => {
		for(let t = 0; t < 3; t++) {
			try {
				const h = await (await fetch("/zxcard/?is_cardlist&series_id=" + s[1])).text();
				const d = new DOMParser().parseFromString(h, "text/html");
				res[s[1]] = {cat: s[0], name: s[2], cards: [...d.querySelectorAll("dl.card_info")].map(parseCard)};
				console.log(++done + "/" + series.length, s[2]);
				return;
			} catch(e) { await new Promise(r => setTimeout(r, 2000)); }
		}
		err.push(s[1]);
	};
	const q = [...series];
	const worker = async () => { while(q.length) { await job(q.shift()); await new Promise(r => setTimeout(r, 300)); } };
	await Promise.all([worker(), worker(), worker()]);
	if(err.length) console.warn("failed series_id:", err);
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([JSON.stringify({fetched: new Date().toISOString(), series, res})], {type: "application/json"}));
	a.download = "zx_raw.json";
	document.body.appendChild(a);
	a.click();
})();
