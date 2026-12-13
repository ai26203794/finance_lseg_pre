"""全シナリオを計算し、ダッシュボード用のCSVを data/ に出力します。
使い方: python build.py
"""
import json, csv, os, subprocess, sys
HERE=os.path.dirname(os.path.abspath(__file__))
A=json.load(open(os.path.join(HERE,'assumptions.json'),encoding='utf-8'))
for sc in A['scenarios']:
    subprocess.run([sys.executable,os.path.join(HERE,'model.py'),sc],check=True)
B=A['base']; i=B['inflation']
os.chdir(HERE)
def edu(a, kind):
    if a<6: return 0
    if a<=11: return 33.6
    if a<=14: return 54.2
    if a<=17: return (103.0-45.72+B['juku']) if kind=='son' else (59.8+B['juku'])
    if kind=='son':
        if a==18: return 81.8+152.0
        return 152.0 if a<=21 else 0
    if a==18: return 67.2+103.5+95.8+38.7
    return 103.5+95.8 if a<=23 else 0
S={k:v['name'] for k,v in A['scenarios'].items()}
data={k:{r['age']:r for r in json.load(open(f'output/rows_{k}.json',encoding='utf-8'))} for k in S}
R=data[A['main_scenario']]
f=lambda a:(1+i)**(a-25)
def both(v, a):
    """名目値 v（その年の金額）から [実質, 名目] を返す"""
    return [round(v/f(a)), round(v)]
