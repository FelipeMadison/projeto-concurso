"""Coletor enxuto FGV: caderno (tipo 1) + gabarito DEFINITIVO publicados em conhecimento.fgv.br -> novas_provas_fgv.jsonl.
Educado: User-Agent identificado, 1 s entre pedidos, tudo em memoria (nenhum PDF vai para o disco), respeita robots.txt
(/concursos/ e /sites/default/files/ nao estao proibidos). Pararia em 403/CAPTCHA/login. Uso: python -I fgv_coletor.py slug [slug...]"""
import re, sys, json, time, unicodedata, collections, urllib.request, pathlib
import pymupdf
BASE = 'https://conhecimento.fgv.br'
UA = {'User-Agent': 'Mozilla/5.0 (coleta educada; estudo pessoal; 1 req/s)'}
SAIDA = pathlib.Path(__file__).parent
LOG = collections.Counter()

def baixar(url):
    time.sleep(1)
    try: return urllib.request.urlopen(urllib.request.Request(url if url.startswith('http') else BASE + url, headers=UA), timeout=60).read()
    except Exception as e: print('  falha', url[-70:], e); LOG['falha_download'] += 1; return None

def norm(s): return re.sub(r'[^a-z0-9]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn'))

def linhas_pdf(b):
    d = pymupdf.open(stream=b, filetype='pdf'); pg = [[l.rstrip() for l in p.get_text().split('\n')] for p in d]; d.close(); return pg

# ---------- gabarito ----------
def gabaritos(b):
    """-> (definitivo?, ano, {(cargo_norm, tipo): {n: letra}})"""
    pg = linhas_pdf(b); txt = '\n'.join(l for p in pg for l in p)
    defin = bool(re.search(r'DEFINITIV', txt, re.I)) and not re.search(r'PRELIMINAR', txt[:1500], re.I)
    ano = (re.search(r'(?:APLICADAS?|REALIZAD\w+)\s+(?:EM|NO DIA)\s+\d\d/\d\d/(\d{4})', txt, re.I) or re.search(r'\b(20\d\d)\b', txt) or re.search(r'()', txt)).group(1) or '0'
    R = {}; st = dict(chave=None, nums=[], letras=[])
    def fecha():
        if st['chave'] and st['nums'] and len(st['nums']) == len(st['letras']): R.setdefault(st['chave'], {}).update(dict(zip(st['nums'], st['letras'])))
        elif st['chave'] and st['nums']: LOG['grade_desigual'] += 1
        st['nums'], st['letras'] = [], []
    for l in txt.split('\n'):
        m = re.match(r'^\s*(.*?\S)\s*-\s*(?:TIPO|Tipo|PROVA)\s+(\d+)\b', l)
        if m: fecha(); st['chave'] = (norm(m.group(1)), int(m.group(2))); continue
        t = l.split()
        if not t: continue
        if all(x.isdigit() for x in t):
            if st['letras']: fecha()
            st['nums'] += [int(x) for x in t]
        elif all(re.fullmatch(r'[A-E*]', x) for x in t): st['letras'] += t
    fecha()
    return defin, int(ano), {k: {n: ('X' if v == '*' else v) for n, v in g.items()} for k, g in R.items()}

# ---------- caderno ----------
FIG = re.compile(r'(?:figura|imagem|gr[aá]fico|charge|tirinha|mapa|fotografia|ilustra[cç][aã]o|cartaz|infogr[aá]fico|quadrinho)s?\s+(?:abaixo|a seguir|acima|seguinte)|\bobserve\s+(?:a|o|as|os)\s+(?:figura|imagem|charge|tirinha|gr[aá]fico|mapa|cartaz|quadrinho)', re.I)
NUMP = {'duas': 2, 'tr[eê]s': 3, 'quatro': 4, 'cinco': 5, 'seis': 6, 'sete': 7, 'oito': 8, 'nove': 9, 'dez': 10}
def titulo_curto(x): return len(x) < 45 and not re.search(r'[.;,?!:)]$', x) and len(x.split()) <= 5 and x[:1].isupper()

def cauda_de(cauda, mat, apoio, restante):
    if not cauda: return mat, apoio, restante
    ti = [x for x in cauda if titulo_curto(x) and not x.startswith('Aten')]
    if ti: mat = ti[0]; cauda = [x for x in cauda if x != ti[0]]
    if cauda:
        t = ' '.join(cauda); m = re.search(r'(\w+)\s+(?:pr[oó]ximas|seguintes)\s+quest', t, re.I)
        n = next((v for k_, v in NUMP.items() if m and re.fullmatch(k_, m.group(1), re.I)), 1)
        apoio, restante = t, n
    return mat, apoio, restante

