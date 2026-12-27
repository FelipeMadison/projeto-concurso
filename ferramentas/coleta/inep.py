"""Le as provas do Inep em PDF (Enade, ENEM e Revalida) com o gabarito oficial e separa as questoes.
  python -X utf8 -I inep.py <pares.json> <pasta dos PDFs> <saida.jsonl> [filtro do ano]
Usa a leitura de pagina de cebraspe.py. So entra questao que aparece no gabarito com letra (ou anulada)."""
import sys, os, re, json, hashlib, collections, multiprocessing as mp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf, cebraspe as C
pymupdf.TOOLS.mupdf_display_errors(False); pymupdf.TOOLS.set_subset_fontnames(True)

# ---------- letras: em varias provas a fonte Calibri vem com o numero do desenho no lugar da letra ----------
FONTES = {}; FAMILIAS = {'Calibri': ('calibri.ttf', 'calibrib.ttf', 'calibrii.ttf', 'calibriz.ttf'), 'Arial': ('arial.ttf', 'arialbd.ttf', 'ariali.ttf', 'arialbi.ttf'), 'TimesNewRoman': ('times.ttf', 'timesbd.ttf', 'timesi.ttf', 'timesbi.ttf')}
def tabela(nome):
    fam = next((f for f in FAMILIAS if f in nome), 'Calibri'); arq = FAMILIAS[fam][('Bold' in nome) + 2 * ('Italic' in nome or 'Oblique' in nome)]
    if arq not in FONTES:
        from fontTools.ttLib import TTFont
        f = TTFont(os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts', arq)); g = {}
        for u, n in sorted(f.getBestCmap().items(), reverse=True): g[f.getGlyphID(n)] = chr(u)
        for t in f['GSUB'].table.LookupList.Lookup if 'GSUB' in f else []:   # ligaduras: ti, tt, fi...
            for s in t.SubTable:
                s = getattr(s, 'ExtSubTable', s)
                for a, l in (getattr(s, 'ligatures', None) or {}).items():
                    for x in l:
                        p = [g.get(f.getGlyphID(c)) for c in [a] + x.Component]
                        if all(p): g.setdefault(f.getGlyphID(x.LigGlyph), ''.join(p))
        FONTES[arq] = g
    return FONTES[arq]
def trocadas(doc):
    """Fontes do documento em que a maior parte das letras chega sem significado."""
    t = collections.Counter(); e = collections.Counter()
    for pg in doc:
        for b in pg.get_text('dict', flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_PRESERVE_LIGATURES)['blocks']:
            for l in b.get('lines', []):
                for s in l['spans']:
                    if any(f in s['font'] for f in FAMILIAS): t[s['font']] += len(s['text']); e[s['font']] += s['text'].count('\ufffd')
    return {f for f in t if e[f] > .6 * t[f]}
_pedacos = C.pedacos; RUINS = set()
PARTIDAS = False
def partidas(doc): return len(re.findall(r'\b(?:\w*(?:afi|refl|identifi|signifi|especifi)|parti) [a-zç]+', ' '.join(p.get_text() for p in doc))) > 4
def colados(pg):
    """2011 e 2021 a 2023: um espaco falso, por cima da letra anterior, parte 'afi rmacao'. Tira so esse espaco."""
    r = []
    for b in pg.get_text('rawdict', flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_PRESERVE_LIGATURES)['blocks']:
        for l in b.get('lines', []):
            if abs(l['dir'][0]) < .99: continue
            fim = -1e9
            for s in l['spans']:
                t = ''
                for c in s['chars']:
                    if c['c'] == ' ' and c['bbox'][0] < fim - .06 * s['size']: continue
                    t += c['c']; fim = max(fim, c['bbox'][2]) if c['c'] != ' ' else fim
                if t.strip(): r.append((s['bbox'][0], s['chars'][0]['origin'][1], s['bbox'][2], s['size'], t, s['bbox'][1], s['bbox'][3]))
    return r
def pedacos(pg):
    if not RUINS: return colados(pg) if PARTIDAS else _pedacos(pg)
    r = []
    for b in pg.get_text('dict', flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_PRESERVE_LIGATURES | pymupdf.TEXT_CID_FOR_UNKNOWN_UNICODE)['blocks']:
        for l in b.get('lines', []):
            if abs(l['dir'][0]) < .99: continue
            for s in l['spans']:
                t = s['text']
                if s['font'] in RUINS: g = tabela(s['font']); t = ''.join(g.get(ord(c), '\ufffd') for c in t).replace('Ě', '')   # sinal de largura zero depois de espaco e virgula
                if t.strip(): r.append((s['bbox'][0], s['origin'][1], s['bbox'][2], s['size'], t, s['bbox'][1], s['bbox'][3]))
    return r
C.pedacos = pedacos

# ---------- gabarito ----------
def gabarito(doc):
    global RUINS
    RUINS = trocadas(doc); t = ' '.join(' '.join(' '.join(x[4] for x in pedacos(p)).split()) for p in doc) if RUINS else ' '.join(' '.join(p.get_text().split()) for p in doc); letra = r'(ANULAD[AO]|Anulad[ao]|[A-E])(?![\wÀ-ú])'
    t = re.sub(r'(?i)questão discursiva \d+ \*+', ' ', t); l = re.findall(r'QUEST[ÃA]O (\d{1,3}) ' + letra, t)
    if len(l) < 5:   # grade: uma linha de numeros e, embaixo, uma de letras
        l = []
        for ns, ls in re.findall(r'Questão((?: \d{1,3}){5,}) Gabarito((?: (?:[A-E]|-|\*|Anulada))+)', t):
            ns = ns.split(); ls = ls.split()
            if len(ns) == len(ls): l += [(n, 'X' if len(r) > 1 or r in '-*' else r) for n, r in zip(ns, ls)]
    if len(l) < 5:   # grade sem rotulo: uma fileira de numeros seguidos e a mesma quantidade de letras
        l = []
        for ns, ls in re.findall(r'(?<![\d.])((?:\d{1,3} ){2,})((?:(?:ANULAD[AO]|Anulad[ao]|[A-E*])(?![\wÀ-ú]) ?){2,})', t):
            ns = [int(n) for n in ns.split()]; ls = ls.split()
            if ns == list(range(ns[0], ns[0] + len(ns))) and len(ns) == len(ls): l += [(n, 'X' if len(r) > 1 or r == '*' else r) for n, r in zip(ns, ls)]
    if len(l) < 5: l = re.findall(r'(?<![\d.])(\d{1,3})\s*[-–.:]?\s*' + letra, t)
    g = {}; corte = 999
    for n, r in l:
        n = int(n); r = 'X' if len(r) > 1 else r
        if not 0 < n <= 200: continue
        if g.get(n, r) != r: corte = min(corte, n)
        g.setdefault(n, r)
    if corte < 999: g = {n: r for n, r in g.items() if n < corte}   # habilitacoes com numeros repetidos: vale so a parte comum
    if g and len(g) < .7 * (max(g) - min(g) + 1): return {}   # numeros salteados: a leitura ligou letra a numero errado
    return g if corte == 999 or len(g) >= 15 else {}

# ---------- questoes ----------
CAB = re.compile(r'^\W{0,3}Q\s*U\s*E\s*S\s*T\s*[ÃA]\s*O\s*(?:N[ºO°.]*\s*)?(\d{1,3})\b(.*)$'); DISC = re.compile(r'^\W{0,3}(QUEST[ÃA]O\s+DISCURSIVA|PADRÃO DE RESPOSTA|QUESTION[ÁA]RIO DE PERCEP|QUEST[ÕO]ES\s+DISCURSIVAS|PERCEP[ÇC][ÃA]O (SOBRE|DA))')
FAIXA = re.compile(r'^(VALIDINEP\S*$|\W*(ENEM\s*20\d\d\W*)+$|COMPONENTE ESPEC|FORMA[ÇC][ÃA]O GERAL|N[ÚU]CLEO DE CONTE|\*?R\d{6,}\*?$|\*[A-Z0-9]{6,}\*$|ENADE\s*[-–]?\s*20\d\d|EXAME NACIONAL DE|(ÁREA|AREA) LIVRE|RASCUNHO|(MINIST[ÉE]RIO|SINAES)\b|LC\s*-\s*\d|CN\s*-\s*\d|CH\s*-\s*\d|MT\s*-\s*\d|\d{1,2}$|20\d\d$)')
_OCR = None
def ler_ocr(doc):
    """Fallback OCR (RapidOCR) para PDFs sem camada de texto (ex.: Enade 2009 vetorizado/escaneado).
    Le apenas a margem esquerda (onde ficam os titulos QUESTAO NN) para localizar cortes com alta velocidade;
    cada questao e marcada como figura/recorte para exibicao nitida da pagina original."""
    global _OCR
    try:
        if _OCR is None:
            from rapidocr_onnxruntime import RapidOCR
            _OCR = RapidOCR(det_limit_side_len=736)
    except ImportError:
        return []
    todas = []
    for pgi, pg in enumerate(doc):
        if pgi == 0: continue  # capa
        W, H = pg.rect.width, pg.rect.height
        scale = 1.0
        clip = pymupdf.Rect(0, 25, min(W, 220), H - 25)
        pix = pg.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=clip, colorspace=pymupdf.csGRAY)
        res, _ = _OCR(pix.tobytes('png'), use_cls=False)
        if not res: continue
        linhas_pg = []
        for box, txt, _ in res:
            txt = ' '.join((txt or '').split()).strip()
            if not txt: continue
            xs = [p[0] / scale for p in box]; ys = [p[1] / scale + 25 for p in box]
            x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
            linhas_pg.append(dict(x=x0, y=y1, x2=W - 25, t=txt, a=y0, b=y1, s=10.0, ruim=True, s0=10.0, xs=[x0], pg=pgi, m=25.0, novo=False, c0=0.0, c1=W, risco=True, gap=12.0, mg=12.0))
        linhas_pg.sort(key=lambda l: (round(l['a'] / 8), l['x']))
        if linhas_pg:
            linhas_pg[0]['novo'] = True
            # Garante que o recorte cubra ate a base da pagina caso a ultima questao da pagina tenha texto/figura abaixo do titulo
            linhas_pg.append(dict(x=25.0, y=H - 35, x2=W - 25, t='(recorte da página)', a=H - 45, b=H - 35, s=10.0, ruim=True, s0=10.0, xs=[25.0], pg=pgi, m=25.0, novo=False, c0=0.0, c1=W, risco=True, gap=12.0, mg=12.0))
        todas.extend(linhas_pg)
    for k, l in enumerate(todas): l['ord'] = k
    return todas
