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
