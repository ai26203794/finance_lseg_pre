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
# annual (標準)
with open('data/annual.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['age','year','income_real','cost_real','surplus_real','surplus_nominal','nisa_nominal','share_pct','bal_invest_real','bal_cash_real','need90_real','event'])
    for a in range(25,101):
        r=R[a]; d=f(a)
        w.writerow([a,r['year'],round(r['w_income']/d),round(r['my_cost']/d),round(r['surplus']/d),round(r['surplus']),round(r['nisa']),round(r['share']*100) if a>=28 else '',round(r['bal_invest']/d),round(r['bal_cash']/d),round(r['need90']/d),r['event']])
# events
ev=[]
def add(age_from,age_to,name,hh_fn):
    hh=sum(hh_fn(a)*f(a) for a in range(age_from,age_to+1))
    my=sum(hh_fn(a)*f(a)*R[a]['share'] for a in range(age_from,age_to+1))
    ev.append([f"{age_from}" if age_from==age_to else f"{age_from}〜{age_to}",2026+age_from-25,name,round(hh),round(my)])
add(28,28,'結婚費用',lambda a:B['wedding'])
add(31,31,f"住宅購入の頭金＋諸費用（物件価格の{round((B['down_ratio']+B['cost_ratio'])*100)}%）",lambda a:B['house_price']*(B['down_ratio']+B['cost_ratio']))
add(44,46,'長男 私立高校（授業料支援後）＋予備校3年',lambda a:edu(a-29,'son'))
add(47,50,'長男 私立大学文系 4年（自宅通学）',lambda a:edu(a-29,'son'))
add(47,49,'長女 公立高校＋予備校3年',lambda a:edu(a-32,'dau'))
add(50,55,'長女 国立大学理系 6年（下宿・仕送り含む）',lambda a:edu(a-32,'dau'))
add(60,60,'リフォーム',lambda a:B['reform'])
add(80,80,'介護費用（一時金）',lambda a:B['care'])
with open('data/events.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['age','year','event','household_nominal','mine_nominal']); w.writerows(ev)
# scenarios
with open('data/scenarios.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['scenario','living','old_living','surplus_25_30','surplus_31_40','surplus_41_50','surplus_51_64','need_65_to90_real','need_65_to100_real','bal65_invest_real','bal65_cash_real','nisa_full_age'])
    desc={k:(v['living_desc'],v['old_desc']) for k,v in A['scenarios'].items()}
    for k,n in S.items():
        D=data[k]
        avg=lambda lo,hi:round(sum(D[a]['surplus']/f(a) for a in range(lo,hi+1))/(hi-lo+1))
        full=[a for a in range(25,101) if D[a]['nisa_cum']>=1800][0]
        w.writerow([n,desc[k][0],desc[k][1],avg(25,30),avg(31,40),avg(41,50),avg(51,64),round(D[66]['need90']/f(66)),round(D[66]['need100']/f(66)),round(D[66]['bal_invest']/f(66)),round(D[66]['bal_cash']/f(66)),full])
# headline
my_down=round(B['house_price']*(B['down_ratio']+B['cost_ratio'])*f(31)*R[31]['share'])
edu_my=sum(e[4] for e in ev if '長' in e[2])
with open('data/headline.csv','w',newline='',encoding='utf-8') as fp:
    w=csv.writer(fp); w.writerow(['metric','value'])
    w.writerow(['down_mine_nominal',my_down]); w.writerow(['edu_mine_nominal',edu_my])
    w.writerow(['need65_90_real',round(R[66]['need90']/f(66))]); w.writerow(['need65_100_real',round(R[66]['need100']/f(66))])
    w.writerow(['surplus_20s_real',round(sum(R[a]['surplus']/f(a) for a in range(25,31))/6)])
    w.writerow(['nisa_full_age',[a for a in range(25,101) if R[a]['nisa_cum']>=1800][0]])
    w.writerow(['bal31_invest_real',round(R[31]['bal_invest']/f(31))])
print('data/ にCSVを出力しました')