def cabecas(ls, g):
    """Onde comeca cada questao: {indice da linha: numero}."""
    a = {}
    for i, l in enumerate(ls):
        m = CAB.match(l['t'].upper()) if l['t'] else None
        if m and len(m[2]) < 40 and not re.search(r'[a-zà-ú]{3}', l['t'][m.end(1):] if len(l['t']) >= m.end(1) else ''): a[i] = int(m[1])
    if len(set(a.values()) & set(g)) >= .6 * len(g): return a
    # 2004: o titulo usa uma fonte propria, sem letras; as questoes estao em ordem
    k = [i for i, l in enumerate(ls) if re.match(r'^nrVpq', l['t'])]
    if len(k) >= max(g): return {i: j + 1 for j, i in enumerate(k)}
    # 2005: o numero vem sozinho, dentro de uma caixa (tolera saltos quando um numero nao tem camada de texto)
    a = {}; esp = min(g); max_g = max(g)
    for i, l in enumerate(ls):
        m = re.match(r'^(\d{1,2})(?:\.(?:\s|$)|$)', l['t']) if l['t'] else None
        if not m: continue
        n = int(m[1])
        if esp <= n <= min(esp + 6, max_g) and l['x'] < l['m'] + 35 and any(re.match(r'^\(?A\)?(\s|$)', z['t']) for z in ls[i:i + 90]):
            a[i] = n; esp = n + 1; l['t'] = re.sub(r'^\d+\.?\s*', '', l['t'])
    if len(set(a.values()) & set(g)) >= .6 * len(g): return a
    # 2007 (ex.: prova.FG.pdf): numeros das questoes desenhados como vetor/imagem; localiza pelos blocos de alternativas (A)..(E)
    ult = 'E' if 'E' in g.values() else 'D'; gs = sorted(g)
    blocos_alt = []; pos = 0
    while pos < len(ls):
        if ls[pos]['t'] and re.match(r'^\(A\)(\s|$)', ls[pos]['t']):
            fim_a = next((j for j in range(pos + 1, min(len(ls), pos + 60)) if ls[j]['t'] and re.match(rf'^\({ult}\)(\s|$)', ls[j]['t'])), None)
            if fim_a is not None:
                blocos_alt.append((pos, fim_a)); pos = fim_a + 1; continue
        pos += 1
    if len(blocos_alt) >= max(3, int(.6 * len(gs))):
        a = {}; prev_fim = next((i for i, l in enumerate(ls) if l['pg'] >= 1 and l['t'] and not FAIXA.match(l['t'].upper()) and 'INSTRU' not in l['t'].upper()), 0)
        for idx_q, (ini_a, fim_a) in enumerate(blocos_alt[:len(gs)]):
            inicio = prev_fim
            while inicio < ini_a and not ls[inicio]['t']: inicio += 1
            a[inicio] = gs[idx_q]
            prev_fim = min(fim_a + 2, len(ls) - 1)
        if len(set(a.values()) & set(g)) >= .6 * len(g): return a
    return {}
