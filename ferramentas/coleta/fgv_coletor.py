"""Coletor enxuto FGV: caderno (tipo 1) + gabarito DEFINITIVO publicados em conhecimento.fgv.br -> novas_provas_fgv.jsonl.
Educado: User-Agent identificado, 1 s entre pedidos, tudo em memoria (nenhum PDF vai para o disco), respeita robots.txt
(/concursos/ e /sites/default/files/ nao estao proibidos). Pararia em 403/CAPTCHA/login. Uso: python -I fgv_coletor.py slug [slug...]"""
import re, sys, json, time, hashlib, unicodedata, collections, urllib.request, pathlib
BASE = 'https://conhecimento.fgv.br'
UA = {'User-Agent': 'Mozilla/5.0 (coleta educada; estudo pessoal; 1 req/s)'}
SAIDA = pathlib.Path(__file__).parent
LOG = collections.Counter()

CACHE = None   # pasta opcional: repete a coleta sem baixar de novo (quem liga apaga depois)

def baixar(url):
    f = CACHE and CACHE / hashlib.md5(url.encode()).hexdigest()
    if f and f.exists(): return f.read_bytes()
    time.sleep(1)
    try: b = urllib.request.urlopen(urllib.request.Request(url if url.startswith('http') else BASE + url, headers=UA), timeout=60).read()
    except Exception as e: print('  falha', url[-70:], e); LOG['falha_download'] += 1; return None
    if f: f.write_bytes(b)
    return b

def norm(s): return re.sub(r'[^a-z0-9]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn'))

def linhas_pdf(b):
    import pymupdf   # import lento: so quando ha PDF para ler
    d = pymupdf.open(stream=b, filetype='pdf'); pg = [[l.rstrip() for l in p.get_text().split('\n')] for p in d]; d.close(); return pg

