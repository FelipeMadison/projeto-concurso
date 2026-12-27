"""Materia provavel de cada questao. Aprende com rotulos ja prontos (mat/) e usa a materia dada pela propria fonte quando ela existe.
Questoes vizinhas na mesma prova se ajudam. Na duvida, fica sem materia.  Medir: python -I materias.py <pasta de trabalho>"""
import json, re, os, sys, collections, numpy as np
from scipy import sparse
LIMITE, CARACTERES = .3, 90000
OUTROS = {'matematica': 'Matemática', 'fisica': 'Física', 'espanhol': 'Língua Espanhola', 'portugues': 'Língua Portuguesa', 'quimica': 'Química', 'ingles': 'Língua Inglesa', 'geografia': 'Geografia', 'historia': 'História', 'biologia': 'Biologia', 'filosofia': 'Filosofia', 'sociologia': 'Sociologia',
          'LÍNGUA PORTUGUESA': 'Língua Portuguesa', 'CONTABILIDADE GERAL': 'Contabilidade Geral', 'ESTATUTO DA CRIANÇA E DO ADOLESCENTE': 'Direito da Criança e do Adolescente', 'LEGISLAÇÃO AMBIENTAL': 'Direito Ambiental',
          'Terapia ocupacional': 'Terapia Ocupacional', 'Medicina veterinária': 'Medicina Veterinária', 'Serviço social': 'Serviço Social', 'Educação física': 'Educação Física', 'Saúde coletiva': 'Saúde Pública e SUS', 'Biomedicina': 'Análises Clínicas', 'Física médica': 'Radiologia', 'Ciências biológicas': 'Biologia'}
def taxonomia(T): return open(f'{T}/mat/tax.txt', encoding='utf-8').read().strip().split('|')
def dada(x, tax):
    """Materia que a fonte ja informou."""
    if x.get('materia'):
        m = OUTROS.get(x['materia'], x['materia']); return m if m in tax or not x.get('saude') else 'Medicina'
    t = x.get('titulo')
    if not t: return None
    t = OUTROS.get(t, t); t = re.sub(r'^NOÇÕES (BÁSICAS )?(DE|DO|SOBRE) ', '', ' '.join(t.split()).strip(' ,.-')); m = {a.upper(): a for a in tax}
    return OUTROS.get(t) or m.get(t.upper())
def texto(e, a, al): return ' '.join((e + ' ' + ' '.join(al) + ' ' + (a or '')[:400]).split())[:2500]
def rotulos(T, tax):
    I, y = [], []
    for arq, pre, n in (('am.json', 'r', 15), ('am2.json', 'r2_', 30)):
        if not os.path.exists(f'{T}/mat/{arq}'): continue
        am = json.load(open(f'{T}/mat/{arq}', encoding='utf-8'))
        for k in range(n):
            if os.path.exists(f'{T}/mat/{pre}{k}.txt'):
                for l in open(f'{T}/mat/{pre}{k}.txt', encoding='utf-8'):
                    m = re.match(r'^(\d+):(\d+)\s*$', l)
                    if m and int(m[2]) < len(tax) and int(m[1]) < len(am): I.append(am[int(m[1])]); y.append(int(m[2]))
    return I, np.array(y)
class Modelo:
    def __init__(s, X, y, n):
        from sklearn.feature_extraction.text import TfidfVectorizer; from sklearn.pipeline import FeatureUnion; from sklearn.svm import LinearSVC
        s.v = FeatureUnion([('w', TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, strip_accents='unicode')), ('c', TfidfVectorizer(analyzer='char_wb', ngram_range=(3, 5), min_df=4, sublinear_tf=True, strip_accents='unicode', max_features=CARACTERES))])
        m = LinearSVC(C=.3).fit(s.v.fit_transform(X), y); s.w = np.zeros((s.v.transform(X[:1]).shape[1], n), np.float32); s.b = np.full(n, -9, np.float32); s.w[:, m.classes_] = m.coef_.T; s.b[m.classes_] = m.intercept_
    def notas(s, X): return np.asarray(s.v.transform(X).astype(np.float32) @ s.w) + s.b
