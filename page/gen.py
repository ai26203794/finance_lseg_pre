"""page/body.html と page/core.js から、GitHub Pages用 index.html と claude.ai用 dashboard/index.html を生成します。
使い方: python page/gen.py
"""
import os
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
css=open(os.path.join(HERE,'style.css'),encoding='utf-8').read()
gh_css=open(os.path.join(HERE,'style_github.css'),encoding='utf-8').read()
body=open(os.path.join(HERE,'body.html'),encoding='utf-8').read()
core=open(os.path.join(HERE,'core.js'),encoding='utf-8').read()
import json
_A=json.load(open(os.path.join(ROOT,'assumptions.json'),encoding='utf-8')); _P=_A['alloc']; _K=_P['kids']
import sys as _s, os as _o
_s.path.insert(0,_o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))))
import jpm as _jpm
_JL=_jpm.load()
_JPM={'a':{k:{'arith':v['arith'],'vol':v['vol']} for k,v in _JL.items()},'corr':{a+'|'+b:v for (a,b),v in _jpm.CORR.items()},'fee':_jpm.FEES,'adopt':_jpm.ADOPT_W,'comp':_jpm.ADOPT_COMP}
_SP={'w_start':_A['base']['start_assets'],'h_start':_A['base']['h_start_assets'],'monthly_before':_P['monthly_before'],'monthly_after':_P['monthly_after'],'switch_age':_P['switch_age'],'h_retire_age':_P['h_retire_age'],'w_retire_age':_P.get('w_retire_age',65),'to_age':_P['to_age'],'kids_to_age':_P.get('kids_to_age',100),'kd':{k:_P['kids_defaults'][k] for k in ('w','h','start')},'cash_from':_P['cash_rule']['from_age'],'cash_months':_P['cash_rule']['months'],'stock':{k:_P['stock'][k] for k in ('monthly','min_monthly','to_age','div','g')},'gx':{k:_P['gift_ext'][k] for k in ('from','amt','ded','br')},'glide':{'from':_P['glide']['from'],'span':_P['glide']['span'],'eq0':_P['glide']['eq0'],'eq1':_P['glide']['eq1'],'ends':_P['glide']['dr_by_end']},'kp':{'default':_P['kids_port']['default'],'rate_A':_P['kids_port']['rate_A']},'jpm':_JPM,'safe_rate':_P['safe_rate'],'risky_rate':_P['risky_rate'],
     'kids':{k:_K[k] for k in ('birth_ages','annual','cap','max_child_age','adult_from','adult_annual','total_cap','gift_free','gift_tax_rate','after_annual','after_mode')}}
core='  // 試算の前提（assumptions.json から gen.py が書き込み）\n  const SP = '+json.dumps(_SP,ensure_ascii=False)+';\n'+core
FILES=['annual','events','scenarios','headline','household','income','expense','houses','alloc','alloc_kids','alloc_h','alloc_kids_h','alloc_st','alloc_st_h','alloc_gx','alloc_gx_h','alloc_base','jpm','funds']
dash=f'''<meta name="dash-one-writer">
<meta name="dash-form" content="freeform">
<style>
{css}</style>
{body}
<script>
(function(){{
{core}
  const get = simGet((id) => dash.data(id));
  Object.entries(DRAWS).forEach(([name, fn]) => dash.draw(name, (el) => fn(el, get, C)));
  dash.onData(() => colorLegends(C));
  document.querySelectorAll('[data-modetoggle]').forEach((sel) => sel.addEventListener('change', () => Object.keys(DRAWS).forEach((n) => dash.draw(n))));
  document.querySelectorAll('[data-tgt-for]').forEach((cb) => cb.addEventListener('change', () => dash.draw(cb.getAttribute('data-tgt-for'))));
  setupTabs(() => Object.keys(DRAWS).forEach((n) => dash.draw(n)));
  setupSim(() => Object.keys(DRAWS).forEach((n) => dash.draw(n)));
  setupPf(() => Object.keys(DRAWS).forEach((n) => dash.draw(n)));
  setupGx(() => Object.keys(DRAWS).forEach((n) => dash.draw(n)));
}})();
</script>
'''
gh=f'''<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ペルソナ1 ライフプラン試算</title>
<style>{gh_css}{css}</style>
</head>
<body>
<div class="wrap">
{body}
<p class="lp-foot">データ: このリポジトリの data/ フォルダのCSV（assumptions.json の前提で build.py が出力）。</p>
</div>
<script src="https://cdn.jsdelivr.net/npm/d3@7"></script>
<script>
(function(){{
{core}
  const D = {{}}; let failed = false;
  const FILES = {FILES!r};
  const get = simGet((id) => D[id] ? {{status: 'ok', data: D[id]}} : {{status: failed ? 'error' : 'loading', data: []}});
  function renderAll(){{ Object.entries(DRAWS).forEach(([n, fn]) => document.querySelectorAll(`[data-draw="${{n}}"]`).forEach((el) => fn(el, get, C))); colorLegends(C); }}
  renderAll();
  Promise.all(FILES.map((f) => d3.csv('data/' + f + '.csv'))).then((res) => {{ FILES.forEach((f, i) => {{ D[f] = res[i]; }}); renderAll(); }}).catch(() => {{ failed = true; renderAll(); }});
  document.querySelectorAll('[data-modetoggle], [data-tgt-for]').forEach((sel) => sel.addEventListener('change', renderAll));
  setupTabs(renderAll);
  setupSim(renderAll);
  setupPf(renderAll);
  setupGx(renderAll);
  let t; window.addEventListener('resize', () => {{ clearTimeout(t); t = setTimeout(renderAll, 150); }});
}})();
</script>
</body>
</html>
'''
open(os.path.join(ROOT,'dashboard','index.html'),'w',encoding='utf-8').write(dash)
open(os.path.join(ROOT,'index.html'),'w',encoding='utf-8').write(gh)
print('index.html と dashboard/index.html を生成しました')
