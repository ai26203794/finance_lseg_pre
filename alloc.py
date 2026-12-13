"""資産配分（妻・定年前）の試算。model.py の妻の年間収支（標準シナリオ）を使い、
安全資産と危険資産（NISA＝非課税／課税口座）に分けて残高の内訳を出します。"""
import json
A=json.load(open('assumptions.json',encoding='utf-8'))
P=A['alloc']
TAX=0.20315

def prog_tax(v, ded, br):
    """贈与税（累進）：v＝1人が1年に受け取った額、ded＝基礎控除、br＝[(基礎控除後の上限, 税率), ...]（最後の上限はNone）"""
    t=max(0.0,v-ded); tax=0.0; lo=0.0
    for u,rt in br:
        hi=t if u is None else min(t,u)
        if hi>lo: tax+=(hi-lo)*rt
        if u is None or t<=u: break
        lo=u
    return tax

def run(sc='hyojun', kids=None, person='w', monthly_override=None, kid_start=None, to_age=None, own_to=None, after_mode=None, rr=None, cash_months=0, cash_from=None, stock=None, gift_ext=None, rk=None, glide=None):
    """to_age は妻の年齢で何歳末まで計算するか（省略時は alloc.to_age＝65）、own_to は本人の年齢の上限（夫を100歳で止めるときなど）。
    person='w' は妻、'h' は夫（年齢は夫の年齢＝妻＋1歳で出力。積立は夫の年齢で40歳から増額、夫の定年の年（65歳）まで）。"""
    H=(person=='h')
    K=P.get('kids',{}); kids=K.get('on',False) if kids is None else kids
    kv=[0.0,0.0]; kb=[0.0,0.0]; xv=[0.0,0.0]; xb=[0.0,0.0]  # x＝子どもの課税口座（非課税枠の贈与）
    am=K.get('after_mode',0) if after_mode is None else after_mode
    RR=P['risky_rate'] if rr is None else rr
    R=json.load(open(f'output/rows_{sc}.json',encoding='utf-8'))
    s_p=float(A['base']['h_start_assets'] if H else A['base']['start_assets']); s_i=0.0
    n_v=n_b=t_v=t_b=0.0
    out=[]
    # 個別株（stock={'div':配当利回り,'g':値上がり率} のとき）：成長投資枠で買い、配当は非課税で現金に入る
    SP_=P.get('stock',{}); s_v=s_b=0.0; div_cum=0.0
    for r in R:
        a=r['age']
        if a>(P['to_age'] if to_age is None else to_age): break
        f=r['defl']; surplus=r['h_surplus'] if H else r['surplus']
        pa=a+1 if H else a
        if own_to is not None and pa>own_to: break
        plan=(P['monthly_before']*12 if pa<P['switch_age'] else P['monthly_after']*12)
        if H and pa>P.get('h_retire_age',65): plan=0.0
        if (not H) and pa>P.get('w_retire_age',65): plan=0.0  # 定年後は積み立てない
        mo=monthly_override if monthly_override is not None else P.get('monthly_override')
        if mo:
            for lo_,hi_,mm in mo:
                if lo_<=pa<=hi_: plan=mm*12
        safe=s_p+s_i
        # こどもNISAへの贈与（妻の負担分＝世帯の手取り比率で按分）
        gift_tot=0.0; gift_w=0.0; gtax=0.0; rec=[0.0,0.0]
        if kids:
            for i,b in enumerate(K['birth_ages']):
                ca=a-b
                g=0.0
                ks_=kid_start if kid_start is not None else K.get('start_child_age',0)
                if ks_<=ca<=K['max_child_age'] and kb[i]<K['cap']-1e-9:
                    g=min(K['annual'],K['cap']-kb[i])
                elif ca>=K.get('adult_from',99) and kb[i]<K.get('total_cap',0)-1e-9:
                    g=min(K['adult_annual'],K['total_cap']-kb[i])
                if g>0:
                    kv[i]+=g; kb[i]+=g; gift_tot+=g; rec[i]+=g
                    gtax+=max(0.0,g-K.get('gift_free',110))*K.get('gift_tax_rate',0.1)
                # NISAへの贈与がない年に、非課税枠（年110万円）を課税口座へ贈与
                x=0.0
                if g<=0 and ca>=max(ks_,0):
                    full=kb[i]>=K['total_cap']-1e-9
                    if (am>=1 and full) or (am>=2 and ca<K.get('adult_from',18)): x=K.get('after_annual',110)
                if x>0:
                    xv[i]+=x; xb[i]+=x; gift_tot+=x; rec[i]+=x
                    gtax+=max(0.0,x-K.get('gift_free',110))*K.get('gift_tax_rate',0.1)
            if gift_ext:
                # 贈与の増額：gift_ext['from']歳から妻の贈与額をgift_ext['amt']に（夫は手取り比率で同じ比率に）。上乗せ分は子ども2人に均等に課税口座へ
                born=[i for i,b in enumerate(K['birth_ages']) if a-b>=0]
                if a>=gift_ext['from'] and born and gift_ext['amt']>gift_tot*r['share']+1e-9:
                    extra=gift_ext['amt']/r['share']-gift_tot
                    for i in born:
                        e=extra/len(born); xv[i]+=e; xb[i]+=e; rec[i]+=e
                    gift_tot+=extra
                # 贈与税は表（基礎控除と累進税率）で子ども1人ごとに計算
                gtax=sum(prog_tax(v,gift_ext['ded'],gift_ext['br']) for v in rec)
            gift_w=(gift_tot+gtax)*((1-r['share']) if H else r['share'])
        cash=safe+surplus-gift_w
        inv=min(plan,max(0.0,cash))
        st_plan=SP_.get('monthly',1)*12 if (stock and pa<=SP_.get('to_age',60) and plan>=SP_.get('min_monthly',5)*12) else 0.0
        new_safe=cash-inv
        sell_t=sell_n=0.0; tax_paid=0.0
        if new_safe<0:
            need=-new_safe
            # 課税口座から先に売る（売却益に20.315%課税）
            if t_v>0 and need>0:
                gr=(t_v-t_b)/t_v if t_v>0 else 0
                gross=min(t_v, need/(1-TAX*max(gr,0)))
                tax=gross*max(gr,0)*TAX
                t_b-=t_b*gross/t_v; t_v-=gross
                need-=gross-tax; sell_t=gross; tax_paid=tax
            if n_v>0 and need>0:
                gross=min(n_v,need)
                n_b-=n_b*gross/n_v; n_v-=gross
                need-=gross; sell_n=gross
            if s_v>0 and need>1e-9:  # 個別株は最後に売る
                gross=min(s_v,need); s_b-=s_b*gross/s_v; s_v-=gross; need-=gross; sell_n+=gross
            new_safe=-need if need>1e-9 else 0.0
        # 安全資産の元本・利息を比例で増減
        if safe>0 and new_safe<safe:
            k=max(new_safe,0)/safe; s_p*=k; s_i*=k
        elif new_safe>safe:
            s_p+=new_safe-safe
        if new_safe<=0: s_p=min(new_safe,0); s_i=0.0
        # 危険資産への投資：NISA枠（年360万円・生涯1,800万円＝簿価）から先に
        room=max(0.0,min(360.0,1800.0-n_b-s_b))
        sbuy=min(st_plan,inv) if min(st_plan,inv)<=room+1e-9 else 0.0  # NISA枠が足りない年は個別株を買わない
        s_v+=sbuy; s_b+=sbuy; room-=sbuy
        inv_n=min(inv-sbuy,room); inv_t=inv-sbuy-inv_n
        n_v+=inv_n; n_b+=inv_n; t_v+=inv_t; t_b+=inv_t
        # 定年前後からの現金ルール：現金を本人の生活費のcash_monthsか月分に保つ
        cf=P.get('cash_rule',{}).get('from_age',60) if cash_from is None else cash_from
        if cash_months and pa>=cf:
            target=(r['h_cost'] if H else r['my_cost'])*cash_months/12
            cur=s_p+s_i
            if cur>target+1e-9:
                ex=cur-target; k=target/cur if cur>0 else 0; s_p*=k; s_i*=k
                room2=max(0.0,min(360.0-inv_n-sbuy,1800.0-n_b-s_b)); en=min(ex,room2); et=ex-en
                n_v+=en; n_b+=en; t_v+=et; t_b+=et; inv+=ex; inv_n+=en; inv_t+=et
            elif cur<target-1e-9 and (t_v+n_v+s_v)>0:
                need=target-cur; got=0.0
                if t_v>0:
                    gr=max((t_v-t_b)/t_v,0); gross=min(t_v,need/(1-TAX*gr)); tax=gross*gr*TAX
                    t_b-=t_b*gross/t_v; t_v-=gross; need-=gross-tax; got+=gross-tax; sell_t+=gross; tax_paid+=tax
                if n_v>0 and need>1e-9:
                    gross=min(n_v,need); n_b-=n_b*gross/n_v; n_v-=gross; need-=gross; got+=gross; sell_n+=gross
                if s_v>0 and need>1e-9:
                    gross=min(s_v,need); s_b-=s_b*gross/s_v; s_v-=gross; need-=gross; got+=gross; sell_n+=gross
                if cur<=0: s_p=cur+got; s_i=0.0
                else: s_p+=got
        # 1年間の運用
        if s_p+s_i>0: s_i+=(s_p+s_i)*P['safe_rate']*(1-TAX)
        # 親の危険資産：glide={'from','span','dr','eq0','eq1'} なら、from歳からspan年かけて期待リターンをdr下げ、株式比率をeq0→eq1に
        t_gl=min(1.0,max(0.0,(pa-glide['from'])/glide['span'])) if glide else 0.0
        RRt=RR-(glide['dr']*t_gl if glide else 0.0)
        eqs=(glide['eq0']+(glide['eq1']-glide['eq0'])*t_gl) if glide else 100.0
        RK=RR if rk is None else rk  # 子どもの口座の期待リターン
        n_v*=1+RRt; t_v*=1+RRt
        div=s_v*stock['div'] if stock else 0.0; div_cum+=div
        if stock: s_v*=1+stock['g']
        if div:
            if s_p<0: s_p+=div
            else: s_i+=div
        kv=[v*(1+RK) for v in kv]; xv=[v*(1+RK) for v in xv]
        out.append(dict(age=pa,wife_age=a,year=r['year'],event=r['event'],defl=f,surplus=surplus,invest=inv,invest_nisa=inv_n,invest_tax=inv_t,sell=sell_t+sell_n,tax_on_sale=tax_paid,
            safe_p=s_p,safe_i=s_i,nisa_p=n_b,nisa_g=n_v-n_b,tax_p=t_b,tax_g=t_v-t_b,total=s_p+s_i+n_v+t_v+s_v,st_p=s_b,st_g=s_v-s_b,st=s_v,st_buy=sbuy,st_div=div,st_div_cum=div_cum,gift=gift_tot,gift_tax=gtax,eqs=eqs,gift_w=gift_w,gift_h=gift_tot+gtax-gift_w,share=r['share'],
            son_p=kb[0],son_g=kv[0]-kb[0],dau_p=kb[1],dau_g=kv[1]-kb[1],son_xp=xb[0],son_xg=xv[0]-xb[0],dau_xp=xb[1],dau_xg=xv[1]-xb[1]))
    return out

if __name__=='__main__':
    for o in run():
        if o['age'] in (25,28,30,31,32,35,38,39,40,45,47,48,50,55,60,64):
            f=o['defl']; print(o['age'],*[round(o[k]/f) for k in ('surplus','invest','sell','safe_p','safe_i','nisa_p','nisa_g','tax_p','tax_g','total')])
