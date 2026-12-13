  const fmt = d3.format(',.0f');
  // 系列の色はページで固定（claude.ai と GitHub Pages で同じ色にする）。値は style.css の --lp-c0〜5
  const C = (i) => `var(--lp-c${i})`;
  const num = (v) => (v === null || v === undefined || v === '') ? null : +v;
  const modeOf = () => { const s = document.querySelector('[data-modetoggle]'); return s && s.value === 'nom' ? 'nom' : 'real'; };
  const MODE_LABEL = {real: '実質（2026年の物価に換算）', nom: '名目（その年の金額）'};
  function notReady(el, s){ el.replaceChildren(); el.textContent = s.status === 'error' ? 'データを読み込めませんでした' : '—'; }
  function tipBox(el){ const t = document.createElement('div'); t.className = 'lp-tip'; t.hidden = true; el.appendChild(t); return t; }
  function showTip(el, tip, x, lines){
    tip.replaceChildren();
    lines.forEach((l, i) => { const d = document.createElement('div'); d.className = i === 0 ? 't' : (l.ev ? 'e' : ''); d.textContent = l.text; tip.appendChild(d); });
    tip.hidden = false;
    const w = el.clientWidth, tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(w - tw, x + 12)) + 'px'; tip.style.top = '8px';
  }
  function axes(svg, x, y, W, H, m, ticks){
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(W - m.l - m.r)).tickFormat(fmt))
      .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'); g.selectAll('text').style('fill', 'var(--cds-text-secondary)'); });
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(ticks).tickFormat((a) => a + '歳').tickSize(3))
      .call((g) => { g.select('.domain').style('stroke', 'var(--cds-chart-axis)'); g.selectAll('line').style('stroke', 'var(--cds-chart-axis)'); g.selectAll('text').style('fill', 'var(--cds-text-secondary)'); });
  }
  const ageTicks = (ages, W) => ages.filter((a) => a % (W < 760 ? 10 : 5) === 0);
  function svgOf(el, W, H, label){ return d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', label); }

  // 棒（収支）＋線（収入・支出）のグラフ。parts=[{k, c}] を積み上げ（1つなら黒字/赤字で色分け）
  function flowChart(el, rows, o, C){
    el.replaceChildren();
    const sfx = '_' + modeOf();
    const R = rows.map((d) => { const r = {age: +d.age, year: d.year, event: d.event}; [o.inc, o.cost].concat(o.parts.map((p) => p.k)).concat(o.extra || []).forEach((k) => { r[k] = num(d[k + sfx]) || 0; }); return r; });
    const W = el.clientWidth || 600, H = 340, m = {t: 14, r: 12, b: 28, l: 60};
    const x = d3.scaleBand().domain(R.map((d) => d.age)).range([m.l + 6, W - m.r]).padding(0.15);
    const segs = R.flatMap((d) => { let pos = 0, neg = 0; return o.parts.map((p) => { const v = d[p.k]; let y0, y1; if (v >= 0) { y0 = pos; y1 = pos + v; pos += v; } else { y0 = neg; y1 = neg + v; neg += v; } return {d, p, v, y0, y1}; }); });
    const lo = Math.min(0, d3.min(segs, (s) => Math.min(s.y0, s.y1))), hi = Math.max(d3.max(R, (d) => Math.max(d[o.inc], d[o.cost])), d3.max(segs, (s) => Math.max(s.y0, s.y1)));
    const y = d3.scaleLinear().domain([lo, hi]).nice().range([H - m.b, m.t]);
    const svg = svgOf(el, W, H, o.label);
    axes(svg, x, y, W, H, m, ageTicks(R.map((d) => d.age), W));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
    svg.append('g').selectAll('rect').data(segs).join('rect').attr('x', (s) => x(s.d.age)).attr('width', x.bandwidth())
      .attr('y', (s) => y(Math.max(s.y0, s.y1))).attr('height', (s) => Math.abs(y(s.y0) - y(s.y1)))
      .style('fill', (s) => s.p.c === 'sign' ? (s.v >= 0 ? 'var(--color-ok)' : 'var(--color-bad)') : C(s.p.c)).style('opacity', (s) => s.p.c === 'sign' ? 0.75 : (s.v >= 0 ? 0.85 : 0.5));
    const cx = (d) => x(d.age) + x.bandwidth() / 2;
    [[o.inc, 0], [o.cost, 1]].forEach(([k, c]) => svg.append('path').datum(R).attr('fill', 'none').style('stroke', C(c)).attr('stroke-width', 2).attr('d', d3.line().x(cx).y((d) => y(d[k]))));
    svg.append('g').selectAll('circle').data(R.filter((d) => d.event)).join('circle').attr('cx', cx).attr('cy', m.t - 6).attr('r', 3.5).style('fill', 'var(--cds-chart-axis)');
    const tip = tipBox(el);
    svg.append('g').selectAll('rect').data(R).join('rect').attr('x', (d) => x(d.age)).attr('width', x.step()).attr('y', 0).attr('height', H - m.b).style('fill', 'transparent')
      .on('mousemove', (ev, d) => showTip(el, tip, cx(d), [{text: `${d.age}歳（${d.year}年）・${modeOf() === 'nom' ? '名目' : '実質'}`}].concat(o.tip(d).map((t) => ({text: t}))).concat(d.event ? [{text: d.event, ev: true}] : [])))
      .on('mouseleave', () => { tip.hidden = true; });
  }
  // 保有額の線グラフ
  // 保有額の線グラフ。目標ライン（年2%・年3%）は data-tgt-for のチェックボックスがオンのときだけ点線で表示
  function balChart(el, rows, o, C){
    el.replaceChildren();
    const sfx = '_' + modeOf();
    const on = (p) => { const b = document.querySelector(`[data-tgt-for="${o.id}"][data-tgt="${p}"]`); return !!(b && b.checked); };
    const T = [{k: 't2', p: '2', c: 4, label: '目標ライン（年2%）'}, {k: 't3', p: '3', c: 5, label: '目標ライン（年3%）'}].filter((t) => on(t.p));
    const R = rows.map((d) => ({age: +d.age, year: d.year, event: d.event, a: num(d[o.keys[0] + sfx]), b: num(d[o.keys[1] + sfx]), n: num(d[o.keys[2] + sfx]), t2: num(d[o.keys[3] + sfx]), t3: num(d[o.keys[4] + sfx])}));
    const W = el.clientWidth || 600, H = 320, m = {t: 12, r: 12, b: 28, l: 64};
    const x = d3.scaleLinear().domain(d3.extent(R, (d) => d.age)).range([m.l + 18, W - m.r - 14]);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(R, (d) => Math.min(d.a, d.b, ...T.map((t) => d[t.k])))), d3.max(R, (d) => Math.max(d.a, d.b, d.n, ...T.map((t) => d[t.k])))]).nice().range([H - m.b, m.t]);
    const svg = svgOf(el, W, H, o.label);
    axes(svg, x, y, W, H, m, W < 760 ? d3.range(30, 101, 10) : d3.range(25, 101, 5));
    if (y.domain()[0] < 0) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
    [['a', 0, null], ['b', 1, null], ['n', 2, '5 4']].concat(T.map((t) => [t.k, t.c, '2 3'])).forEach(([k, c, da]) => {
      const p = svg.append('path').datum(R.filter((d) => k !== 'n' || d.age <= 90)).attr('fill', 'none').style('stroke', C(c)).attr('stroke-width', 2).attr('d', d3.line().x((d) => x(d.age)).y((d) => y(d[k])));
      if (da) p.attr('stroke-dasharray', da);
    });
    const tip = tipBox(el), guide = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('opacity', 0);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('mousemove', (ev) => { const a = Math.round(x.invert(d3.pointer(ev)[0])); const d = R.find((r) => r.age === a); if (!d) return;
        guide.attr('x1', x(a)).attr('x2', x(a)).style('opacity', 1);
        showTip(el, tip, x(a), [{text: `${d.age}歳の年初（${d.year}年）・${modeOf() === 'nom' ? '名目' : '実質'}`}, {text: `運用した場合 ${fmt(d.a)}万円`}, {text: `預金のまま ${fmt(d.b)}万円`}, {text: `必要保有額 ${fmt(d.n)}万円`}]
          .concat(T.map((t) => ({text: `${t.label} ${fmt(d[t.k])}万円`}))).concat(d.event ? [{text: d.event, ev: true}] : [])); })
      .on('mouseleave', () => { tip.hidden = true; guide.style('opacity', 0); });
  }
  const EX = [
    {k: 'couple_living', key: 'couple', label: '夫婦の生活費', c: 0, o: 0.95}, {k: 'child_living', key: 'child', label: '子どもの生活費', c: 0, o: 0.5}, {k: 'leisure', key: 'leisure', label: '車・旅行', c: 0, o: 0.25},
    {k: 'edu_son', key: 'son', label: '長男の教育費', c: 1, o: 0.95}, {k: 'edu_dau', key: 'dau', label: '長女の教育費', c: 1, o: 0.5},
    {k: 'housing', key: 'housing', label: '住居費', c: 2, o: 0.95}, {k: 'onetime', key: 'onetime', label: '一時費用', c: 2, o: 0.5},
    {k: 'medical', key: 'medical', label: '老後の医療費', c: 3, o: 0.95}, {k: 'care', key: 'care', label: '介護・老人ホーム', c: 3, o: 0.5}
  ];
  function exChart(el, rows, C){
    el.replaceChildren();
    const sfx = '_' + modeOf();
    const R = rows.map((d) => { const o = {age: +d.age, year: d.year, event: d.event, total: num(d['total' + sfx]) || 0, jidou: num(d['jidou' + sfx]) || 0}; EX.forEach((e) => { o[e.k] = num(d[e.k + sfx]) || 0; }); return o; });
    const W = el.clientWidth || 600, H = 340, m = {t: 12, r: 12, b: 28, l: 60};
    const x = d3.scaleBand().domain(R.map((d) => d.age)).range([m.l + 16, W - m.r]).padding(0.15);
    const y = d3.scaleLinear().domain([0, d3.max(R, (d) => d.total)]).nice().range([H - m.b, m.t]);
    const svg = svgOf(el, W, H, '世帯の支出の内訳のグラフ');
    axes(svg, x, y, W, H, m, ageTicks(R.map((d) => d.age), W));
    d3.stack().keys(EX.map((e) => e.k))(R).forEach((layer, i) => {
      const e = EX[i];
      svg.append('g').selectAll('rect').data(layer).join('rect').attr('x', (d) => x(d.data.age)).attr('width', x.bandwidth())
        .attr('y', (d) => y(d[1])).attr('height', (d) => Math.max(0, y(d[0]) - y(d[1]))).style('fill', C(e.c)).style('opacity', e.o);
    });
    const tip = tipBox(el);
    svg.append('g').selectAll('rect').data(R).join('rect').attr('x', (d) => x(d.age)).attr('width', x.step()).attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('mousemove', (ev, d) => showTip(el, tip, x(d.age) + x.bandwidth() / 2,
        [{text: `${d.age}歳（${d.year}年）・${modeOf() === 'nom' ? '名目' : '実質'} 合計 ${fmt(d.total)}万円`}]
          .concat(EX.filter((e) => d[e.k] > 0).map((e) => ({text: `${e.label} ${fmt(d[e.k])}万円`})))
          .concat(d.jidou > 0 ? [{text: `（児童手当 ${fmt(d.jidou)}万円を別途受給）`, ev: true}] : [])
          .concat(d.event ? [{text: d.event, ev: true}] : [])))
      .on('mouseleave', () => { tip.hidden = true; });
  }
  const AL = [
    {k: 'safe_p', label: '①安全資産の元本', c: 3, o: 0.95}, {k: 'safe_i', label: '④安全資産の利息', c: 3, o: 0.45},
    {k: 'nisa_p', label: '②NISAの元本', c: 0, o: 0.95}, {k: 'nisa_g', label: '⑤NISAの運用益', c: 0, o: 0.45},
    {k: 'tax_p', label: '③課税口座の元本', c: 1, o: 0.95}, {k: 'tax_g', label: '⑥課税口座の運用益', c: 1, o: 0.45}
  ];
  const KD = [
    {k: 'son_p', label: '長男 元本（贈与額）', c: 4, o: 0.95}, {k: 'son_g', label: '長男 運用益', c: 4, o: 0.45},
    {k: 'son_xp', label: '長男 課税口座の元本（非課税枠の贈与）', c: 4, o: 0.3}, {k: 'son_xg', label: '長男 課税口座の運用益', c: 4, o: 0.15},
    {k: 'dau_p', label: '長女 元本（贈与額）', c: 5, o: 0.95}, {k: 'dau_g', label: '長女 運用益', c: 5, o: 0.45},
    {k: 'dau_xp', label: '長女 課税口座の元本（非課税枠の贈与）', c: 5, o: 0.3}, {k: 'dau_xg', label: '長女 課税口座の運用益', c: 5, o: 0.15}
  ];
  // 「個別株あり」タブ：安全資産・NISA・課税口座に個別株（成長投資枠）を加える
  const ALS = AL.concat([{k: 'st_p', label: '⑦個別株の元本（成長投資枠）', c: 2, o: 0.95}, {k: 'st_g', label: '⑧個別株の値上がり益', c: 2, o: 0.45}]);
  function allocChart(el, rows, C, LIST = AL, label = '妻の資産の内訳のグラフ', who = '妻'){
    el.replaceChildren();
    const sfx = '_' + modeOf();
    const R = rows.map((d) => { const o = {age: +d.age, year: d.year, event: d.event}; LIST.concat([{k: 'total'}, {k: 'invest'}, {k: 'sell'}, {k: 'surplus'}, {k: 'gift_w'}, {k: 'gift_h'}, {k: 'st_buy'}, {k: 'st_div'}]).forEach((e) => { o[e.k] = num(d[e.k + sfx]) || 0; }); return o; });
    const W = el.clientWidth || 600, H = 340, m = {t: 14, r: 12, b: 28, l: 60};
    const x = d3.scaleBand().domain(R.map((d) => d.age)).range([m.l + 16, W - m.r]).padding(0.15);
    R.forEach((d) => { d.sum = d3.sum(LIST, (e) => Math.max(0, d[e.k])); });
    const y = d3.scaleLinear().domain([0, d3.max(R, (d) => d.sum) || 1]).nice().range([H - m.b, m.t]);
    const svg = svgOf(el, W, H, label);
    axes(svg, x, y, W, H, m, ageTicks(R.map((d) => d.age), W));
    d3.stack().keys(LIST.map((e) => e.k)).value((d, k) => Math.max(0, d[k]))(R).forEach((layer, i) => {
      const e = LIST[i];
      svg.append('g').selectAll('rect').data(layer).join('rect').attr('x', (d) => x(d.data.age)).attr('width', x.bandwidth())
        .attr('y', (d) => y(d[1])).attr('height', (d) => Math.max(0, y(d[0]) - y(d[1]))).style('fill', C(e.c)).style('opacity', e.o);
    });
    const cx = (d) => x(d.age) + x.bandwidth() / 2;
    svg.append('g').selectAll('circle').data(R.filter((d) => d.event)).join('circle').attr('cx', cx).attr('cy', m.t - 6).attr('r', 3.5).style('fill', 'var(--cds-chart-axis)');
    const tip = tipBox(el);
    svg.append('g').selectAll('rect').data(R).join('rect').attr('x', (d) => x(d.age)).attr('width', x.step()).attr('y', 0).attr('height', H - m.b).style('fill', 'transparent')
      .on('mousemove', (ev, d) => showTip(el, tip, cx(d),
        [{text: `${who}${d.age}歳末（${d.year}年）・${modeOf() === 'nom' ? '名目' : '実質'} 合計 ${fmt(d.sum)}万円`}]
          .concat(LIST.map((e) => ({text: `${e.label} ${fmt(d[e.k])}万円`})))
          .concat(LIST === ALS ? [{text: `個別株の購入 ${fmt(d.st_buy)}万円・受け取った配当 ${fmt(d.st_div)}万円`, ev: true}] : [])
          .concat(LIST === AL || LIST === ALS ? [{text: `この年の収支 ${fmt(d.surplus)}万円・危険資産への積立 ${fmt(d.invest)}万円` + (d.gift_w > 0 ? `・子どもへの贈与 ${fmt(d.gift_w)}万円` : '') + (d.sell > 0 ? `・危険資産の売却 ${fmt(d.sell)}万円` : ''), ev: true}]
            : [{text: `この年の贈与 妻 ${fmt(d.gift_w)}万円・夫 ${fmt(d.gift_h)}万円`, ev: true}])
          .concat(d.event ? [{text: d.event, ev: true}] : [])))
      .on('mouseleave', () => { tip.hidden = true; });
  }
  // 下振れ時の正味の資産：安全資産＋危険資産×（1−下落率）
  const STRESS = [{d: 0, label: '通常（下落なし）', c: 0, da: null}, {d: 0.21, label: '関税ショック級（−21%）', c: 3, da: '6 3'}, {d: 0.34, label: 'コロナ級（−34%）', c: 1, da: '6 3'}, {d: 0.60, label: 'リーマン級（−60%）', c: 4, da: '6 3'}];
  function stressChart(el, rows, C, who){
    el.replaceChildren();
    const sfx = '_' + modeOf();
    const R = rows.map((d) => { const safe = num(d['safe' + sfx]) || 0, risky = (num(d['nisa' + sfx]) || 0) + (num(d['taxable' + sfx]) || 0);
      const o = {age: +d.age, year: d.year, safe, risky}; const eq = (num(d.eqs) ?? 100) / 100; o.eq = eq; STRESS.forEach((s, i) => { o['s' + i] = safe + risky * (1 - s.d * eq); }); return o; });
    const W = el.clientWidth || 600, H = 300, m = {t: 12, r: 12, b: 28, l: 64};
    const x = d3.scaleLinear().domain(d3.extent(R, (d) => d.age)).range([m.l + 18, W - m.r - 14]);
    const y = d3.scaleLinear().domain([0, d3.max(R, (d) => d.s0)]).nice().range([H - m.b, m.t]);
    const svg = svgOf(el, W, H, who + 'の下振れ時の正味の資産のグラフ');
    const lo = R[0].age, hi = R[R.length - 1].age;
    axes(svg, x, y, W, H, m, d3.range(Math.ceil(lo / 5) * 5, hi + 1, W < 760 ? 10 : 5));
    STRESS.forEach((s, i) => { const p = svg.append('path').datum(R).attr('fill', 'none').style('stroke', C(s.c)).attr('stroke-width', 2).attr('d', d3.line().x((d) => x(d.age)).y((d) => y(d['s' + i]))); if (s.da) p.attr('stroke-dasharray', s.da); });
    const tip = tipBox(el), guide = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('opacity', 0);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('mousemove', (ev) => { const a = Math.round(x.invert(d3.pointer(ev)[0])); const d = R.find((r) => r.age === a); if (!d) return;
        guide.attr('x1', x(a)).attr('x2', x(a)).style('opacity', 1);
        showTip(el, tip, x(a), [{text: `${who}${d.age}歳末（${d.year}年）・${modeOf() === 'nom' ? '名目' : '実質'}`}, {text: `安全資産 ${fmt(d.safe)}万円・危険資産 ${fmt(d.risky)}万円`, ev: true}]
          .concat(STRESS.map((s, i) => ({text: `${s.label} ${fmt(d['s' + i])}万円`})))); })
      .on('mouseleave', () => { tip.hidden = true; guide.style('opacity', 0); });
  }
  // 家族4人の資産（妻の年齢で5年おき）。妻・夫は資産合計、子どもはこどもNISA→成人のNISAの評価額
  const FAM = [{k: 'w', label: '妻', c: 2}, {k: 'h', label: '夫', c: 3}, {k: 'son', label: '長男', c: 4}, {k: 'dau', label: '長女', c: 5}];
  function familyChart(el, wRows, hRows, C){
    el.replaceChildren();
    const sfx = '_' + modeOf(), hBy = {};
    hRows.forEach((d) => { hBy[+d.age - 1] = d; });
    const R = wRows.filter((d) => +d.age % 5 === 0 && +d.age >= 30).map((d) => {
      const a = +d.age, h = hBy[a];
      const o = {age: a, year: d.year, w: num(d['total' + sfx]), h: h ? num(h['total' + sfx]) : null,
        son: ['son_p', 'son_g', 'son_xp', 'son_xg'].reduce((s, k) => s + (num(d[k + sfx]) || 0), 0), dau: ['dau_p', 'dau_g', 'dau_xp', 'dau_xg'].reduce((s, k) => s + (num(d[k + sfx]) || 0), 0)};
      o.parents = (o.w || 0) + (o.h || 0); o.kids = o.son + o.dau; o.all = o.parents + o.kids; o.kshare = o.all > 0 ? o.kids / o.all : 0;
      return o; });
    const W = el.clientWidth || 600, H = 360, m = {t: 26, r: 12, b: 28, l: 64};
    const x0 = d3.scaleBand().domain(R.map((d) => d.age)).range([m.l + 6, W - m.r]).paddingInner(0.22).paddingOuter(0.05);
    const x1 = d3.scaleBand().domain(FAM.map((f) => f.k)).range([0, x0.bandwidth()]).padding(0.06);
    const vals = R.flatMap((d) => FAM.map((f) => d[f.k] || 0));
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(vals)), d3.max(vals) || 1]).nice().range([H - m.b, m.t]);
    const svg = svgOf(el, W, H, '家族4人の資産を妻の年齢5年おきに並べた棒グラフ');
    axes(svg, x0, y, W, H, m, R.map((d) => d.age).filter((a) => W >= 600 || a % 10 === 0));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
    const g = svg.append('g').selectAll('g').data(R).join('g').attr('transform', (d) => `translate(${x0(d.age)},0)`);
    g.selectAll('rect').data((d) => FAM.filter((f) => d[f.k] !== null).map((f) => ({f, v: d[f.k]}))).join('rect')
      .attr('x', (e) => x1(e.f.k)).attr('width', x1.bandwidth()).attr('y', (e) => y(Math.max(0, e.v))).attr('height', (e) => Math.abs(y(e.v) - y(0)))
      .style('fill', (e) => C(e.f.c)).attr('rx', 1);
    // 子ども2人の割合（家族の資産合計に占める割合）
    svg.append('g').selectAll('text').data(R).join('text').attr('x', (d) => x0(d.age) + x0.bandwidth() / 2).attr('y', m.t - 10).attr('text-anchor', 'middle')
      .text((d) => (W < 600 && d.age % 10 !== 0) ? '' : Math.round(d.kshare * 100) + '%');
    const tip = tipBox(el);
    svg.append('g').selectAll('rect').data(R).join('rect').attr('x', (d) => x0(d.age) - x0.step() * x0.paddingInner() / 2).attr('width', x0.step()).attr('y', 0).attr('height', H - m.b).style('fill', 'transparent')
      .on('mousemove', (ev, d) => showTip(el, tip, x0(d.age) + x0.bandwidth() / 2, [{text: `妻${d.age}歳・夫${d.age + 1}歳・長男${d.age - 29}歳・長女${d.age - 32}歳（${d.year}年末）・${modeOf() === 'nom' ? '名目' : '実質'}`}]
        .concat(FAM.map((f) => ({text: `${f.label} ${d[f.k] === null ? '—（100歳で計算終了）' : fmt(d[f.k]) + '万円'}`})))
        .concat([{text: `家族の合計 ${fmt(d.all)}万円（親 ${fmt(d.parents)}・子ども ${fmt(d.kids)}）・子どもの割合 ${Math.round(d.kshare * 100)}%`, ev: true}])))
      .on('mouseleave', () => { tip.hidden = true; });
  }
  // 資産配分の再計算（alloc.py と同じ計算をページ上で行う）。条件を変えると「こどもNISAあり」タブのグラフが変わる
  const TAXR = 0.20315;
  // J.P.モルガン2027年LTCMA（円ベース）による期待リターン：正味＝算術−σ²/2−信託報酬。採用案の5.9%を基準に差を足し引きする
  function jpmNet(w, fee = SP.jpm.fee){
    const J = SP.jpm, ks = Object.keys(w).filter((k) => w[k] > 0), tot = ks.reduce((s, k) => s + w[k], 0) || 1;
    let a = 0, v = 0, f = 0;
    ks.forEach((i) => { a += w[i] / tot * J.a[i].arith; f += w[i] / tot * fee[i]; ks.forEach((j) => { v += (w[i] / tot) * (w[j] / tot) * J.a[i].vol * J.a[j].vol * (i === j ? 1 : (J.corr[i + '|' + j] ?? J.corr[j + '|' + i])); }); });
    return {arith: a, sd: Math.sqrt(v), geo: a - v / 200, fee: f, net: a - v / 200 - f};
  }
  const jpmAnch = (w) => SP.jpm.comp + jpmNet(w).net - jpmNet(SP.jpm.adopt).net;
  function kidsRateA(){ return jpmAnch({world: (PFSET.acwi || 0) / 100, japan: (PFSET.topix || 0) / 100, em: (PFSET.em || 0) / 100}) / 100; }
  // 贈与税（累進）：v＝1人が1年に受け取った額、ded＝基礎控除、br＝[[基礎控除後の上限, 税率], ...]（最後の上限は null）
  function progTax(v, ded, br){
    const t = Math.max(0, v - ded); let tax = 0, lo = 0;
    for (const [u, rt] of br) { const hi = u === null ? t : Math.min(t, u); if (hi > lo) tax += (hi - lo) * rt; if (u === null || t <= u) break; lo = u; }
    return tax;
  }
  function simulate(base, SP, person, mo, kidStart, kidsOn = true, rr = SP.risky_rate, wifeTo = SP.to_age, ownTo = 999, am = SP.kids.after_mode, cm = 0, stk = null, gx = null, rk = rr, gl = null){
    const H = person === 'h', K = SP.kids;
    let sp = H ? SP.h_start : SP.w_start, si = 0, nv = 0, nb = 0, tv = 0, tb = 0;
    const kv = [0, 0], kb = [0, 0], xv = [0, 0], xb = [0, 0], out = [];
    let sv = 0, sb = 0, divCum = 0;  // 個別株（stk={div, g} のとき）：成長投資枠で買い、配当は非課税で現金に入る  // x＝子どもの課税口座（非課税枠の贈与）
    base.forEach((r) => {
      const a = +r.wife_age, f = +r.defl, share = +r.share, surplus = H ? +r.h_surplus : +r.w_surplus, pa = H ? a + 1 : a;
      if (a > wifeTo || pa > ownTo) return;
      let plan = (pa < SP.switch_age ? SP.monthly_before : SP.monthly_after) * 12;
      if (H && pa > SP.h_retire_age) plan = 0;
      if (!H && pa > SP.w_retire_age) plan = 0;
      if (mo && mo.from <= pa && pa <= mo.to) plan = mo.m * 12;
      const safe = sp + si;
      let gift = 0, gtax = 0; const rec = [0, 0];
      if (kidsOn) K.birth_ages.forEach((b, i) => {
        const ca = a - b; let g = 0;
        if (kidStart <= ca && ca <= K.max_child_age && kb[i] < K.cap - 1e-9) g = Math.min(K.annual, K.cap - kb[i]);
        else if (ca >= K.adult_from && kb[i] < K.total_cap - 1e-9) g = Math.min(K.adult_annual, K.total_cap - kb[i]);
        if (g > 0) { kv[i] += g; kb[i] += g; gift += g; rec[i] += g; gtax += Math.max(0, g - K.gift_free) * K.gift_tax_rate; }
        // NISAへの贈与がない年に、非課税枠（年110万円）を課税口座へ贈与
        let x = 0;
        if (g <= 0 && ca >= Math.max(kidStart, 0)) { const full = kb[i] >= K.total_cap - 1e-9; if ((am >= 1 && full) || (am >= 2 && ca < K.adult_from)) x = K.after_annual; }
        if (x > 0) { xv[i] += x; xb[i] += x; gift += x; rec[i] += x; gtax += Math.max(0, x - K.gift_free) * K.gift_tax_rate; }
      });
      if (kidsOn && gx) {
        // 贈与の増額：gx.from歳から妻の贈与額をgx.amtに（夫は手取り比率で同じ比率に）。上乗せ分は子ども2人に均等に課税口座へ
        const born = K.birth_ages.map((b, i) => (a - b >= 0 ? i : -1)).filter((i) => i >= 0);
        if (a >= gx.from && born.length && gx.amt > gift * share + 1e-9) {
          const extra = gx.amt / share - gift;
          born.forEach((i) => { const e = extra / born.length; xv[i] += e; xb[i] += e; rec[i] += e; });
          gift += extra;
        }
        // 贈与税は表（基礎控除と累進税率）で子ども1人ごとに計算
        gtax = rec.reduce((s, v) => s + progTax(v, gx.ded, gx.br), 0);
      }
      const giftMine = (gift + gtax) * (H ? 1 - share : share);
      const cash = safe + surplus - giftMine;
      const inv = Math.min(plan, Math.max(0, cash));
      const stPlan = (stk && pa <= SP.stock.to_age && plan >= SP.stock.min_monthly * 12) ? SP.stock.monthly * 12 : 0;
      let ns = cash - inv, sell = 0;
      if (ns < 0) {
        let need = -ns;
        if (tv > 0 && need > 0) { const gr = Math.max((tv - tb) / tv, 0); const gross = Math.min(tv, need / (1 - TAXR * gr)); const tax = gross * gr * TAXR; tb -= tb * gross / tv; tv -= gross; need -= gross - tax; sell += gross; }
        if (nv > 0 && need > 0) { const gross = Math.min(nv, need); nb -= nb * gross / nv; nv -= gross; need -= gross; sell += gross; }
        if (sv > 0 && need > 1e-9) { const gross = Math.min(sv, need); sb -= sb * gross / sv; sv -= gross; need -= gross; sell += gross; }  // 個別株は最後に売る
        ns = need > 1e-9 ? -need : 0;
      }
      if (safe > 0 && ns < safe) { const k = Math.max(ns, 0) / safe; sp *= k; si *= k; }
      else if (ns > safe) sp += ns - safe;
      if (ns <= 0) { sp = Math.min(ns, 0); si = 0; }
      const room0 = Math.max(0, Math.min(360, 1800 - nb - sb)), sb0 = Math.min(stPlan, inv), sbuy = sb0 <= room0 + 1e-9 ? sb0 : 0;  // NISA枠が足りない年は個別株を買わない
      sv += sbuy; sb += sbuy;
      const room = room0 - sbuy, invN = Math.min(inv - sbuy, room), invT = inv - sbuy - invN;
      nv += invN; nb += invN; tv += invT; tb += invT;
      let invAll = inv;
      // 定年前後からの現金ルール：現金を本人の生活費のcmか月分に保つ（超えた分は投資、足りない分は危険資産を売る）
      if (cm && pa >= SP.cash_from) {
        const target = (H ? +r.h_cost : +r.w_cost) * cm / 12, cur = sp + si;
        if (cur > target + 1e-9) {
          const ex = cur - target, k = cur > 0 ? target / cur : 0; sp *= k; si *= k;
          const room2 = Math.max(0, Math.min(360 - invN - sbuy, 1800 - nb - sb)), en = Math.min(ex, room2), et = ex - en;
          nv += en; nb += en; tv += et; tb += et; invAll += ex;
        } else if (cur < target - 1e-9 && tv + nv + sv > 0) {
          let need = target - cur, got = 0;
          if (tv > 0) { const gr = Math.max((tv - tb) / tv, 0); const gross = Math.min(tv, need / (1 - TAXR * gr)); const tax = gross * gr * TAXR; tb -= tb * gross / tv; tv -= gross; need -= gross - tax; got += gross - tax; sell += gross; }
          if (nv > 0 && need > 1e-9) { const gross = Math.min(nv, need); nb -= nb * gross / nv; nv -= gross; need -= gross; got += gross; sell += gross; }
          if (sv > 0 && need > 1e-9) { const gross = Math.min(sv, need); sb -= sb * gross / sv; sv -= gross; need -= gross; got += gross; sell += gross; }
          if (cur <= 0) { sp = cur + got; si = 0; } else sp += got;
        }
      }
      if (sp + si > 0) si += (sp + si) * SP.safe_rate * (1 - TAXR);
      // 親の危険資産：gl={from, span, dr, eq0, eq1} なら、from歳からspan年かけて期待リターンをdr下げ、株式比率をeq0→eq1に
      const tg = gl ? Math.min(1, Math.max(0, (pa - gl.from) / gl.span)) : 0, rrT = rr - (gl ? gl.dr * tg : 0), eqs = gl ? gl.eq0 + (gl.eq1 - gl.eq0) * tg : 100;
      nv *= 1 + rrT; tv *= 1 + rrT; kv[0] *= 1 + rk; kv[1] *= 1 + rk; xv[0] *= 1 + rk; xv[1] *= 1 + rk;  // 子どもの口座は rk
      const div = stk ? sv * stk.div : 0; divCum += div;
      if (stk) sv *= 1 + stk.g;
      if (div) { if (sp < 0) sp += div; else si += div; }
      const o = {age: pa, wife_age: a, year: r.year, event: r.event, defl: f, surplus, invest: invAll, sell, safe_p: sp, safe_i: si, nisa_p: nb, nisa_g: nv - nb, tax_p: tb, tax_g: tv - tb,
        gift_tax: gtax, eqs, total: sp + si + nv + tv + sv, st_p: sb, st_g: sv - sb, st: sv, st_buy: sbuy, st_div: div, st_div_cum: divCum, gift, gift_w: giftMine, gift_h: gift + gtax - giftMine, son_p: kb[0], son_g: kv[0] - kb[0], dau_p: kb[1], dau_g: kv[1] - kb[1], son_xp: xb[0], son_xg: xv[0] - xb[0], dau_xp: xb[1], dau_xg: xv[1] - xb[1]};
      o.safe = o.safe_p + o.safe_i; o.nisa = o.nisa_p + o.nisa_g; o.taxable = o.tax_p + o.tax_g; o.kids = o.son_p + o.son_g + o.dau_p + o.dau_g + o.son_xp + o.son_xg + o.dau_xp + o.dau_xg;
      out.push(o);
    });
    return out;
  }
  const SIMKEYS = ['surplus', 'invest', 'sell', 'safe_p', 'safe_i', 'nisa_p', 'nisa_g', 'tax_p', 'tax_g', 'total', 'safe', 'nisa', 'taxable', 'gift', 'gift_tax', 'gift_w', 'gift_h', 'son_p', 'son_g', 'dau_p', 'dau_g', 'son_xp', 'son_xg', 'dau_xp', 'dau_xg', 'kids', 'st_p', 'st_g', 'st', 'st_buy', 'st_div', 'st_div_cum', 'total_nokids', 'diff'];
  // CSV と同じ形（age は文字列、金額は _real / _nom）に直す。baseRows は「こどもNISAなし」の同じ人のデータ（差の計算用）
  function toRows(sim, baseRows){
    const byAge = {}; (baseRows || []).forEach((d) => { byAge[d.age] = d; });
    return sim.map((o) => {
      const b = byAge[String(o.age)]; o.total_nokids = b ? +b.total_nom : o.total; o.diff = o.total - o.total_nokids;
      const r = {age: String(o.age), year: String(o.year), event: o.event, eqs: String(Math.round(o.eqs * 10) / 10), risky_pct: o.total > 0 ? String(Math.round(100 * (o.nisa + o.taxable + o.st) / o.total)) : ''};
      SIMKEYS.forEach((k) => { r[k + '_real'] = String(Math.round(o[k] / o.defl)); r[k + '_nom'] = String(Math.round(o[k])); });
      return r;
    });
  }
  // ページ上の条件（初期値は試算どおり＝変更なし）。m が 5 のときは積立額を変えない
  const SIMDEF = {w: {from: SP.kd.w[0], to: SP.kd.w[1], m: SP.kd.w[2]}, h: {from: SP.kd.h[0], to: SP.kd.h[1], m: SP.kd.h[2]}, ks: SP.kd.start, r: SP.risky_rate, ga: SP.kids.after_mode, cm: SP.cash_months, sd: SP.stock.div, sg: SP.stock.g, gf: SP.gx.from, gm: SP.gx.amt, kp: SP.kp.default === 'A' ? 1 : 2, gs: SP.glide.from, ge: SP.glide.eq1};
  const GTAXDEF = {ded: SP.gx.ded, br: SP.gx.br.map((x) => x.slice())};
  let GTAX = {ded: GTAXDEF.ded, br: GTAXDEF.br.map((x) => x.slice())};
  let SIMSET = JSON.parse(JSON.stringify(SIMDEF)), SIMCACHE = null;
  function simGet(get){
    return (id) => {
      if (!['alloc', 'alloc_h', 'alloc_kids', 'alloc_kids_h', 'alloc_st', 'alloc_st_h', 'alloc_gx', 'alloc_gx_h'].includes(id)) return get(id);
      const b = get('alloc_base');
      if (b.status !== 'ok') return get(id);
      if (!SIMCACHE) {
        const mo = (p) => { const s = SIMSET[p]; return s.m === 5 ? null : {from: Math.min(s.from, s.to), to: Math.max(s.from, s.to), m: s.m}; };
        const r = SIMSET.r, T = SP.kids_to_age;
        // 子どもの口座の期待リターン：A＝危険資産ポートフォリオタブの子どもの配分（J.P.モルガンの前提・採用案5.9%基準）、B＝親と同じ
        const rk = SIMSET.kp === 1 ? kidsRateA() : r;
        // 退職前後のリスク低減（採用案の方針）：gs歳から15年かけて株式比率を88%→ge%に
        const gl = {from: SIMSET.gs, span: SP.glide.span, eq0: SP.glide.eq0, eq1: SIMSET.ge === 88 ? SP.glide.eq0 : SIMSET.ge, dr: SP.glide.ends[String(SIMSET.ge)] || 0};
        const S = (p, m_, ks, kOn, wT, oT, am, cm, stk, gx) => simulate(b.data, SP, p, m_, ks, kOn, r, wT, oT, am, cm, stk, gx, rk, gl);
        // 「資産配分」タブは妻65歳末まで、「こどもNISAあり」タブ以降は妻・夫とも本人100歳末まで
        const w0 = toRows(S('w', null, 0, false, SP.to_age, 999, SP.kids.after_mode, 0, null, null)), h0 = toRows(S('h', null, 0, false, SP.to_age, 999, SP.kids.after_mode, 0, null, null));
        const w0L = toRows(S('w', null, 0, false, T, T, 0, SIMSET.cm, null, null)), h0L = toRows(S('h', null, 0, false, T, T, 0, SIMSET.cm, null, null));
        const wk = toRows(S('w', mo('w'), SIMSET.ks, true, T, T, SIMSET.ga, SIMSET.cm, null, null), w0L), hk = toRows(S('h', mo('h'), SIMSET.ks, true, T, T, SIMSET.ga, SIMSET.cm, null, null), h0L);
        // 「個別株あり」タブ：「こどもNISAあり」と同じ条件に個別株を加え、差は「こどもNISAあり」との比較
        const stk = {div: SIMSET.sd, g: SIMSET.sg};
        SIMCACHE = {alloc: w0, alloc_h: h0, alloc_kids: wk, alloc_kids_h: hk,
          alloc_st: toRows(S('w', mo('w'), SIMSET.ks, true, T, T, SIMSET.ga, SIMSET.cm, stk, null), wk), alloc_st_h: toRows(S('h', mo('h'), SIMSET.ks, true, T, T, SIMSET.ga, SIMSET.cm, stk, null), hk)};
        // 「贈与を増やす」タブ：「個別株あり」と同じ条件に贈与の増額と贈与税の表を加え、差は「個別株あり」との比較
        const gx = {from: SIMSET.gf, amt: SIMSET.gm, ded: GTAX.ded, br: GTAX.br};
        SIMCACHE.alloc_gx = toRows(S('w', mo('w'), SIMSET.ks, true, T, T, SIMSET.ga, SIMSET.cm, stk, gx), SIMCACHE.alloc_st);
        SIMCACHE.alloc_gx_h = toRows(S('h', mo('h'), SIMSET.ks, true, T, T, SIMSET.ga, SIMSET.cm, stk, gx), SIMCACHE.alloc_st_h);
      }
      return {status: 'ok', data: SIMCACHE[id]};
    };
  }
  function setupSim(redraw){
    const sync = () => document.querySelectorAll('[data-sim]').forEach((el) => { const [p, k] = el.getAttribute('data-sim').split('.'); el.value = String(k ? SIMSET[p][k] : SIMSET[p]); });
    document.querySelectorAll('[data-sim]').forEach((el) => el.addEventListener('change', () => {
      const [p, k] = el.getAttribute('data-sim').split('.'); if (k) SIMSET[p][k] = +el.value; else SIMSET[p] = +el.value;
      SIMCACHE = null; redraw();
    }));
    document.querySelectorAll('[data-simreset]').forEach((b) => b.addEventListener('click', () => { SIMSET = JSON.parse(JSON.stringify(SIMDEF)); SIMCACHE = null; sync(); redraw(); }));
    sync();
  }
  // 危険資産ポートフォリオ：親（採用案・比率は固定）と子ども（比率を入力）。期待リターンはJ.P.モルガン2027年LTCMA（円ベース）
  const PFKEYS = [{k: 'acwi', c: 0}, {k: 'topix', c: 1}, {k: 'em', c: 2}];
  const PFDEF = {acwi: 40, topix: 40, em: 20};
  let PFSET = Object.assign({}, PFDEF);
  const pct = (v, d = 2) => (v === null || v === undefined || v === '' || isNaN(v)) ? '—' : (+v).toFixed(d) + '%';
  const numOr = (v, f) => (v === null || v === undefined || v === '' || isNaN(+v)) ? '—' : f(+v);
  function pfCalc(get, set){
    const f = get('funds'), j = get('jpm'); if (f.status !== 'ok' || j.status !== 'ok') return null;
    const J = {}; j.data.forEach((d) => { J[d.asset] = d; });
    const keys = set === 'parent' ? f.data.filter((d) => d.set === 'parent').map((d, i) => ({k: d.key, c: i})) : PFKEYS;
    const rows = keys.map((p) => { const d = f.data.find((r) => r.set === set && r.key === p.k); if (!d) return null;
      const w = (set === 'parent' ? +d.weight : (+PFSET[p.k] || 0)) / 100, jj = J[d.asset];
      return {key: p.k, c: p.c, d, w, asset: d.asset, arith: +jj.arith, vol: +jj.vol, fee: +d.fee}; }).filter(Boolean);
    const sum = Math.round(rows.reduce((s, r) => s + r.w, 0) * 10000) / 100;
    const w = {}, fee = {}; rows.forEach((r) => { w[r.asset] = (w[r.asset] || 0) + r.w; fee[r.asset] = r.fee; });
    const n = jpmNet(w, Object.assign({}, SP.jpm.fee, fee)), comp = SP.jpm.comp + n.net - jpmNet(SP.jpm.adopt).net;
    return {rows, sum, tot: {arith: n.arith, sd: n.sd, fee: n.fee, comp, compReal: comp - 2}};
  }
  function pfPie(el, get, C){
    el.replaceChildren(); const r = pfCalc(get, 'all'); if (!r) return notReady(el, get('funds'));
    const W = Math.min(el.clientWidth || 300, 320), H = W, R = W / 2 - 8;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', '子どもの危険資産ポートフォリオの配分の円グラフ');
    const g = svg.append('g').attr('transform', `translate(${W / 2},${H / 2})`);
    const data = r.rows.filter((x) => x.w > 0);
    const arcs = d3.pie().sort(null).value((x) => x.w)(data), arc = d3.arc().innerRadius(R * 0.55).outerRadius(R), lab = d3.arc().innerRadius(R * 0.78).outerRadius(R * 0.78);
    g.selectAll('path').data(arcs).join('path').attr('d', arc).style('fill', (a) => C(a.data.c)).style('stroke', 'var(--color-bg, #fff)').style('stroke-width', 2);
    g.selectAll('text.v').data(arcs).join('text').attr('class', 'v').attr('transform', (a) => `translate(${lab.centroid(a)})`).attr('text-anchor', 'middle').attr('dy', '0.35em')
      .style('fill', '#fff').style('font-weight', 600).text((a) => Math.round(a.data.w * 100 / (r.sum / 100)) + '%');
    g.append('text').attr('text-anchor', 'middle').attr('dy', '-0.2em').style('font-size', '12px').text('複利の目安（名目）');
    g.append('text').attr('text-anchor', 'middle').attr('dy', '1.2em').style('font-size', '20px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(pct(r.tot.comp));
  }
  function pfTable(el, get, set){
    el.replaceChildren(); const r = pfCalc(get, set); if (!r) return;
    const cols = ['資産（連動指数）', 'ファンド', '比率', '期待リターン（算術・名目）', '年率ボラティリティ', '信託報酬（税込）', 'Lipper経費率', '1年騰落率', '純資産（億円）', '資金流出入3か月（億円）', 'Lipperスコア', '買える証券会社'];
    const th = el.createTHead().insertRow(); cols.forEach((t, i) => { const h = document.createElement('th'); h.textContent = t; if (i >= 2 && i <= 9) h.className = 'n'; th.appendChild(h); });
    const tb = el.createTBody();
    r.rows.forEach((x) => { const tr = tb.insertRow(); tr.setAttribute('data-source', 'funds'); tr.setAttribute('data-where', `set=${set}&key=${x.key}`);
      const cells = [`${x.d.asset_label}（${x.d.index}）`, x.d.fund, (Math.round(x.w * 10000) / 100) + '%', pct(x.arith), pct(x.vol), pct(x.fee, 4).replace(/0+%$/, '%'), pct(x.d.lipper_ter, 3), pct(x.d.ret1y, 1), numOr(x.d.aum_oku, fmt), numOr(x.d.flow_oku, fmt), x.d.scores || '—', x.d.brokers];
      cells.forEach((v, i) => { const td = tr.insertCell(); td.textContent = v; if (i >= 2 && i <= 9) td.className = 'n'; if (i === 1) td.className = 'wrap'; }); });
    const tr = tb.insertRow(); tr.className = 'lp-total';
    ['ポートフォリオ', '加重平均（標準偏差は相関を考慮）', r.sum + '%', pct(r.tot.arith), pct(r.tot.sd), pct(r.tot.fee, 3), '', '', '', '', '', ''].forEach((v, i) => { const td = tr.insertCell(); td.textContent = v; if (i >= 2 && i <= 9) td.className = 'n'; if (i === 1) td.className = 'wrap'; });
  }
  function pfValue(el, get){
    const r = pfCalc(get, el.getAttribute('data-set') || 'all'); if (!r) return notReady(el, get('funds'));
    const m = el.getAttribute('data-metric');
    if (m === 'sum') { el.textContent = r.sum === 100 ? '' : `比率の合計が${r.sum}%です。合計100%になるように入力してください（現在は比率で按分して計算しています）。`; return; }
    el.textContent = pct(r.tot[m], m === 'fee' ? 3 : 2);
  }
  function pfCompare(el, get){
    el.replaceChildren(); const a = pfCalc(get, 'all'), b = pfCalc(get, 'rakuten'); if (!a || !b) return;
    const th = el.createTHead().insertRow(); ['組み合わせ', '加重平均の信託報酬', '複利の目安（名目）', '同（実質）', 'すべての口座で買える組み合わせとの差'].forEach((t, i) => { const h = document.createElement('th'); h.textContent = t; if (i) h.className = 'n'; th.appendChild(h); });
    const tb = el.createTBody();
    [['どこでも買える（eMAXIS Slimでそろえる）', a], ['楽天証券で開いた場合（楽天・プラス・オールカントリー＋eMAXIS Slim）', b]].forEach(([n, r], i) => { const tr = tb.insertRow();
      [n, pct(r.tot.fee, 4), pct(r.tot.comp, 3), pct(r.tot.compReal, 3), i ? (r.tot.comp - a.tot.comp >= 0 ? '+' : '') + (r.tot.comp - a.tot.comp).toFixed(4) + '%（年）' : '基準'].forEach((v, j) => { const td = tr.insertCell(); td.textContent = v; if (j) td.className = 'n'; if (!j) td.className = 'wrap'; }); });
  }
  function setupPf(redraw){
    const sync = () => document.querySelectorAll('[data-pf]').forEach((el) => { el.value = String(PFSET[el.getAttribute('data-pf')]); });
    // 子どもの配分を変えると、子どもの口座の期待リターン（ページ上部で「4:4:2」を選んでいるとき）も変わる
    document.querySelectorAll('[data-pf]').forEach((el) => el.addEventListener('input', () => { const k = el.getAttribute('data-pf'); PFSET[k] = Math.max(0, Math.min(100, +el.value || 0)); SIMCACHE = null; redraw(); }));
    document.querySelectorAll('[data-pfreset]').forEach((b) => b.addEventListener('click', () => { PFSET = Object.assign({}, PFDEF); SIMCACHE = null; sync(); redraw(); }));
    sync();
  }
  let PFGET = null;
  // 贈与税の表の入力：data-gtx="ded"（基礎控除）、"a{i}"（1人あたり年間の贈与額の上限）、"r{i}"（税率%）
  function setupGx(redraw){
    const sync = () => document.querySelectorAll('[data-gtx]').forEach((el) => { const k = el.getAttribute('data-gtx');
      if (k === 'ded') el.value = String(GTAX.ded); else { const i = +k.slice(1), row = GTAX.br[i]; el.value = k[0] === 'a' ? (row[0] === null ? '' : String(GTAX.ded + row[0])) : String(Math.round(row[1] * 1000) / 10); } });
    document.querySelectorAll('[data-gtx]').forEach((el) => el.addEventListener('change', () => {
      const k = el.getAttribute('data-gtx'), v = Math.max(0, +el.value || 0);
      if (k === 'ded') { const old = GTAX.ded; GTAX.ded = v; GTAX.br.forEach((row) => { if (row[0] !== null) row[0] = Math.max(0, row[0] + old - v); }); }
      else { const i = +k.slice(1); if (k[0] === 'a') GTAX.br[i][0] = Math.max(0, v - GTAX.ded); else GTAX.br[i][1] = v / 100; }
      SIMCACHE = null; sync(); redraw(); }));
    document.querySelectorAll('[data-gxreset]').forEach((b) => b.addEventListener('click', () => { GTAX = {ded: GTAXDEF.ded, br: GTAXDEF.br.map((x) => x.slice())}; SIMCACHE = null; sync(); redraw(); }));
    sync();
  }
  // 表：cols=[ [列名, 見出し, 種類] ] 種類 'm'=実質/名目で切り替わる数値, 'n'=数値, 'w'=折り返す文字, ''=文字
  function table(el, rows, cols){
    el.replaceChildren();
    const sfx = '_' + modeOf();
    const thead = el.createTHead().insertRow();
    cols.forEach(([k, label, t]) => { const th = document.createElement('th'); th.textContent = label; th.setAttribute('data-field', t === 'm' ? k + sfx : k); if (t === 'm' || t === 'n') th.className = 'n'; thead.appendChild(th); });
    const tb = el.createTBody();
    rows.forEach((d) => { const tr = tb.insertRow(); cols.forEach(([k, , t]) => { const td = tr.insertCell(); const v = t === 'm' ? d[k + sfx] : d[k];
      if (t === 'm' || t === 'n') { td.className = 'n'; td.textContent = (v === null || v === undefined || v === '') ? '' : fmt(+v); if (+v < 0) td.classList.add('lp-neg'); }
      else { td.textContent = v ?? ''; if (t === 'w') td.className = 'wrap'; } }); });
  }
  // 夫婦合計の個別株（棒）と、個別株なしとの差（線）。横軸は妻の年齢
  function stPairs(w, h){ const hb = {}; h.forEach((d) => { hb[+d.age - 1] = d; }); return w.map((d) => ({d, h: hb[+d.age]})); }
  function stChart(el, wRows, hRows, C){
    el.replaceChildren();
    const sfx = '_' + modeOf(), v = (r, k) => r ? (num(r[k + sfx]) || 0) : 0;
    const R = stPairs(wRows, hRows).filter((p) => p.h).map(({d, h}) => ({age: +d.age, year: d.year, st: v(d, 'st') + v(h, 'st'), diff: v(d, 'diff') + v(h, 'diff'), div: v(d, 'st_div_cum') + v(h, 'st_div_cum'), buy: v(d, 'st_buy') + v(h, 'st_buy')}));
    const W = el.clientWidth || 600, H = 320, m = {t: 14, r: 12, b: 28, l: 64};
    const x = d3.scaleBand().domain(R.map((d) => d.age)).range([m.l + 16, W - m.r]).padding(0.15);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(R, (d) => d.diff)), Math.max(1, d3.max(R, (d) => Math.max(d.st, d.diff)))]).nice().range([H - m.b, m.t]);
    const svg = svgOf(el, W, H, '夫婦の個別株の評価額と、個別株なしとの資産の差のグラフ');
    axes(svg, x, y, W, H, m, ageTicks(R.map((d) => d.age), W));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
    svg.append('g').selectAll('rect').data(R).join('rect').attr('x', (d) => x(d.age)).attr('width', x.bandwidth()).attr('y', (d) => y(Math.max(0, d.st))).attr('height', (d) => Math.abs(y(d.st) - y(0))).style('fill', C(2)).style('opacity', 0.85);
    const cx = (d) => x(d.age) + x.bandwidth() / 2;
    svg.append('path').datum(R).attr('fill', 'none').style('stroke', C(4)).attr('stroke-width', 2).attr('d', d3.line().x(cx).y((d) => y(d.diff)));
    const tip = tipBox(el);
    svg.append('g').selectAll('rect').data(R).join('rect').attr('x', (d) => x(d.age)).attr('width', x.step()).attr('y', 0).attr('height', H - m.b).style('fill', 'transparent')
      .on('mousemove', (ev, d) => showTip(el, tip, cx(d), [{text: `妻${d.age}歳・夫${d.age + 1}歳（${d.year}年末）・${modeOf() === 'nom' ? '名目' : '実質'}`}, {text: `個別株の評価額（夫婦） ${fmt(d.st)}万円`}, {text: `この年の購入 ${fmt(d.buy)}万円・配当の累計 ${fmt(d.div)}万円`}, {text: `個別株なしとの資産の差（夫婦） ${fmt(d.diff)}万円`, ev: true}]))
      .on('mouseleave', () => { tip.hidden = true; });
  }
  // 「贈与を増やす」タブの集計：妻90歳までの贈与・贈与税の累計と、妻90歳時点の夫婦の資産に今の相続税率を当てた概算（実質）
  const INH = [[1000, 0.10, 0], [3000, 0.15, 50], [5000, 0.20, 200], [10000, 0.30, 700], [20000, 0.40, 1700], [30000, 0.45, 2700], [60000, 0.50, 4200], [Infinity, 0.55, 7200]];
  function inhTax(e, n = 2){ const s = Math.max(0, e - (3000 + 600 * n)) / n; const [, r, d] = INH.find(([lim]) => s <= lim); return n * (s * r - d); }
  function gxSum(w, h, age = 90){
    const rows = w.filter((d) => +d.age <= age), dw = w.find((d) => +d.age === age), dh = h.find((d) => +d.age === age + 1);
    const giftCum = d3.sum(rows, (d) => +d.gift_real), taxCum = d3.sum(rows, (d) => +d.gift_tax_real);
    const estate = (dw ? +dw.total_real : 0) + (dh ? +dh.total_real : 0), inh = inhTax(estate);
    return {giftCum, taxCum, estate, inh, both: taxCum + inh, kids: dw ? +dw.kids_real : 0};
  }
  const DRAWS = {
    modeword: (el) => { el.textContent = MODE_LABEL[modeOf()]; },
    hl: (el, get) => { const s = get('headline'); if (s.status !== 'ok') return notReady(el, s); el.replaceChildren();
      const m = modeOf(), metric = el.getAttribute('data-metric'); const r = s.data.find((d) => d.metric === metric && d.mode === m);
      const sp = document.createElement('span'); sp.setAttribute('data-source', 'headline'); sp.setAttribute('data-field', 'value'); sp.setAttribute('data-where', `metric=${metric}&mode=${m}`); sp.textContent = r ? fmt(+r.value) : '—'; el.appendChild(sp); },
    cf: (el, get, C) => { const s = get('annual'); if (s.status !== 'ok') return notReady(el, s);
      flowChart(el, s.data, {inc: 'income', cost: 'cost', parts: [{k: 'surplus', c: 'sign'}], label: '本人の年間収支のグラフ',
        tip: (d) => [`手取り収入 ${fmt(d.income)}万円`, `本人負担の支出 ${fmt(d.cost)}万円`, `収支 ${fmt(d.surplus)}万円`]}, C); },
    bal: (el, get, C) => { const s = get('annual'); if (s.status !== 'ok') return notReady(el, s); balChart(el, s.data, {id: 'bal', keys: ['bal_invest', 'bal_cash', 'need90', 'tgt2', 'tgt3'], label: '本人の保有額の推移のグラフ'}, C); },
    hhcf: (el, get, C) => { const s = get('household'); if (s.status !== 'ok') return notReady(el, s);
      flowChart(el, s.data, {inc: 'hh_income', cost: 'hh_cost', parts: [{k: 'w_surplus', c: 2}, {k: 'h_surplus', c: 3}], extra: ['w_income', 'h_income', 'hh_surplus'], label: '世帯の年間収支のグラフ',
        tip: (d) => [`世帯の手取り収入 ${fmt(d.hh_income)}万円（妻 ${fmt(d.w_income)}・夫 ${fmt(d.h_income)}）`, `世帯の支出 ${fmt(d.hh_cost)}万円`, `世帯の収支 ${fmt(d.hh_surplus)}万円（妻由来 ${fmt(d.w_surplus)}・夫由来 ${fmt(d.h_surplus)}）`]}, C); },
    hhbal: (el, get, C) => { const s = get('household'); if (s.status !== 'ok') return notReady(el, s); balChart(el, s.data, {id: 'hhbal', keys: ['hh_bal_invest', 'hh_bal_cash', 'hh_need90', 'hh_tgt2', 'hh_tgt3'], label: '世帯の保有額の推移のグラフ'}, C); },
    ex: (el, get, C) => { const s = get('expense'); if (s.status !== 'ok') return notReady(el, s); exChart(el, s.data, C); },
    thouse: (el, get) => { const s = get('houses'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['area', '地域', ''], ['position', '位置づけ', ''], ['price', '価格帯の例', ''], ['size', '間取り・広さ', ''], ['access', '都心へのアクセス', 'w'], ['source', '出典', '']]); },
    acard: (el, get) => { const src = el.getAttribute('data-source') || 'alloc', s = get(src); if (s.status !== 'ok') return notReady(el, s); el.replaceChildren();
      const age = el.getAttribute('data-age'), metric = el.getAttribute('data-metric'), r = s.data.find((d) => d.age === age);
      const sp = document.createElement('span'); sp.setAttribute('data-source', src); sp.setAttribute('data-where', `age=${age}`);
      if (!r) { sp.textContent = '—'; el.appendChild(sp); return; }
      const v = metric === 'risky_pct' ? +r.risky_pct : +r[metric + '_' + modeOf()];
      sp.setAttribute('data-field', metric === 'risky_pct' ? 'risky_pct' : metric + '_' + modeOf()); sp.textContent = fmt(v); el.appendChild(sp); },
    gxsum: (el, get) => { const ids = ['alloc_gx', 'alloc_gx_h', 'alloc_st', 'alloc_st_h'].map(get); const bad = ids.find((s) => s.status !== 'ok'); if (bad) return notReady(el, bad); el.replaceChildren();
      const g = gxSum(ids[0].data, ids[1].data), b = gxSum(ids[2].data, ids[3].data), k = el.getAttribute('data-metric');
      const v = k === 'bothdiff' ? g.both - b.both : k.startsWith('base_') ? b[k.slice(5)] : g[k];
      el.textContent = (k === 'bothdiff' && v > 0 ? '+' : '') + fmt(v); },
    gxeff: (el) => { const i = +el.getAttribute('data-i'), row = GTAX.br[i], prev = i ? GTAX.br[i - 1][0] : 0;
      if (row[0] === null) { el.textContent = `${fmt(GTAX.ded + prev)}万円超`; return; }
      const amt = GTAX.ded + row[0]; el.textContent = '最大' + (100 * progTax(amt, GTAX.ded, GTAX.br) / amt).toFixed(1) + '%'; },
    stchart: (el, get, C) => { const w = get('alloc_st'), h = get('alloc_st_h'); if (w.status !== 'ok' || h.status !== 'ok') return notReady(el, w.status !== 'ok' ? w : h); stChart(el, w.data, h.data, C); },
    stsum: (el, get) => { const w = get('alloc_st'), h = get('alloc_st_h'); if (w.status !== 'ok' || h.status !== 'ok') return notReady(el, w.status !== 'ok' ? w : h); el.replaceChildren();
      const sfx = '_' + modeOf(), a = el.getAttribute('data-age'), k = el.getAttribute('data-metric'), dw = w.data.find((d) => d.age === a), dh = h.data.find((d) => +d.age === +a + 1);
      el.textContent = dw ? fmt((num(dw[k + sfx]) || 0) + (dh ? num(dh[k + sfx]) || 0 : 0)) : '—'; },
    tst: (el, get) => { const s = get(el.getAttribute('data-source') || 'alloc_st'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['age', '年齢', ''], ['year', '年', ''], ['st_buy', '個別株の購入', 'm'], ['st_p', '個別株 元本', 'm'], ['st_g', '個別株 値上がり益', 'm'], ['st', '個別株 評価額', 'm'], ['st_div', '受け取った配当', 'm'], ['st_div_cum', '配当の累計', 'm'], ['nisa', 'NISA（投資信託）', 'm'], ['total', '資産合計', 'm'], ['diff', '個別株なしとの差', 'm'], ['event', 'イベント', 'w']]); },
    achart: (el, get, C) => { const s = get(el.getAttribute('data-source') || 'alloc'); if (s.status !== 'ok') return notReady(el, s); allocChart(el, s.data, C, el.getAttribute('data-list') === 'st' ? ALS : AL, (el.getAttribute('data-who') || '妻') + 'の資産の内訳のグラフ', el.getAttribute('data-who') || '妻'); },
    kchart: (el, get, C) => { const s = get(el.getAttribute('data-source') || 'alloc_kids'); if (s.status !== 'ok') return notReady(el, s); allocChart(el, s.data.filter((d) => +d.age >= 29), C, KD, '子どものこどもNISA資産の内訳のグラフ', '妻'); },
    talloc: (el, get) => { const s = get(el.getAttribute('data-source') || 'alloc'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['age', '年齢', ''], ['year', '年', ''], ['surplus', '収支', 'm'], ['invest', '危険資産への積立', 'm'], ['sell', '危険資産の売却', 'm'], ['safe_p', '①安全資産 元本', 'm'], ['safe_i', '④安全資産 利息', 'm'],
        ['nisa_p', '②NISA 元本', 'm'], ['nisa_g', '⑤NISA 運用益', 'm'], ['tax_p', '③課税口座 元本', 'm'], ['tax_g', '⑥課税口座 運用益', 'm'], ['total', '合計', 'm'], ['risky_pct', '危険資産の割合（%）', 'n'], ['gift_w', 'こどもNISA 妻の贈与', 'm'], ['gift_h', '同 夫の贈与', 'm'], ['kids', '子ども2人の資産', 'm'], ['diff', 'こどもNISAなしとの差', 'm'], ['event', 'イベント', 'w']]); },
    stress: (el, get, C) => { const s = get(el.getAttribute('data-source') || 'alloc'); if (s.status !== 'ok') return notReady(el, s); stressChart(el, s.data, C, el.getAttribute('data-who') || '妻'); },
    kmin: (el, get) => { const w = get('alloc_kids'), h = get('alloc_kids_h'); if (w.status !== 'ok' || h.status !== 'ok') return notReady(el, w.status !== 'ok' ? w : h); el.replaceChildren();
      const sfx = '_' + modeOf(), hs = {}; h.data.forEach((d) => { hs[+d.age - 1] = +d['safe' + sfx]; });
      let best = null; w.data.forEach((d) => { const a = +d.age; if (a < 31 || a > 37) return; const v = +d['safe' + sfx] + (hs[a] || 0); if (!best || v < best.v) best = {a, v}; });
      const el1 = el.getAttribute('data-part') === 'age'; el.textContent = best ? (el1 ? String(best.a) : fmt(best.v)) : '—'; },
    family: (el, get, C) => { const src = el.getAttribute('data-source') || 'alloc_kids', w = get(src), h = get(src + '_h'); if (w.status !== 'ok' || h.status !== 'ok') return notReady(el, w.status !== 'ok' ? w : h); familyChart(el, w.data, h.data, C); },
    pfpie: (el, get, C) => { PFGET = get; pfPie(el, get, C); },
    pftable: (el, get) => { PFGET = get; pfTable(el, get, el.getAttribute('data-set') || 'all'); },
    pfval: (el, get) => { PFGET = get; pfValue(el, get); },
    pfcompare: (el, get) => { PFGET = get; pfCompare(el, get); },
    tkids: (el, get) => { const s = get(el.getAttribute('data-source') || 'alloc_kids'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data.filter((d) => +d.age >= 29), [['age', '妻の年齢', ''], ['year', '年', ''], ['gift', '贈与額（2人分）', 'm'], ['gift_tax', '贈与税（2人分）', 'm'], ['gift_w', 'うち妻', 'm'], ['gift_h', 'うち夫（贈与税を含む）', 'm'], ['son_p', '長男 元本', 'm'], ['son_g', '長男 運用益', 'm'], ['dau_p', '長女 元本', 'm'], ['dau_g', '長女 運用益', 'm'], ['son_xp', '長男 課税口座 元本', 'm'], ['son_xg', '長男 課税口座 運用益', 'm'], ['dau_xp', '長女 課税口座 元本', 'm'], ['dau_xg', '長女 課税口座 運用益', 'm'], ['kids', '子ども2人の資産', 'm'], ['diff', '妻の資産 なしとの差', 'm'], ['event', 'イベント', 'w']]); },
    tevents: (el, get) => { const s = get('events'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['age', '本人の年齢', ''], ['year', '開始年', ''], ['event', 'イベント', 'w'], ['household', '世帯の必要額', 'm'], ['mine', '本人負担', 'm']]); },
    tscen: (el, get) => { const s = get('scenarios'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['scenario', 'シナリオ', ''], ['living', '現役期の生活費', ''], ['old_living', '老後の生活費（夫婦）', ''], ['surplus_25_30', '投資可能額 25〜30歳', 'm'], ['surplus_31_40', '31〜40歳', 'm'], ['surplus_41_50', '41〜50歳', 'm'], ['surplus_51_64', '51〜64歳', 'm'],
        ['need90', '65歳末に必要（90歳まで）', 'm'], ['need100', '同（100歳まで）', 'm'], ['bal65_invest', '65歳末の保有額（4%運用）', 'm'], ['bal65_cash', '同（預金のまま）', 'm'], ['nisa_full_age', 'NISA枠が埋まる年齢', 'n']]); },
    tincome: (el, get) => { const s = get('income'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['age', '妻の年齢', ''], ['husband_age', '夫の年齢', ''], ['wife_gross_fulltime', '妻 額面（フルタイム換算）', 'm'], ['wife_pay', '妻 その年の給与', 'm'], ['wife_benefit', '妻 給付（非課税）', 'm'], ['wife_net', '妻 手取り', 'm'], ['wife_status', '妻の勤務状況', 'w'],
        ['husband_gross', '夫 額面', 'm'], ['husband_net', '夫 手取り', 'm'], ['household_net', '世帯の手取り', 'm']]); },
    tannual: (el, get) => { const s = get('annual'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['age', '年齢', ''], ['year', '年', ''], ['income', '手取り収入', 'm'], ['cost', '本人負担の支出', 'm'], ['surplus', '収支', 'm'], ['nisa', 'NISAへの投資', 'm'], ['share_pct', '負担割合（%）', 'n'], ['bal_invest', '保有額（4%運用）', 'm'], ['need90', '必要保有額', 'm'], ['event', 'イベント', 'w']]); }
  };
  function colorLegends(C){
    document.querySelectorAll('[data-legend]').forEach((el) => { const k = el.getAttribute('data-legend');
      const c = k === 'ok' ? 'var(--color-ok)' : k === 'bad' ? 'var(--color-bad)' : k === 'ev' ? 'var(--cds-chart-axis)' : C(+k);
      if (el.classList.contains('dash')) el.style.borderColor = c; else el.style.background = c; });
    document.querySelectorAll('[data-alegend]').forEach((el) => { const s = ALS.concat(KD).find((e) => e.k === el.getAttribute('data-alegend')); if (!s) return; el.style.background = C(s.c); el.style.opacity = s.o; });
    document.querySelectorAll('[data-slegend]').forEach((el) => { const s = STRESS[+el.getAttribute('data-slegend')]; if (!s) return; if (s.da) { el.style.background = 'none'; el.style.borderTop = `2px dashed ${C(s.c)}`; el.style.height = '0'; } else el.style.background = C(s.c); });
    document.querySelectorAll('[data-famlegend]').forEach((el) => { el.style.background = C(+el.getAttribute('data-famlegend')); });
    document.querySelectorAll('[data-pflegend]').forEach((el) => { el.style.background = C(+el.getAttribute('data-pflegend')); });
    document.querySelectorAll('[data-exlegend]').forEach((el) => { const s = EX.find((e) => e.key === el.getAttribute('data-exlegend')); if (!s) return; el.style.background = C(s.c); el.style.opacity = s.o; });
  }
  // タブ切り替え。表示中のタブだけ幅が分かるので、切り替えたら描き直す
  function setupTabs(redraw){
    document.querySelectorAll('[data-tabbtn]').forEach((btn) => btn.addEventListener('click', () => {
      const t = btn.getAttribute('data-tabbtn');
      document.querySelectorAll('[data-tabbtn]').forEach((b) => b.setAttribute('aria-selected', b === btn ? 'true' : 'false'));
      document.querySelectorAll('[data-tab]').forEach((p) => { p.hidden = p.getAttribute('data-tab') !== t; });
      redraw();
    }));
  }