_M = None
def _ini(m): global _M; _M = m
def _faz(X): return _M.notas(X)
def suavizar(S, prova, n, apoio, peso=.35):
    """Soma as notas das vizinhas: metade a cada passo de distancia, mais quando dividem o mesmo texto."""
    R = np.maximum(S, -1.2); O = R.copy()
    for d in (1, 2, 3, 4):
        for a, b in ((slice(d, None), slice(None, -d)), (slice(None, -d), slice(d, None))):
            ok = (prova[a] == prova[b]) & (np.abs(n[a] - n[b]) <= d + 1); mesmo = (apoio[a] == apoio[b]) & (apoio[a] >= 0); O[a] += (R[b] + 1.2) * (ok * peso * np.where(mesmo, 1, .6 ** d))[:, None].astype(np.float32)
    return O
def classificar(U, T, medir=None):
    import multiprocessing as mp
    tax = taxonomia(T); I, y = rotulos(T, tax); m = Modelo([texto(*i[1:]) for i in I], y, len(tax)); X = [texto(x['enunciado'], x['apoio'], x['alternativas']) for x in U]
    with mp.Pool(5, _ini, (m,)) as p: S = np.concatenate(p.map(_faz, [X[i:i + 4000] for i in range(0, len(X), 4000)], 1))
    ids, ap = {}, {}; P = np.array([ids.setdefault(id(x['prova']), len(ids)) for x in U]); A = np.array([ap.setdefault(x['apoio'], len(ap)) if x['apoio'] else -1 for x in U]); N = np.array([x['n'] or 0 for x in U])
    S = suavizar(S, P, N, A); o = np.sort(S, 1); margem = o[:, -1] - o[:, -2]; q = S.argmax(1); r = []
    for i, x in enumerate(U): r.append(dada(x, tax) or (tax[q[i]] if margem[i] >= LIMITE and tax[q[i]] != 'Outros' else None))
    print('materias: da fonte', sum(bool(dada(x, tax)) for x in U), 'com materia', sum(map(bool, r)), 'de', len(r), flush=True); return r
if __name__ == '__main__':
    T = sys.argv[1]; tax = taxonomia(T); I, y = rotulos(T, tax); onde = [i[0].split('|') for i in I]
    evs = sorted({o[1] for o in onde if o[0] == 'c'}); teste = set(evs[::5]); a = [k for k, o in enumerate(onde) if o[1] not in teste]; b = {(onde[k][1], onde[k][2], int(onde[k][3])): y[k] for k in range(len(I)) if onde[k][1] in teste}
    m = Modelo([texto(*I[k][1:]) for k in a], y[a], len(tax)); Q = []; pr = {(e, p) for e, p, _ in b}
    for l in open(f'{T}/ceb_tudo2.jsonl', encoding='utf-8'):
        if l[:40].split('"ev": "')[-1].split('"')[0] not in teste and '"ev"' in l[:40]: continue
        r = json.loads(l); k = (r['p']['ev'], r['p']['p'])
        if k in pr: Q += [(k, x['n'], x['apoio'], texto(x['enunciado'], x['apoio'], x['alternativas'])) for x in sorted(r['q'], key=lambda x: x['n'])]
    Q = Q[:16000]; S = m.notas([q[3] for q in Q]); ids, ap = {}, {}; P = np.array([ids.setdefault(q[0], len(ids)) for q in Q]); A = np.array([ap.setdefault(q[2], len(ap)) if q[2] else -1 for q in Q]); N = np.array([q[1] for q in Q]); v = [(i, b[(*q[0], q[1])]) for i, q in enumerate(Q) if (*q[0], q[1]) in b]; ii = np.array([i for i, _ in v]); yy = np.array([z for _, z in v])
    for peso in (0, .35, .75, 1.2):
        Z = suavizar(S, P, N, A, peso)[ii]; o = np.sort(Z, 1); g = o[:, -1] - o[:, -2]; ok = Z.argmax(1) == yy; print('peso', peso, 'n', len(yy), 'acerto', round(ok.mean(), 3), [(q, round(float((g >= q).mean()), 2), round(float(ok[g >= q].mean()), 3)) for q in (.1, .2, .3, .5, .8)], flush=True)
