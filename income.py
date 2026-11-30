"""年収（額面）から手取りを計算するモジュール。金額は万円・2026年の物価基準（実質）。
税・社会保険料は2026年時点の制度を簡略化して個別に計算します（税率表は物価に連動すると仮定）。
"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))

def interp(pts, a):
    ks = sorted(pts)
    if a <= ks[0]: return pts[ks[0]]
    if a >= ks[-1]: return pts[ks[-1]]
    for x0, x1 in zip(ks, ks[1:]):
        if x0 <= a <= x1: return pts[x0] + (pts[x1] - pts[x0]) * (a - x0) / (x1 - x0)

# ---- 税・社会保険料（会社員、扶養控除・配偶者控除なし、各種控除は基礎控除と社会保険料控除のみ） ----
BONUS_MONTHS = 4          # 年収＝月給×(12＋賞与4か月分)
def social(g, age):
    m = g / (12 + BONUS_MONTHS); bonus_each = m * BONUS_MONTHS / 2
    kenpo = g * (0.050 + (0.008 if 40 <= age <= 64 else 0))          # 健康保険（＋40〜64歳は介護保険）
    kosei = (min(m, 65) * 12 + min(bonus_each, 150) * 2) * 0.0915     # 厚生年金（標準報酬月額65万円・賞与150万円/回が上限）
    koyo = g * 0.0055                                                  # 雇用保険
    return kenpo + kosei + koyo
def kyuyo_kojo(g):
    if g <= 190: return 65
    if g <= 360: return g * 0.3 + 8
    if g <= 660: return g * 0.2 + 44
    if g <= 850: return g * 0.1 + 110
    return 195
def income_tax(taxable):
    t = max(0, taxable)
    for lim, rate, ded in [(195, .05, 0), (330, .10, 9.75), (695, .20, 42.75), (900, .23, 63.6), (1800, .33, 153.6), (4000, .40, 279.6)]:
        if t <= lim: return (t * rate - ded) * 1.021
    return (t * .45 - 479.6) * 1.021
def taxes(g, age):
    """その年の給与 g に対する（社会保険料, 所得税, 翌年の住民税）"""
    if g <= 0: return 0, 0, 0
    si = social(g, age); kyuyo = max(0, g - kyuyo_kojo(g))
    it = income_tax(kyuyo - si - 58)                 # 所得税の基礎控除58万円
    rt = max(0, kyuyo - si - 43) * 0.10 + 0.5        # 住民税（所得割10%＋均等割）
    return si, it, rt

# ---- 妻の産休・育休・時短 ----
def wife_status(a, A):
    if a in A['leave_ages']: return 'leave'
    if a in A['shorttime_benefit_ages']: return 'short_benefit'
    if A['shorttime_ages'][0] <= a <= A['shorttime_ages'][1] or A['shorttime_ages2'][0] <= a <= A['shorttime_ages2'][1]: return 'short'
    return 'full'

def wife_year(a, A):
    """妻のその年の（課税される給与, 非課税の給付, 内訳メモ）"""
    g_full = interp({int(k): v for k, v in A['income_wife'].items()}, a)
    if a >= A['wife_after60_age']: g_full = A['wife_after60']
    st = wife_status(a, A); m = g_full / (12 + BONUS_MONTHS)
    if st == 'leave':
        sanzen = (42 + 56) / 30 * m * 2 / 3            # 出産手当金：98日×標準報酬日額×2/3
        ikukyu = 6 * m * 0.67 + (12 - 6 - 98 / 30) * m * 0.50   # 育児休業給付金：180日67%、以降50%
        pay = m * BONUS_MONTHS / 2                      # 休業前の勤務分の賞与1回のみ
        return pay, sanzen + ikukyu, f'産休・育休（出産手当金{sanzen:.0f}＋育児休業給付金{ikukyu:.0f}、賞与1回{pay:.0f}）', g_full
    if st in ('short', 'short_benefit'):
        pay = g_full * A['shorttime_pay_ratio']
        ben = 12 * (pay / (12 + BONUS_MONTHS)) * 0.10 if st == 'short_benefit' else 0
        memo = f'時短勤務（給与{A["shorttime_pay_ratio"]*100:.0f}%' + (f'、育児時短就業給付金{ben:.0f}）' if ben else '）')
        return pay, ben, memo, g_full
    return g_full, 0, 'フルタイム', g_full

def build(A):
    """妻の年齢25〜64歳について、妻・夫の額面と手取り（実質）を返す。住民税は前年の所得にかかる（1年遅れ）。"""
    H = {int(k): v for k, v in A['income_husband'].items()}
    out = {}; prev_rt_w = None; prev_rt_h = None
    for a in range(24, 66):
        pay_w, ben_w, memo, g_full = wife_year(max(a, 25), A) if a <= 64 else (0, 0, '退職', 0)
        h_age = a + 1
        g_h = (A['husband_after60'] if h_age >= A['husband_after60_age'] else interp(H, a)) if h_age <= 64 else 0
        si_w, it_w, rt_w = taxes(pay_w, a); si_h, it_h, rt_h = taxes(g_h, h_age)
        if a == 24: prev_rt_w, prev_rt_h = rt_w, rt_h; continue
        net_w = pay_w - si_w - it_w - prev_rt_w + ben_w
        net_h = g_h - si_h - it_h - prev_rt_h
        out[a] = dict(w_gross_full=g_full, w_pay=pay_w, w_benefit=ben_w, w_net=net_w, w_memo=memo,
                      w_si=si_w, w_it=it_w, w_rt=prev_rt_w,
                      h_gross=g_h, h_net=net_h, h_si=si_h, h_it=it_h, h_rt=prev_rt_h)
        prev_rt_w, prev_rt_h = rt_w, rt_h
    return out

if __name__ == '__main__':
    A = json.load(open(os.path.join(HERE, 'assumptions.json'), encoding='utf-8'))
    for a, r in build(A).items():
        print(a, round(r['w_gross_full']), round(r['w_pay']), round(r['w_benefit']), round(r['w_net']), r['w_memo'], '|', round(r['h_gross']), round(r['h_net']))