# annual（本人分・メインシナリオ）
with open('data/annual.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp)
    keys=[('income','w_income'),('cost','my_cost'),('surplus','surplus'),('nisa','nisa'),('bal_invest','bal_invest'),('bal_cash','bal_cash'),('need90','need90'),('tgt2','tgt2'),('tgt3','tgt3')]
    w.writerow(['age','year','share_pct']+[f'{k}_{m}' for k,_ in keys for m in ('real','nom')]+['event'])
    for a in range(25,101):
        r=R[a]
        w.writerow([a,r['year'],round(r['share']*100) if a>=28 else '']+sum((both(r[src],a) for _,src in keys),[])+[r['event']])
# household（世帯・メインシナリオ）
with open('data/household.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp)
    cols=['w_income','h_income','hh_income','hh_cost','w_surplus','h_surplus','hh_surplus','hh_bal_invest','hh_bal_cash','hh_need90','hh_tgt2','hh_tgt3']
    w.writerow(['age','year']+[f'{k}_{m}' for k in cols for m in ('real','nom')]+['event'])
    for a in range(25,101):
        r=R[a]
        vals={'w_income':r['w_income'],'h_income':r['h_income'],'hh_income':r['w_income']+r['h_income'],'hh_cost':r['my_cost']+r['h_cost'],
              'w_surplus':r['surplus'],'h_surplus':r['h_surplus'],'hh_surplus':r['hh_surplus'],'hh_bal_invest':r['hh_bal_invest'],'hh_bal_cash':r['hh_bal_cash'],'hh_need90':r['hh_need90'],'hh_tgt2':r['hh_tgt2'],'hh_tgt3':r['hh_tgt3']}
        w.writerow([a,r['year']]+sum((both(vals[k],a) for k in cols),[])+[r['event']])
# expense（世帯の支出内訳）
with open('data/expense.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp)
    cols=[('couple_living','c_couple'),('child_living','c_child'),('leisure','c_leisure'),('edu_son','c_edu_son'),('edu_dau','c_edu_dau'),('housing','c_housing'),('onetime','c_onetime'),('medical','c_medical'),('care','c_care'),('jidou','c_jidou')]
    w.writerow(['age','year']+[f'{k}_{m}' for k,_ in cols for m in ('real','nom')]+['total_real','total_nom','event'])
    for a in range(25,101):
        r=R[a]; tot=sum(r[src] for k,src in cols if k!='jidou')
        w.writerow([a,r['year']]+sum((both(r[src],a) for _,src in cols),[])+both(tot,a)+[r['event']])
# income detail（年収と手取りの明細）
import income as _inc
INC=_inc.build(A)
with open('data/income.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp)
    cols=['wife_gross_fulltime','wife_pay','wife_benefit','wife_net','husband_gross','husband_net','household_net']
    w.writerow(['age','husband_age','year','wife_status']+[f'{k}_{m}' for k in cols for m in ('real','nom')])
    for a in range(25,66):
        r=INC[a]
        vals={'wife_gross_fulltime':r['w_gross_full'],'wife_pay':r['w_pay'],'wife_benefit':r['w_benefit'],'wife_net':r['w_net'],'husband_gross':r['h_gross'],'husband_net':r['h_net'],'household_net':r['w_net']+r['h_net']}
        w.writerow([a,a+1,2026+a-25,r['w_memo'] if a<=64 else '退職（前年分の住民税のみ）']+sum(([round(vals[k]),round(vals[k]*f(a))] for k in cols),[]))
# events（ライフイベントと必要資金）
ev=[]
def add(age_from,age_to,name,hh_fn):
    rng=range(age_from,age_to+1)
    hh_r=sum(hh_fn(a) for a in rng); hh_n=sum(hh_fn(a)*f(a) for a in rng)
    my_r=sum(hh_fn(a)*R[a]['share'] for a in rng); my_n=sum(hh_fn(a)*f(a)*R[a]['share'] for a in rng)
    ev.append([f"{age_from}" if age_from==age_to else f"{age_from}〜{age_to}",2026+age_from-25,name,round(hh_r),round(hh_n),round(my_r),round(my_n)])
add(28,28,'結婚費用',lambda a:B['wedding'])
add(31,31,f"住宅購入の頭金＋諸費用（{A['house_desc']}、物件価格の{round((B['down_ratio']+B['cost_ratio'])*100)}%）",lambda a:B['house_price']*(B['down_ratio']+B['cost_ratio']))
add(44,46,'長男 私立高校（授業料支援後）＋予備校3年',lambda a:edu(a-29,'son'))
add(47,50,'長男 私立大学文系 4年（自宅通学）',lambda a:edu(a-29,'son'))
add(47,49,'長女 公立高校＋予備校3年',lambda a:edu(a-32,'dau'))
add(50,55,'長女 国立大学理系 6年（下宿・仕送り含む）',lambda a:edu(a-32,'dau'))
add(60,60,'リフォーム',lambda a:B['reform'])
def add_rows(a0,a1,name,key):
    rng=range(a0,a1+1)
    ev.append([f"{a0}〜{a1}",2026+a0-25,name,round(sum(R[a][key]/f(a) for a in rng)),round(sum(R[a][key] for a in rng)),
               round(sum(R[a][key]*R[a]['share']/f(a) for a in rng)),round(sum(R[a][key]*R[a]['share'] for a in rng))])
add_rows(65,90,'老後の医療費（夫婦・最悪シナリオ、90歳まで）','c_medical')
add_rows(79,90,'介護（在宅→有料老人ホーム、夫婦・最悪シナリオ、90歳まで）','c_care')
with open('data/events.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['age','year','event','household_real','household_nom','mine_real','mine_nom']); w.writerows(ev)
# scenarios（生活水準3シナリオ）
with open('data/scenarios.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp)
    num=['surplus_25_30','surplus_31_40','surplus_41_50','surplus_51_64','need90','need100','bal65_invest','bal65_cash']
    w.writerow(['scenario','living','old_living']+[f'{k}_{m}' for k in num for m in ('real','nom')]+['nisa_full_age'])
    desc={k:(v['living_desc'],v['old_desc']) for k,v in A['scenarios'].items()}
    for k,n in S.items():
        D=data[k]
        def avg(lo,hi): return [round(sum(D[a]['surplus']/f(a) for a in range(lo,hi+1))/(hi-lo+1)), round(sum(D[a]['surplus'] for a in range(lo,hi+1))/(hi-lo+1))]
        full=[a for a in range(25,101) if D[a]['nisa_cum']>=1800][0]
        w.writerow([n,desc[k][0],desc[k][1]]+avg(25,30)+avg(31,40)+avg(41,50)+avg(51,64)+both(D[66]['need90'],66)+both(D[66]['need100'],66)+both(D[66]['bal_invest'],66)+both(D[66]['bal_cash'],66)+[full])
# headline（ページ上部の主要な値）
down_n=B['house_price']*(B['down_ratio']+B['cost_ratio'])*f(31)*R[31]['share']
edu=[e for e in ev if e[2].startswith('長')]
nisa_full=[a for a in range(25,101) if R[a]['nisa_cum']>=1800][0]
H=[('down_mine',both(down_n,31)),('edu_mine',[sum(e[5] for e in edu),sum(e[6] for e in edu)]),
   ('need65_90',both(R[66]['need90'],66)),('need65_100',both(R[66]['need100'],66)),
   ('surplus_20s',[round(sum(R[a]['surplus']/f(a) for a in range(25,31))/6),round(sum(R[a]['surplus'] for a in range(25,31))/6)]),
   ('nisa_full_age',[nisa_full,nisa_full])]
with open('data/headline.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['metric','mode','value'])
    for m,(r_,n_) in H: w.writerow([m,'real',r_]); w.writerow([m,'nom',n_])
# houses（住宅購入のイメージ：2026年に販売中の物件例など。手入力の参考データ）
HOUSES=[
 ['さいたま市南区（武蔵浦和）','想定（採用）','新築 5,400万円台〜7,600万円台','3LDK・約56〜66㎡','JR埼京線で池袋19分・新宿24分','アットホーム（2026年販売物件）'],
 ['川口市（東川口）','候補','新築 5,800万円台〜7,500万円台','2LDK・3LDK・約65〜76㎡','埼玉高速鉄道・JR武蔵野線、駅徒歩3分','アットホーム（2026年販売物件）'],
 ['稲城市（南多摩・稲城）','候補（東京都下）','新築 4,498万円〜7,998万円','1LDK+2S〜4LDK・約57〜86㎡','京王相模原線・JR南武線','アットホーム（2026年販売物件）'],
 ['板橋区（東武練馬）','23区内の候補（狭め）','新築 5,900万円台〜8,900万円台','1LDK+S〜3LDK・約42〜66㎡','東武東上線で池袋へ2駅13分','アットホーム（2026年販売物件）'],
 ['江戸川区（西葛西）','23区内の候補（狭め）','新築 5,900万円台〜8,200万円台','3LDK・約55〜72㎡','東京メトロ東西線','アットホーム（2026年販売物件）'],
 ['横浜市（中古）','中古の候補','中古 70㎡換算の平均4,750万円','70〜80㎡・築浅も狙える','横浜・東京方面','野村の仲介+（2026年8月）'],
]
with open('data/houses.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['area','position','price','size','access','source']); w.writerows(HOUSES)
# alloc（資産配分・妻・定年前）：こどもNISAなし（alloc.csv）とあり（alloc_kids.csv）
import alloc
T100=A['alloc'].get('kids_to_age',100)
KD=A['alloc']['kids_defaults']; CM=A['alloc']['cash_rule']['months']
import functools, jpm
_GL=A['alloc']['glide']; GL={'from':_GL['from'],'span':_GL['span'],'eq0':_GL['eq0'],'eq1':_GL['eq1'],'dr':_GL['dr_by_end'][str(_GL['eq1'])]}
_KP=A['alloc']['kids_port']; RK=jpm.anchored({'world':.4,'japan':.4,'em':.2})/100 if _KP['default']=='A' else A['alloc']['risky_rate']  # 子どもA＝4:4:2をJ.P.モルガン前提・採用案5.9%基準で
alloc.run=functools.partial(alloc.run, glide=GL, rk=RK)  # 全シナリオ共通：退職前後のリスク低減と、子どもの口座の期待リターン
AR0=alloc.run('hyojun',kids=False); ARK=alloc.run('hyojun',kids=True,to_age=T100,own_to=T100,monthly_override=[tuple(KD['w'])],kid_start=KD['start'],cash_months=CM)
HR0=alloc.run('hyojun',kids=False,person='h'); HRK=alloc.run('hyojun',kids=True,person='h',to_age=T100,own_to=T100,monthly_override=[tuple(KD['h'])],kid_start=KD['start'],cash_months=CM)
# 「こどもNISAあり」との差を100歳まで出すための、こどもNISAなしの100歳までの計算
AR0L=alloc.run('hyojun',kids=False,to_age=T100,own_to=T100,cash_months=CM); HR0L=alloc.run('hyojun',kids=False,person='h',to_age=T100,own_to=T100,cash_months=CM)
STK=A['alloc']['stock']
ARS=alloc.run('hyojun',kids=True,to_age=T100,own_to=T100,monthly_override=[tuple(KD['w'])],kid_start=KD['start'],cash_months=CM,stock={'div':STK['div'],'g':STK['g']})
HRS=alloc.run('hyojun',kids=True,person='h',to_age=T100,own_to=T100,monthly_override=[tuple(KD['h'])],kid_start=KD['start'],cash_months=CM,stock={'div':STK['div'],'g':STK['g']})
GX=A['alloc']['gift_ext']; GXA={'from':GX['from'],'amt':GX['amt'],'ded':GX['ded'],'br':[tuple(x) for x in GX['br']]}
ARG=alloc.run('hyojun',kids=True,to_age=T100,own_to=T100,monthly_override=[tuple(KD['w'])],kid_start=KD['start'],cash_months=CM,stock={'div':STK['div'],'g':STK['g']},gift_ext=GXA)
HRG=alloc.run('hyojun',kids=True,person='h',to_age=T100,own_to=T100,monthly_override=[tuple(KD['h'])],kid_start=KD['start'],cash_months=CM,stock={'div':STK['div'],'g':STK['g']},gift_ext=GXA)
ks=['surplus','invest','sell','safe_p','safe_i','nisa_p','nisa_g','tax_p','tax_g','total','safe','nisa','taxable','gift','gift_tax','gift_w','gift_h','son_p','son_g','dau_p','dau_g','son_xp','son_xg','dau_xp','dau_xg','kids','st_p','st_g','st','st_buy','st_div','st_div_cum','total_nokids','diff']
for fname,AR,BASE in (('alloc',AR0,AR0),('alloc_kids',ARK,AR0L),('alloc_h',HR0,HR0),('alloc_kids_h',HRK,HR0L),('alloc_st',ARS,ARK),('alloc_st_h',HRS,HRK),('alloc_gx',ARG,ARS),('alloc_gx_h',HRG,HRS)):
    with open(f'data/{fname}.csv','w',newline='',encoding='utf-8') as fp:
        w=csv.writer(fp)
        w.writerow(['age','year','risky_pct','eqs']+[f'{k}_{m}' for k in ks for m in ('real','nom')]+['event'])
        for o,o0 in zip(AR,BASE):
            o['safe']=o['safe_p']+o['safe_i']; o['nisa']=o['nisa_p']+o['nisa_g']; o['taxable']=o['tax_p']+o['tax_g']
            o['kids']=o['son_p']+o['son_g']+o['dau_p']+o['dau_g']+o['son_xp']+o['son_xg']+o['dau_xp']+o['dau_xg']; o['total_nokids']=o0['total']; o['diff']=o['total']-o0['total']
            w.writerow([o['age'],o['year'],round(100*(o['nisa']+o['taxable']+o['st'])/o['total']) if o['total']>0 else '',round(o['eqs'],1)]+sum(([round(o[k]/o['defl']),round(o[k])] for k in ks),[])+[o['event']])
# alloc_base（ページ上で条件を変えて再計算するための入力）
RB=json.load(open('output/rows_hyojun.json',encoding='utf-8'))
with open('data/alloc_base.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['wife_age','year','defl','w_surplus','h_surplus','w_cost','h_cost','share','event'])
    for r in RB:
        if r['age']>A['alloc'].get('kids_to_age',100): break
        w.writerow([r['age'],r['year'],round(r['defl'],6),round(r['surplus'],4),round(r['h_surplus'],4),round(r['my_cost'],4),round(r['h_cost'],4),round(r['share'],6),r['event']])
# funds.csv・expret.csv は手入力の参考データ（リッパー資料・運用会社・GPIFより）。build.py では上書きしません
print('data/ にCSVを出力しました')
