import json, csv
"""ペルソナ1 ライフプラン試算モデル（本人分）
使い方: python model.py <シナリオ名>   例: python model.py hyojun
前提は assumptions.json から読み込みます。結果は output/rows_<シナリオ名>.json に出力されます。
"""
import os
HERE=os.path.dirname(os.path.abspath(__file__))
A=json.load(open(os.path.join(HERE,'assumptions.json'),encoding='utf-8'))
import sys
SC=sys.argv[1] if len(sys.argv)>1 else A['main_scenario']
P=dict(A['base']); P.update(A['scenarios'][SC]['override'])
OUT=os.path.join(HERE,'output',f'rows_{SC}.json')
def interp(pts, a):
    ks=sorted(pts)
    if a<=ks[0]: return pts[ks[0]]
    if a>=ks[-1]: return pts[ks[-1]]
    for x0,x1 in zip(ks,ks[1:]):
        if x0<=a<=x1: return pts[x0]+(pts[x1]-pts[x0])*(a-x0)/(x1-x0)
W_INC={int(k):v for k,v in A['income_wife'].items()}
H_INC={int(k):v for k,v in A['income_husband'].items()}  # 妻の年齢基準（夫は+1歳）
def net(g):
    r=0.78 if g<=500 else 0.75 if g<=800 else 0.72 if g<=1000 else 0.69
    return g*r
def w_factor(a):
    if a in (29,32): return 0.6
    if 30<=a<=31 or 33<=a<=37: return 0.8
    return 1.0
def edu(child_age, kind):
    a=child_age
    if a<6: return 0
    if a<=11: return 33.6
    if a<=14: return 54.2
    if a<=17: return (103.0-45.72+P['juku']) if kind=='son' else (59.8+P['juku'])
    if kind=='son':
        if a==18: return 81.8+152.0
        if a<=21: return 152.0
        return 0
    if a==18: return 67.2+103.5+95.8+38.7
    if a<=23: return 103.5+95.8
    return 0
def jidou(child_age):
    if 0<=child_age<=2: return 18
    if 3<=child_age<=17: return 12
    return 0
def pmt(r,n,pv): return pv*r/(1-(1+r)**-n)

rows=[]; i=P['inflation']
loan_pay=None
for a in range(25,101):
    t=a-25; f=(1+i)**t; yr=2026+t
    ev=[]
    # 収入（名目・手取り）
    if a<=64:
        w_net=net(interp(W_INC,a))*w_factor(a)*f
    else: w_net=0
    if a<=63:
        h_net=net(interp(H_INC,a))*f
    else: h_net=0
    lump_w = P['retire_w']*f if a==65 else 0
    lump_h = P['retire_h']*f if a==64 else 0
    pen_w = P['pension_w']*P['pension_slide']*P['pension_net']*f if a>=65 else 0
    pen_h = P['pension_h']*P['pension_slide']*P['pension_net']*f if a>=64 else 0
    w_tot=w_net+pen_w; h_tot=h_net+pen_h
    married = a>=28
    # 共通支出（名目）
    son=a-29; dau=a-32
    kids=[c for c in (son,dau) if 0<=c<=21]
    common=0; housing=0; education=0; onetime=0
    if married:
        if a<=64 and (h_net>0 or w_net>0) and a<65:
            living=max(P['couple_living'], P['living_rate']*(w_net+h_net)/f)+P['child_living']*len(kids)
        else:
            living=P['old_living']
        if a>=65: living=P['old_living']
        common+=living*f
        if a<31: housing=P['rent']*f
        else: housing=P['house_running']*f
        if a==31:
            price=P['house_price']*f
            down=price*(P['down_ratio']+P['cost_ratio'])
            onetime+=down; ev.append(f"住宅購入（物件{price:,.0f}万円、頭金＋諸費用{down:,.0f}万円）")
            loan_pay=pmt(P['loan_rate'],P['loan_years'],price*(1-P['down_ratio']))
        if loan_pay and 31<=a<=65: housing+=loan_pay
        e=(edu(son,'son') if son>=0 else 0)+(edu(dau,'dau') if dau>=0 else 0)
        education=e*f
        jd=(jidou(son) if son>=0 else 0)+(jidou(dau) if dau>=0 else 0)
        if a==28: onetime+=P['wedding']*f; ev.append("結婚")
        if a==60: onetime+=P['reform']*f; ev.append("リフォーム")
        if a==80: onetime+=P['care']*f; ev.append("介護費用（一時金）")
        common_total=common+housing+education+onetime-jd
        share = w_tot/(w_tot+h_tot) if (w_tot+h_tot)>0 else 0.5
        my_cost=common_total*share
    else:
        share=1.0; common_total=P['single_cost']*f; my_cost=common_total; jd=0
    if a==29: ev.append("第一子（長男）誕生・育休")
    if a==30: ev.append("復帰・時短勤務")
    if a==32: ev.append("第二子（長女）誕生・育休")
    if a==33: ev.append("復帰・時短勤務")
    if a==38: ev.append("フルタイム復帰")
    if son==15: ev.append("長男 私立高校入学")
    if son==18: ev.append("長男 私立大学（文系）入学")
    if dau==15: ev.append("長女 公立高校入学")
    if dau==18: ev.append("長女 国立大学（理系）入学・下宿")
    if a==64: ev.append("夫が定年・退職金")
    if a==65: ev.append("本人定年・退職金、年金開始")
    if a==70: ev.append("NISAから信託へ移行開始")
    if a==90: ev.append("想定寿命")
    my_income=w_tot+lump_w
    surplus=my_income-my_cost
    rows.append(dict(age=a,year=yr,w_income=round(my_income,1),h_income=round(h_tot+lump_h,1),
        share=round(share,3),household_cost=round(common_total if married else 0,1),
        housing=round(housing if married else 0,1),education=round(education if married else 0,1),
        my_cost=round(my_cost,1),surplus=round(surplus,1),event="・".join(ev)))
# 保有額の推移と必要保有額
def project(r):
    b=P['start_assets']; out=[]
    for row in rows:
        out.append(b); b=(b+row['surplus'])*(1+r)
    return out
def need(r,end):
    n=0; res={}
    for row in reversed(rows):
        if row['age']>end: continue
        n=max(0,n/(1+r)-row['surplus']); res[row['age']]=n
    return res
cum=P['start_assets']*0; cum=0
for row in rows:
    c=min(max(row['surplus'],0),360,1800-cum); cum+=c; row['nisa']=round(c,1); row['nisa_cum']=round(cum)
pr=project(P['ret']); p0=project(0.0); n90=need(P['ret'],90); n100=need(P['ret'],100)
for k,row in enumerate(rows):
    row['bal_invest']=round(pr[k]); row['bal_cash']=round(p0[k])
    row['need90']=round(n90.get(row['age'],0)); row['need100']=round(n100.get(row['age'],0))
    f=(1+P['inflation'])**(row['age']-25); row['defl']=f
os.makedirs(os.path.dirname(OUT),exist_ok=True)
json.dump(rows,open(OUT,'w',encoding='utf-8'),ensure_ascii=False)