def areas(ls):
    """A questao ocupa um trecho seguido de cada coluna: um recorte por coluna de cada pagina."""
    r = {}
    for l in ls:
        k = (l['pg'], l['c0']); x = min(l['m'], l['x']) - 4; x2 = min(l['c1'] + 4, max(l['x2'] + 3, l['m'] + 100)); u = r.get(k); r[k] = [x, l['a'], x2, l['b']] if not u else [min(u[0], x), min(u[1], l['a']), max(u[2], x2), max(u[3], l['b'])]
    return [[p, round(max(0, a), 1), round(b - 1.5, 1), round(c, 1), round(d + 2, 1)] for (p, _), (a, b, c, d) in r.items()]
ALT = lambda L: re.compile(rf'^\(?{L}\)?(?=\s|$)[\s.–-]*')
def limpar(ls, doc):
    """2010 grava o espaco como '='; o rodape traz o nome do curso com o numero da pagina."""
    igual = sum(len(re.findall(r'(?<!\S)=(?=[^\W\d])', l['t'])) for l in ls) > 40; r = []
    borda = lambda l: l['b'] > doc[l['pg']].rect.height - 70 or l['a'] < 60
    sem = lambda l: re.sub(r'[\d\s]+', ' ', l['t']).strip().upper(); vezes = collections.defaultdict(set)
    for l in ls:
        if l['t'] and borda(l): vezes[sem(l)].add(l['pg'])
    for l in ls:
        if l['t'] and borda(l) and 'QUEST' not in l['t'].upper() and not re.match(r'^\(?[A-E]\)?(\s|$)', l['t']) and (re.fullmatch(r'\d{1,3}', l['t'].strip()) and l['b'] > doc[l['pg']].rect.height - 70 or len(sem(l)) > 3 and len(vezes[sem(l)]) >= 3): continue
        l['t'] = re.sub(r'\w{0,8}(?:(?:ENADE|ENEM|VALIDINEP)\s?20\d\d){2,}\w*|^\s*\d{1,3}\.\s*ITEM\s+\d+\s*[-–]\s*V\.\s*\d+', '', l['t']).strip() if l['t'] else ''
        if re.fullmatch(r'[_\s]+|[-–]\s*\d{1,3}\s*[-–]|\*[A-Z0-9*]{6,}\*(\s*\d{1,3})?|(LOGO|\d{1,3})\s*\*[A-Z0-9*]{6,}\*', l['t'] or '-'): continue
        if not l['t'] and not (l['ruim'] and l['risco']): continue
        if igual: l['t'] = re.sub(r'(?<=[a-zà-ÿ.:;,)])=(?=[^\W\d])', ' ', l['t']); l['t'] = re.sub(r'(?<!\S)=(?=\S)', '', re.sub(r'^(\(?[A-E]\)?)=', r'\1 ', l['t']))
        if l['t'] and 'QUEST' not in l['t'].upper() and (l['b'] > doc[l['pg']].rect.height - 70 or l['a'] < 60) and re.fullmatch(r'(\d{1,2}\s+)?[A-ZÀ-Ú][A-ZÀ-Ú ,()/–-]{3,70}(\s+\d{1,2}|\s[A-Z])?', l['t'].strip()) and (re.match(r'\d', l['t']) or re.search(r'(\d|\s[A-Z])$', l['t'].strip())): continue
        r.append(l)
    return r
