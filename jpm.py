"""J.P.モルガン・アセット・マネジメント「2027 Long-Term Capital Market Assumptions」（円ベース、2026年9月30日時点）の
期待リターン（2027年・算術／幾何）・年率ボラティリティ・相関係数から、ポートフォリオの期待リターンを計算する。
採用案（班のマクロ分析）の複利の目安5.9%を基準に、J.P.モルガンの前提で計算した差を足し引きして各ポートフォリオの目安を出す。"""
import csv, math, os
HERE=os.path.dirname(os.path.abspath(__file__))
ASSETS=['world','japan','bond','gold','em']
CORR={('world','japan'):0.85,('world','bond'):-0.13,('world','gold'):0.15,('world','em'):0.86,
      ('japan','bond'):-0.12,('japan','gold'):0.10,('japan','em'):0.75,
      ('bond','gold'):-0.06,('bond','em'):-0.13,('gold','em'):0.25}
def corr(a,b): return 1.0 if a==b else CORR.get((a,b),CORR.get((b,a)))
def load():
    return {r['asset']:{k:(float(v) if k in ('arith','geo','vol') else v) for k,v in r.items()} for r in csv.DictReader(open(os.path.join(HERE,'data','jpm.csv'),encoding='utf-8'))}
def stats(w, fee, J=None):
    """w, fee: {asset: 比率(0-1)}, {asset: 信託報酬(%)}。算術・標準偏差・幾何（算術−σ²/2）・正味（幾何−信託報酬）を%で返す"""
    J=J or load(); tot=sum(w.values()) or 1; w={k:v/tot for k,v in w.items()}
    a=sum(w[k]*J[k]['arith'] for k in w)
    var=sum(w[i]*w[j]*J[i]['vol']*J[j]['vol']*corr(i,j) for i in w for j in w)
    sd=math.sqrt(var); g=a-var/200; f=sum(w[k]*fee[k] for k in w)
    return dict(arith=a,sd=sd,geo=g,fee=f,net=g-f)
ADOPT_W={'world':0.6178,'japan':0.2648,'bond':0.0674,'gold':0.05}
FEES={'world':0.05775,'japan':0.143,'bond':0.187,'gold':0.1838,'em':0.1518}
ADOPT_COMP=5.9   # 採用案：期待リターン6.9%から値動き・コストを差し引いた複利の目安
def anchored(w, fee=FEES):
    """採用案の5.9%を基準に、J.P.モルガンの前提での正味の差を足した複利の目安（%）"""
    return ADOPT_COMP + stats(w,fee)['net'] - stats(ADOPT_W,FEES)['net']
def glide_w(eq):
    """退職前後の配分：株式比率eq（全世界:TOPIX=70:30）、金5%、残りを先進国債券（為替ヘッジあり）"""
    return {'world':eq*0.7,'japan':eq*0.3,'bond':max(0.0,0.95-eq),'gold':0.05}