def questoes(b):
    pg = linhas_pdf(b)
    cont = collections.Counter(re.sub(r'\d+', '#', l.strip()) for p in pg for l in set(p) if l.strip())
    rep = {k for k, v in cont.items() if v >= max(3, 0.4 * len(pg)) and k != '#'}
    L = [l.strip() for p in pg for l in p if l.strip() and re.sub(r'\d+', '#', l.strip()) not in rep and not re.match(r'^(P[áa]gina|Tipo)\b.*\d+\s*$', l.strip())]
    marc = []; i = 0; k = 1
    while i < len(L) and k <= 400:
        if L[i] == str(k) and any(L[x].startswith('(A)') for x in range(i + 1, min(len(L), i + 120))) and not any(L[x] == str(k + 1) and x < next((y for y in range(i + 1, len(L)) if L[y].startswith('(A)')), len(L)) for x in range(i + 1, min(len(L), i + 120))):
            marc.append(i); k += 1
        i += 1
    Q = []; apoio = None; restante = 0; mat = None
    if marc:   # apoio/titulo que antecede a questao 1
        pre = L[max(0, marc[0] - 60):marc[0]]; ia_ = [j for j, l in enumerate(pre) if l.startswith('Aten')]
        if ia_:
            j0 = ia_[-1]; t0 = next((j for j in range(j0 - 1, max(-1, j0 - 9), -1) if titulo_curto(pre[j])), j0)
            mat, apoio, restante = cauda_de(pre[t0:], mat, apoio, restante)
    for a, ini in enumerate(marc):
        fim = marc[a + 1] if a + 1 < len(marc) else len(L)
        corpo = L[ini + 1:fim]
        ia = next((j for j, l in enumerate(corpo) if l.startswith('(A)')), None)
        if ia is None: continue
        enun = corpo[:ia]; alts = []
        for l in corpo[ia:]:
            m = re.match(r'^\(([A-E])\)\s*(.*)', l)
            if m and ord(m.group(1)) - 65 == len(alts): alts.append([m.group(2)])
            elif alts: alts[-1].append(l)
        ult = alts[-1]; cauda = []
        if a + 1 < len(marc):   # o que sobra depois da ultima alternativa e titulo/apoio da proxima questao
            for j in range(1, len(ult)):
                if re.match(r'^(Aten[cç][aã]o|Texto\b|Leia\b|Considere\b)', ult[j]) or titulo_curto(ult[j]):
                    cauda = ult[j:]; alts[-1] = ult[:j]; break
        alts = [' '.join(x).strip() for x in alts]
        ap = None
        if restante > 0: ap = apoio; restante -= 1
        Q.append(dict(n=a + 1, enunciado=' '.join(enun).strip(), apoio=ap, alternativas=alts, materia=mat))
        mat, apoio, restante = cauda_de(cauda, mat, apoio, restante)
    return Q

def montar(Q, g):
    q = []; alt_max = max((len(x['alternativas']) for x in Q), default=0)
    for x in Q:
        gab = g.get(x['n']); alts = x['alternativas']
        bom = gab and len(alts) == alt_max >= 4 and all(alts) and x['enunciado'] and (gab == 'X' or ord(gab) - 65 < len(alts)) and max(len(a) for a in alts) < 1500
        if not bom: LOG['questao_descartada_invalida'] += 1; continue
        if FIG.search(x['enunciado'] + ' ' + (x['apoio'] or '')): LOG['questao_descartada_figura'] += 1; continue
        q.append(dict(n=x['n'], enunciado=x['enunciado'], apoio=x['apoio'], alternativas=alts, ce=False, gabarito=gab, fig=False, imgs=[], comentario=None, titulo=None, materia=x['materia']))
    return q, alt_max

def pagina(slug):
    h = baixar(f'/{slug[1:]}' if slug.startswith('@') else f'/concursos/{slug}')
    if not h: return None
    h = h.decode('utf8', 'replace'); t = re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S)
    nome = re.sub(r'<[^>]+>|\s+', ' ', t.group(1)).strip() if t else slug
    return nome, sorted(set(re.findall(r'href="([^"]*concursos/[^"]*\.pdf)"', h)))

def coletar(slug, out):
    r = pagina(slug)
    if not r: return
    nome, pdfs = r; print(slug, '|', nome, '|', len(pdfs), 'pdfs')
    G = {}; ano = None
    for p in pdfs:
        n = p.rsplit('/', 1)[1]
        if not re.search(r'gabarito', n, re.I) or re.search(r'recurso|sessao|comunicado|preliminar', n, re.I): continue
        b = baixar(p)
        if not b: continue
        d, a, gg = gabaritos(b)
        if not d: LOG['gabarito_nao_definitivo'] += 1; print('  pulado (nao definitivo):', n[:60]); continue
        ano = ano or (re.search(r'(20\d\d)', n) or [0, a])[1]
        for k, v in gg.items(): G.setdefault(k, v)
    if not G: print('  sem gabarito definitivo'); return
    vistos = set()
    for p in pdfs:
        n = p.rsplit('/', 1)[1]
        if not re.search(r'tipo-?1(?!\d)', n, re.I) or re.search(r'resultado|edital|recurso|convoc|discursiva|sentenca|comunicado', n, re.I): continue
        nn = norm(n).replace('blocotematico', 'bloco'); ks = [k for k in G if k[1] == 1 and k[0] and k[0].replace('blocotematico', 'bloco') in nn]
        if not ks: LOG['caderno_sem_gabarito'] += 1; print('  caderno sem gabarito:', n[:70]); continue
        k = max(ks, key=lambda x: len(x[0]))
        if k in vistos: continue
        vistos.add(k); b = baixar(p)
        if not b: continue
        Q = questoes(b); q, alt = montar(Q, G[k])
        if len(Q) != len(G[k]) or len(q) < 10: LOG['prova_rejeitada'] += 1; print(f'  rejeitada {n[:55]}: caderno {len(Q)} q, gabarito {len(G[k])}, validas {len(q)}'); continue
        out.write(json.dumps(dict(base=f'fgv {slug} {n[:-4]}', nome=f'{nome} - {n[:-4]}', abr=f'FGV {ano}', banca='FGV', orgao=nome, ano=ano, col=0, alt='ABCDE'[:alt], q=q), ensure_ascii=False) + '\n'); out.flush()
        LOG['provas_ok'] += 1; LOG['questoes_ok'] += len(q); print(f'  ok {n[:60]}: {len(q)}/{len(Q)} q')

if __name__ == '__main__':
    with open(SAIDA / 'novas_provas_fgv.jsonl', 'a', encoding='utf8') as out:
        for s in sys.argv[1:]:
            try: coletar(s, out)
            except Exception as e: print('  erro', s, repr(e)[:100]); LOG['erro_slug'] += 1
    print(dict(LOG))