# ---------- gabarito ----------
# siglas dos arquivos da PBH: 'cns301-eng-agrimensura', 'cns103-apg-ciencia-da-computacao'
SIGLAS = {'apg': 'analista planejamento gestao governamental', 'apgg': 'analista planejamento gestao governamental', 'app': 'analista politicas publicas', 'eng': 'engenheiro engenharia'}
VAZIAS = {'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'para', 'o', 'a', 'os', 'as', 'ao', 'no', 'na'}

def palavras(s):
    """Texto sem acento nem pontuacao; a letra da classe fica ('classe a'), o artigo 'a' sai em casar()."""
    s = ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')
    return ' '.join(re.findall(r'[a-z0-9]+', s))

def turno(linhas):
    """manha/tarde, quando a pagina traz uma linha so com o turno (ou 'NO DIA dd/mm/aaaa - TARDE')."""
    for l in linhas:
        m = re.match(r'^\s*(?:(?:.*\d{4}|PROVA OBJETIVA)\s*[-–]\s*)?(MANH[ÃA]|TARDE)\s*$', l, re.I)
        if m: return palavras(m.group(1))
    return None

def cabecalho(txt):
    """-> (definitivo?, ano). 'Gabarito apos recursos' e o definitivo da PBH."""
    defin = bool(re.search(r'DEFINITIV|AP[ÓO]S\s+RECURSOS', txt, re.I)) and not re.search(r'PRELIMINAR', txt[:1500], re.I)
    ano = (re.search(r'(?:APLICADAS?|REALIZAD\w+)\s+(?:EM|NO DIA)\s+\d\d/\d\d/(\d{4})', txt, re.I) or re.search(r'\b(20\d\d)\b', txt) or re.search(r'()', txt)).group(1) or '0'
    return defin, int(ano)

def ler_gabarito(txt):
    """-> (definitivo?, ano, {(cargo, tipo, turno): {n: letra}}). Cargo repetido com respostas diferentes e sem turno que o separe fica de fora."""
    defin, ano = cabecalho(txt)
    R = {}; ruins = set(); st = dict(chave=None, nums=[], letras=[], turno=None)
    def fecha():
        k = st['chave']
        if k and st['nums'] and len(st['nums']) == len(st['letras']):
            for n, v in zip(st['nums'], st['letras']):
                if R.setdefault(k, {}).setdefault(n, v) != v: ruins.add(k)
        elif k and st['nums']: LOG['grade_desigual'] += 1; ruins.add(k)
        st['nums'], st['letras'] = [], []
    for l in txt.split('\n'):
        fim = re.search(r'\s*[-–]\s*(?:Turno\s+)?(manh[ãa]|tarde)\s*$', l, re.I) if re.search(r'[-–]\s*[1-4]\s*[-–]', l) else None   # 'Cargo - 1 - Turno Manhã'
        if fim: l = l[:fim.start()]
        m = re.match(r'^\s*(.*?[^\W\d_].*?)\s*[-–]\s*(?:(?:PROVA\s+)?TIPO|PROVA)\s+(\d+)\b', l, re.I) or re.match(r'^\s*(.*?[^\W\d_].*?)\s*[-–]\s*([1-4])\s*$', l)
        if m:   # o turno pode vir no proprio titulo: 'Auditor - Direito - Tarde - TIPO 1'
            fecha(); c = palavras(m.group(1)); x = re.match(r'(.+) (manha|tarde)$', c)
            st['chave'] = (x.group(1), int(m.group(2)), x.group(2)) if x else (c, int(m.group(2)), palavras(fim.group(1)) if fim else st['turno']); continue
        if turno([l]): fecha(); st['turno'] = turno([l]); st['chave'] = None; continue
        t = l.split()
        if not t: continue
        if all(x.isdigit() for x in t):
            if st['letras']: fecha()
            st['nums'] += [int(x) for x in t]
        elif all(re.fullmatch(r'[A-E*]', x) for x in t): st['letras'] += t
    fecha()
    if ruins: LOG['cargo_ambiguo'] += len(ruins)
    return defin, ano, {k: {n: ('X' if v == '*' else v) for n, v in g.items()} for k, g in R.items() if k not in ruins}

TABELA = re.compile(r'^\s*Conte[úu]do\s*-\s*Tipo\s*\d', re.I | re.M)

def visuais(b):
    """Linhas como o olho le (palavras da mesma altura juntas): so assim se leem os gabaritos em colunas. -> [pagina][linha]"""
    import pymupdf
    d = pymupdf.open(stream=b, filetype='pdf'); R = []
    for p in d:
        L = []
        for w in sorted(p.get_text('words'), key=lambda w: (round(w[1]), w[0])):
            if L and abs(L[-1][0] - w[1]) < 3: L[-1][1].append(w[4])
            else: L.append([w[1], [w[4]]])
        R.append([' '.join(t) for _, t in L])
    d.close(); return R

def ler_tabela(vis):
    """Gabarito em colunas (PBH): titulo do cargo, linha 'Conteúdo - Tipo 1 Conteúdo - Tipo 2' e linhas 'n letra n letra'; 'Anulada' vira X.
    -> {(cargo, tipo, None): {n: letra}}; cargo cujas colunas se contradizem fica de fora."""
    R = {}; ruins = set(); L = [l.strip() for p in vis for l in p]; cargo = tipos = None
    for i, l in enumerate(L):
        if TABELA.match(l): tipos = [int(x) for x in re.findall(r'Tipo\s*(\d+)', l, re.I)]; cargo = palavras(L[i - 1]) if i else None; continue
        t = l.split()
        if not (cargo and tipos and len(t) == 2 * len(tipos) and all(x.isdigit() for x in t[::2]) and all(re.fullmatch(r'[A-E]|Anulada', x, re.I) for x in t[1::2])): continue
        for tp, n, v in zip(tipos, t[::2], t[1::2]):
            v = 'X' if v.lower() == 'anulada' else v.upper(); k = (cargo, tp, None)
            if R.setdefault(k, {}).setdefault(int(n), v) != v: ruins.add(k)
    if ruins: LOG['cargo_ambiguo'] += len(ruins)
    return {k: g for k, g in R.items() if k not in ruins}

def gabaritos_texto(txt, vis=None):
    """-> (definitivo?, ano, gabaritos) a partir do texto do PDF (e das linhas visuais, se for tabela em colunas)."""
    if vis is not None and TABELA.search(txt): return *cabecalho(txt), ler_tabela(vis)
    return ler_gabarito(txt)

def gabaritos(b):
    txt = '\n'.join(l for p in linhas_pdf(b) for l in p)
    return gabaritos_texto(txt, visuais(b) if TABELA.search(txt) else None)

# codigo do cargo, muitas vezes colado no nome: 'tecnologicocns001', 'arquivologiaa01', 'sistemasaj-asi'
CODIGO = re.compile(r'c[nq][smdf]\d[a-z0-9]{2,4}(?=$|[-_ ])|aj-[a-z]{3}$|(?:(?<=^)|(?<=[a-z]))[ajt]\d\d(?=$|[-_ ])', re.I)

def conj(s):
    s = re.sub(r'\bclasse (\w)\b', r'classe\1', s.replace('blocotematico', 'bloco').replace('bloco tematico', 'bloco'))
    return {x for x in s.split() if x not in VAZIAS and x not in ('tipo', 'prova', 'nivel', 'perfil', 'area', 'especialidade', 'cargo', 'manha', 'tarde')}

def do_turno(chaves, t): return [k for k in chaves if k[1] == 1 and not (k[2] and t and k[2] != t)]

def casar(arquivo, chaves, turno_caderno):
    """Chave do gabarito tipo 1 que corresponde ao arquivo, ou None se nenhuma ou mais de uma servir."""
    a = re.sub(r'\.pdf$', '', arquivo, flags=re.I); a = re.sub(r'[-_ ]*tipo[-_ ]*1.*$', '', a, flags=re.I)
    a = conj(' '.join(SIGLAS.get(x, x) for x in palavras(CODIGO.sub(' ', a)).split())); ks = do_turno(chaves, turno_caderno); notas = []
    for k in ks:
        c = conj(k[0])
        if not a or not c or not (a <= c or c <= a): continue
        # o arquivo diz mais que o cargo: se o que sobra lembra uma versao mais especifica do mesmo cargo, o gabarito certo e o dela
        sobra = {x[:5] for x in a - c}
        if any(c < conj(o[0]) and sobra & {x[:5] for x in conj(o[0]) - c} for o in ks): continue
        notas.append((len(a ^ c), k))
    notas.sort(key=lambda x: x[0])
    return notas[0][1] if notas and (len(notas) == 1 or notas[0][0] < notas[1][0]) else None

def casar_capa(capa, chaves, turno_caderno):
    """O mesmo pela capa do caderno (linhas antes de 'NÍVEL ...'): vale o cargo mais completo cujas palavras estejam todas la."""
    fim = next((i for i, l in enumerate(capa) if re.search(r'N[ÍI]VEL|TIPO\s*\d', l)), 12)
    a = conj(palavras(' '.join(capa[:fim]))); notas = sorted(((len(conj(k[0])), k) for k in do_turno(chaves, turno_caderno) if conj(k[0]) and conj(k[0]) <= a), key=lambda x: -x[0])
    return notas[0][1] if notas and (len(notas) == 1 or notas[0][0] > notas[1][0]) else None

def conflitos(provas):
    """A mesma questao em dois cadernos tem de ter a mesma resposta. -> {(base, base): quantas divergem}; divergencia denuncia gabarito trocado."""
    V = collections.defaultdict(list); R = collections.Counter()
    for p in provas:
        for q in p['q']: V[norm(q['enunciado'] + ' '.join(q['alternativas']))].append((p['base'], q['gabarito']))
    for l in V.values():
        for i, (a, x) in enumerate(l):
            for b, y in l[i + 1:]:
                if a != b and x != y and 'X' not in (x, y): R[(a, b)] += 1
    return dict(R)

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
    # cabecalho e rodape: linhas repetidas que ficam nas pontas da pagina. No meio, repeticao e conteudo ('(A) 12.', 'Está correto o que se afirma em')
    PONTA, alternativa = 6, re.compile(r'^\([A-E]\)')
    pg = [[l.strip() for l in p if l.strip()] for p in pg]; chave = lambda l: re.sub(r'\d+', '#', l)
    ponta = lambda p, i: (i < PONTA or i >= len(p) - PONTA) and not any(alternativa.match(x) for x in p[i:i + 2])   # nem o comando logo antes da (A)
    cont = collections.Counter(k for p in pg for k in {chave(l) for i, l in enumerate(p) if ponta(p, i)})
    rep = {k for k, v in cont.items() if v >= max(3, 0.4 * len(pg)) and k != '#'}
    L = [l for p in pg for i, l in enumerate(p) if not (ponta(p, i) and chave(l) in rep) and not re.match(r'^(P[áa]gina|Tipo)\b.*\d+\s*$', l)]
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

GAB = re.compile(r'gabarito|definitiv', re.I)
NAO_GAB = re.compile(r'recurso|sessao|comunicado|preliminar|resultado|resposta|isen[cç]|inscri|homolog|pcd|negro|heteroid|candidato|discursiv|titulo|pericia|convoc|edital|deficien', re.I)

def coletar(slug, out):
    r = pagina(slug)
    if not r: return
    nome, pdfs = r; print(slug, '|', nome, '|', len(pdfs), 'pdfs')
    G = {}; ano = None
    for p in pdfs:
        n = p.rsplit('/', 1)[1]
        if not GAB.search(n) or NAO_GAB.search(n): continue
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
        b = baixar(p)
        if not b: continue
        capa = [l for q in linhas_pdf(b)[:1] for l in q if l.strip()]; k = casar(n, G, turno(capa)) or casar_capa(capa, G, turno(capa))
        if not k: LOG['caderno_sem_gabarito'] += 1; print('  caderno sem gabarito:', n[:70]); continue
        if k in vistos: continue
        vistos.add(k)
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