BOA = re.compile(r'[\sa-zA-ZÀ-ÿ0-9.,;:()?!%/\'"“”‘’–—-]')
def ilegivel(t): return len(t) > 20 and sum(not BOA.match(c) for c in t) > .12 * len(t)
def em_coluna(ls, letras):
    """Alternativas recuadas: as letras em ordem, todas na mesma coluna."""
    for a in range(len(ls) - 1, -1, -1):
        if not ALT('A').match(ls[a]['t']): continue
        idx = {'A': a}; k = a
        for L in letras[1:]:
            k = next((i for i in range(k + 1, len(ls)) if ALT(L).match(ls[i]['t']) and (abs(ls[i]['x'] - ls[a]['x']) < 8 or ls[i]['pg'] != ls[a]['pg'] or ls[i]['c0'] != ls[a]['c0'])), None)
            if k is None: break
            idx[L] = k
        if len(idx) == len(letras): return idx
    return {}
def em_linha(ls, letras):
    """(A) I (B) II (C) III na mesma linha: separa em uma linha por alternativa."""
    r = []
    for l in ls:
        p = [m.start() for m in re.finditer(r'(?<!\S)\(?[A-E]\)(?=\s)', l['t'])] if l['t'] else []
        if len(p) < 2: r.append(l); continue
        p = ([0] if p[0] > 0 else []) + p + [len(l['t'])]; r += [{**l, 't': l['t'][a:b].strip()} for a, b in zip(p, p[1:]) if l['t'][a:b].strip()]
    return r
