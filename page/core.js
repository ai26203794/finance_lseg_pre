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
    {k: 'dau_p', label: '長女 元本（贈与額）', c: 5, o: 0.95}, {k: 'dau_g', label: '長女 運用益', c: 5, o: 0.45}
  ];
  function allocChart(el, rows, C, LIST = AL, label = '妻の資産の内訳のグラフ', who = '妻'){
    el.replaceChildren();
    const sfx = '_' + modeOf();
    const R = rows.map((d) => { const o = {age: +d.age, year: d.year, event: d.event}; LIST.concat([{k: 'total'}, {k: 'invest'}, {k: 'sell'}, {k: 'surplus'}, {k: 'gift_w'}, {k: 'gift_h'}]).forEach((e) => { o[e.k] = num(d[e.k + sfx]) || 0; }); return o; });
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
          .concat(LIST === AL ? [{text: `この年の収支 ${fmt(d.surplus)}万円・危険資産への積立 ${fmt(d.invest)}万円` + (d.gift_w > 0 ? `・子どもへの贈与 ${fmt(d.gift_w)}万円` : '') + (d.sell > 0 ? `・危険資産の売却 ${fmt(d.sell)}万円` : ''), ev: true}]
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
      const o = {age: +d.age, year: d.year, safe, risky}; STRESS.forEach((s, i) => { o['s' + i] = safe + risky * (1 - s.d); }); return o; });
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
  // 資産配分の再計算（alloc.py と同じ計算をページ上で行う）。条件を変えると「こどもNISAあり」タブのグラフが変わる
  const TAXR = 0.20315;
  function simulate(base, SP, person, mo, kidStart, kidsOn = true, rr = SP.risky_rate){
    const H = person === 'h', K = SP.kids;
    let sp = H ? SP.h_start : SP.w_start, si = 0, nv = 0, nb = 0, tv = 0, tb = 0;
    const kv = [0, 0], kb = [0, 0], out = [];
    base.forEach((r) => {
      const a = +r.wife_age, f = +r.defl, share = +r.share, surplus = H ? +r.h_surplus : +r.w_surplus, pa = H ? a + 1 : a;
      let plan = (pa < SP.switch_age ? SP.monthly_before : SP.monthly_after) * 12;
      if (H && pa > SP.h_retire_age) plan = 0;
      if (mo && mo.from <= pa && pa <= mo.to) plan = mo.m * 12;
      const safe = sp + si;
      let gift = 0, gtax = 0;
      if (kidsOn) K.birth_ages.forEach((b, i) => {
        const ca = a - b; let g = 0;
        if (kidStart <= ca && ca <= K.max_child_age && kb[i] < K.cap - 1e-9) g = Math.min(K.annual, K.cap - kb[i]);
        else if (ca >= K.adult_from && kb[i] < K.total_cap - 1e-9) g = Math.min(K.adult_annual, K.total_cap - kb[i]);
        if (g > 0) { kv[i] += g; kb[i] += g; gift += g; gtax += Math.max(0, g - K.gift_free) * K.gift_tax_rate; }
      });
      const giftMine = (gift + gtax) * (H ? 1 - share : share);
      const cash = safe + surplus - giftMine;
      const inv = Math.min(plan, Math.max(0, cash));
      let ns = cash - inv, sell = 0;
      if (ns < 0) {
        let need = -ns;
        if (tv > 0 && need > 0) { const gr = Math.max((tv - tb) / tv, 0); const gross = Math.min(tv, need / (1 - TAXR * gr)); const tax = gross * gr * TAXR; tb -= tb * gross / tv; tv -= gross; need -= gross - tax; sell += gross; }
        if (nv > 0 && need > 0) { const gross = Math.min(nv, need); nb -= nb * gross / nv; nv -= gross; need -= gross; sell += gross; }
        ns = need > 1e-9 ? -need : 0;
      }
      if (safe > 0 && ns < safe) { const k = Math.max(ns, 0) / safe; sp *= k; si *= k; }
      else if (ns > safe) sp += ns - safe;
      if (ns <= 0) { sp = Math.min(ns, 0); si = 0; }
      const room = Math.max(0, Math.min(360, 1800 - nb)), invN = Math.min(inv, room), invT = inv - invN;
      nv += invN; nb += invN; tv += invT; tb += invT;
      if (sp + si > 0) si += (sp + si) * SP.safe_rate * (1 - TAXR);
      nv *= 1 + rr; tv *= 1 + rr; kv[0] *= 1 + rr; kv[1] *= 1 + rr;
      const o = {age: pa, wife_age: a, year: r.year, event: r.event, defl: f, surplus, invest: inv, sell, safe_p: sp, safe_i: si, nisa_p: nb, nisa_g: nv - nb, tax_p: tb, tax_g: tv - tb,
        total: sp + si + nv + tv, gift, gift_w: giftMine, gift_h: gift + gtax - giftMine, son_p: kb[0], son_g: kv[0] - kb[0], dau_p: kb[1], dau_g: kv[1] - kb[1]};
      o.safe = o.safe_p + o.safe_i; o.nisa = o.nisa_p + o.nisa_g; o.taxable = o.tax_p + o.tax_g; o.kids = o.son_p + o.son_g + o.dau_p + o.dau_g;
      out.push(o);
    });
    return out;
  }
  const SIMKEYS = ['surplus', 'invest', 'sell', 'safe_p', 'safe_i', 'nisa_p', 'nisa_g', 'tax_p', 'tax_g', 'total', 'safe', 'nisa', 'taxable', 'gift', 'gift_w', 'gift_h', 'son_p', 'son_g', 'dau_p', 'dau_g', 'kids', 'total_nokids', 'diff'];
  // CSV と同じ形（age は文字列、金額は _real / _nom）に直す。baseRows は「こどもNISAなし」の同じ人のデータ（差の計算用）
  function toRows(sim, baseRows){
    const byAge = {}; (baseRows || []).forEach((d) => { byAge[d.age] = d; });
    return sim.map((o) => {
      const b = byAge[String(o.age)]; o.total_nokids = b ? +b.total_nom : o.total; o.diff = o.total - o.total_nokids;
      const r = {age: String(o.age), year: String(o.year), event: o.event, risky_pct: o.total > 0 ? String(Math.round(100 * (o.nisa + o.taxable) / o.total)) : ''};
      SIMKEYS.forEach((k) => { r[k + '_real'] = String(Math.round(o[k] / o.defl)); r[k + '_nom'] = String(Math.round(o[k])); });
      return r;
    });
  }
  // ページ上の条件（初期値は試算どおり＝変更なし）。m が 5 のときは積立額を変えない
  const SIMDEF = {w: {from: 31, to: 35, m: 5}, h: {from: 32, to: 36, m: 5}, ks: 0, r: SP.risky_rate};
  let SIMSET = JSON.parse(JSON.stringify(SIMDEF)), SIMCACHE = null;
  function simGet(get){
    return (id) => {
      if (!['alloc', 'alloc_h', 'alloc_kids', 'alloc_kids_h'].includes(id)) return get(id);
      const b = get('alloc_base');
      if (b.status !== 'ok') return get(id);
      if (!SIMCACHE) {
        const mo = (p) => { const s = SIMSET[p]; return s.m === 5 ? null : {from: Math.min(s.from, s.to), to: Math.max(s.from, s.to), m: s.m}; };
        const r = SIMSET.r, w0 = toRows(simulate(b.data, SP, 'w', null, 0, false, r)), h0 = toRows(simulate(b.data, SP, 'h', null, 0, false, r));
        SIMCACHE = {alloc: w0, alloc_h: h0, alloc_kids: toRows(simulate(b.data, SP, 'w', mo('w'), SIMSET.ks, true, r), w0), alloc_kids_h: toRows(simulate(b.data, SP, 'h', mo('h'), SIMSET.ks, true, r), h0)};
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
    achart: (el, get, C) => { const s = get(el.getAttribute('data-source') || 'alloc'); if (s.status !== 'ok') return notReady(el, s); allocChart(el, s.data, C, AL, (el.getAttribute('data-who') || '妻') + 'の資産の内訳のグラフ', el.getAttribute('data-who') || '妻'); },
    kchart: (el, get, C) => { const s = get(el.getAttribute('data-source') || 'alloc_kids'); if (s.status !== 'ok') return notReady(el, s); allocChart(el, s.data.filter((d) => +d.age >= 29), C, KD, '子どものこどもNISA資産の内訳のグラフ', '妻'); },
    talloc: (el, get) => { const s = get(el.getAttribute('data-source') || 'alloc'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data, [['age', '年齢', ''], ['year', '年', ''], ['surplus', '収支', 'm'], ['invest', '危険資産への積立', 'm'], ['sell', '危険資産の売却', 'm'], ['safe_p', '①安全資産 元本', 'm'], ['safe_i', '④安全資産 利息', 'm'],
        ['nisa_p', '②NISA 元本', 'm'], ['nisa_g', '⑤NISA 運用益', 'm'], ['tax_p', '③課税口座 元本', 'm'], ['tax_g', '⑥課税口座 運用益', 'm'], ['total', '合計', 'm'], ['risky_pct', '危険資産の割合（%）', 'n'], ['gift_w', 'こどもNISA 妻の贈与', 'm'], ['gift_h', '同 夫の贈与', 'm'], ['kids', '子ども2人の資産', 'm'], ['diff', 'こどもNISAなしとの差', 'm'], ['event', 'イベント', 'w']]); },
    stress: (el, get, C) => { const s = get(el.getAttribute('data-source') || 'alloc'); if (s.status !== 'ok') return notReady(el, s); stressChart(el, s.data, C, el.getAttribute('data-who') || '妻'); },
    kmin: (el, get) => { const w = get('alloc_kids'), h = get('alloc_kids_h'); if (w.status !== 'ok' || h.status !== 'ok') return notReady(el, w.status !== 'ok' ? w : h); el.replaceChildren();
      const sfx = '_' + modeOf(), hs = {}; h.data.forEach((d) => { hs[+d.age - 1] = +d['safe' + sfx]; });
      let best = null; w.data.forEach((d) => { const a = +d.age; if (a < 31 || a > 37) return; const v = +d['safe' + sfx] + (hs[a] || 0); if (!best || v < best.v) best = {a, v}; });
      const el1 = el.getAttribute('data-part') === 'age'; el.textContent = best ? (el1 ? String(best.a) : fmt(best.v)) : '—'; },
    tkids: (el, get) => { const s = get(el.getAttribute('data-source') || 'alloc_kids'); if (s.status !== 'ok') return el.replaceChildren();
      table(el, s.data.filter((d) => +d.age >= 29), [['age', '妻の年齢', ''], ['year', '年', ''], ['gift', '贈与額（2人分）', 'm'], ['gift_w', 'うち妻', 'm'], ['gift_h', 'うち夫（贈与税を含む）', 'm'], ['son_p', '長男 元本', 'm'], ['son_g', '長男 運用益', 'm'], ['dau_p', '長女 元本', 'm'], ['dau_g', '長女 運用益', 'm'], ['kids', '子ども2人の資産', 'm'], ['diff', '妻の資産 なしとの差', 'm'], ['event', 'イベント', 'w']]); },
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
    document.querySelectorAll('[data-alegend]').forEach((el) => { const s = AL.concat(KD).find((e) => e.k === el.getAttribute('data-alegend')); if (!s) return; el.style.background = C(s.c); el.style.opacity = s.o; });
    document.querySelectorAll('[data-slegend]').forEach((el) => { const s = STRESS[+el.getAttribute('data-slegend')]; if (!s) return; if (s.da) { el.style.background = 'none'; el.style.borderTop = `2px dashed ${C(s.c)}`; el.style.height = '0'; } else el.style.background = C(s.c); });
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