def um(z):
    global RUINS, PARTIDAS
    x, pasta = z; f = lambda u: os.path.join(pasta, hashlib.md5(u.encode()).hexdigest() + '.pdf')
    try:
        g = gabarito(pymupdf.open(f(x['g'])))
        if x['e'] == 'enem': g = {n: r for n, r in g.items() if n > 5}   # 1 a 5: ingles e espanhol dividem os mesmos numeros
        if len(g) < 5: return dict(erro='gabarito', p=x)
        doc = pymupdf.open(f(x['p'])); RUINS = trocadas(doc); PARTIDAS = partidas(doc); ls = limpar(C.ler_prova(doc), doc)
        if not any(l['t'] for l in ls): ls = limpar(ler_ocr(doc), doc)
        cab = cabecas(ls, g)
        if not cab: return dict(erro='cabecas', p=x)
        blocos = []; atual = None; solto = []; fim = 0
        for i, l in enumerate(ls):
            if i in cab: atual = dict(n=cab[i], ls=[l] if l['t'] and not CAB.match(l['t'].upper()) and not l['t'].startswith('nrVpq') else [], antes=solto); solto = []; blocos.append(atual); continue
            if l['t'] and DISC.match(l['t'].upper()): atual = None; solto = []; continue
            if l['t'] and FAIXA.match(l['t'].upper()) and (sum(c.isupper() for c in l['t']) > .5 * sum(c.isalpha() for c in l['t']) or l['a'] < 45 or l['b'] > doc[l['pg']].rect.height - 50) and (l['a'] < 75 or l['b'] > doc[l['pg']].rect.height - 60 or not l['t'].isdigit()): continue
            (atual['ls'] if atual else solto).append(l)
        letras = 'ABCDE' if 'E' in g.values() else 'ABCD'; q = []; visto = set(); grupo = None
        for b in blocos:
            n = b['n']; ant = [l for l in b['antes'] if l['t']]; ls2 = b['ls']
            m = re.search(r'(?:questões|itens)\s+(?:de\s+)?(?:n[ºo.]*\s*)?(\d{1,2})\s*(e|a|à)\s*(\d{1,2})', C.texto(ant)[:4000], re.I) if ant else None
            if m: grupo = (int(m[1]), int(m[3]), b['antes'])
            if n not in g or n in visto: continue
            idx = {}; lim = len(ls2)
            for L in reversed(letras):
                k = next((i for i in range(lim - 1, -1, -1) if ALT(L).match(ls2[i]['t']) and ls2[i]['x'] < ls2[i]['m'] + 32), None)
                if k is None: break
                idx[L] = lim = k
            if len(idx) < len(letras): idx = em_coluna(ls2, letras)
            if len(idx) < len(letras):
                z = em_linha(ls2, letras); i2 = em_coluna(z, letras)
                if len(i2) < len(letras): i2 = em_coluna([{**l, 'x': 0} for l in z], letras) if len(z) > len(ls2) else {}
                if i2: ls2, idx = z, i2
            if len(idx) == len(letras):   # texto comum das proximas questoes fica depois da ultima alternativa
                u = idx[letras[-1]]; corta = None
                for i in range(u + 1, len(ls2)):
                    if re.search(r'(quest(ão|ões)|itens)\s+(de\s+)?\d{1,2}\s*(e|a|à)\s*\d{1,2}', ls2[i]['t'], re.I) or ls2[i]['t'] and ls2[i]['gap'] > 2.6 * ls2[i]['mg'] and not ls2[i]['novo']: corta = i; break
                if corta:
                    resto = ls2[corta:]; ls2 = ls2[:corta]; m = re.search(r'(?:questões|itens)\s+(?:de\s+)?(\d{1,2})\s*(?:e|a|à)\s*(\d{1,2})', C.texto(resto), re.I)
                    if m: grupo = (int(m[1]), int(m[2]), resto)
            visto.add(n); usa = grupo[2] if grupo and grupo[0] <= n <= grupo[1] else None
            if len(idx) == len(letras):
                c = [idx[L] for L in letras] + [len(ls2)]; alt = [C.texto([{**t[0], 't': ALT(L).sub('', t[0]['t'])}] + t[1:]) for L, t in ((L, ls2[c[i]:c[i + 1]]) for i, L in enumerate(letras))]; en = ls2[:c[0]]
            else: alt = []; en = ls2
            t = C.texto(en); todas = (usa or []) + ls2; junto = t + ' '.join(alt) + (C.texto(usa) if usa else '')
            por = [k for k, v in (('ruim', not alt or any(not a for a in alt)), ('linha', any(l['ruim'] and l['t'] for l in todas)), ('risco', any(l['risco'] for l in todas)), ('pede', bool(C.PEDE_IMAGEM.search(junto)))) if v]
            if ilegivel(junto): t = f'Questão {n}: o texto está na imagem.'; alt = []; usa_t = None; por = ['ruim'] + [k for k in por if k != 'ruim']
            else: usa_t = C.texto(usa) if usa else None
            ar = [a for p in (usa or [], ls2) for a in areas(p)]
            if len(t) < 25 or len(junto) > 24000 or not ar or len(ar) > 14: continue
            q.append(dict(n=n, enunciado=t, apoio=usa_t, alternativas=alt, ce=False, gabarito=g[n], figura=bool(por), porque=por, areas=ar, comentario=None, titulo=None))
        ult = collections.Counter(y['alternativas'][-1].rsplit('\n', 1)[1] for y in q if y['alternativas'] and '\n' in y['alternativas'][-1])
        for y in q:   # restos de rodape grudados na ultima alternativa
            while y['alternativas'] and '\n' in y['alternativas'][-1]:
                c, u = y['alternativas'][-1].rsplit('\n', 1)
                if not (ult[u] >= 3 and len(u) < 60 or re.fullmatch(r'\d{1,2}|(20\d\d\s*)+|LOGO|PRIMEIRA EDIÇÃO|[A-ZÀ-Ú ]+\*[A-Z0-9*]+\*|R ?A ?S ?C ?U ?N ?H ?O', u.strip())): break
                y['alternativas'][-1] = c
        return dict(p=x, alt=letras, total=len(g), q=q, trocou=sorted(RUINS))
    except Exception as e: return dict(erro=f'{type(e).__name__}: {e}'[:120], p=x)
if __name__ == '__main__':
    P = json.load(open(sys.argv[1], encoding='utf-8')); pasta = sys.argv[2]; f = lambda u: bool(u) and os.path.exists(os.path.join(pasta, hashlib.md5(u.encode()).hexdigest() + '.pdf'))
    P = [p for p in P if f(p['p']) and f(p['g']) and (len(sys.argv) < 5 or str(p['a']) in sys.argv[4].split(','))]; por = collections.defaultdict(lambda: [0, 0, 0, 0]); er = collections.Counter()
    with mp.Pool(4) as pool, open(sys.argv[3], 'w', encoding='utf-8') as s:
        for r in pool.imap(um, [(p, pasta) for p in P], 2):
            s.write(json.dumps(r, ensure_ascii=False) + '\n'); k = por[r['p']['e'], r['p']['a']]; k[0] += 1
            if 'erro' in r: er[r['erro'][:50], r['p']['a']] += 1
            else: k[1] += r['total']; k[2] += len(r['q']); k[3] += sum('ruim' in x['porque'] for x in r['q'])
    print({k: v for k, v in sorted(por.items())}); print(er, sum(v[2] for v in por.values()))
