"""Le provas objetivas do Cebraspe em PDF e o gabarito definitivo, e separa as questoes.

  python -I cebraspe.py <pares.json> <pasta dos PDFs> <saida.jsonl> [quantas] [--imagens]

Cada linha da saida e uma prova. O que o texto nao representa bem (formula, figura, sublinhado, numero de linha)
fica marcado em `figura`, com as regioes da pagina em `areas`, para virar recorte.
"""
import collections, json, multiprocessing as mp, os, re, sys, unicodedata, warnings
warnings.filterwarnings('ignore')
import pymupdf
pymupdf.TOOLS.mupdf_display_errors(False)

SOBE = str.maketrans('0123456789+-−=()nao', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿªº'); DESCE = str.maketrans('0123456789+-−=()', '₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎')
CABECA = re.compile(r'^(\|\|.*|\d{10,}\s*|(CESPE|CEBRASPE|Cebraspe|CESPE\s*\|\s*CEBRASPE)\b.*(Edital|Aplica|20\d\d).*|.*\bEdital:\s*20\d\d|\d{1,3}|Espaço livre.*|RASCUNHO.*)$')
SECAO = re.compile(r'^[-–—\s]*(PROVAS?\s+OBJETIVAS?|CONHECIMENTOS?\s+(B[ÁA]SICOS|GERAIS|ESPEC[ÍI]FICOS|COMPLEMENTARES)|GRUPO\s+[IVX\d]+|BLOCO\s+[IVX\d]+|PROVA\s+OBJETIVA.*)[^a-z]*$')
PEDE_IMAGEM = re.compile(r'sublinhad|negrito|itálico|destacad[oa]s? (no|na|em)|\blinhas?\s+(de\s+)?\d|\(\s*[lLℓR]\.?\s*\d|\bR\.\s?\d|[ℓ]\.|\bfigura\b|\bgráfico\b|\btabela\b|\bquadro (a seguir|acima|abaixo|apresentad|precedente|anterior)|\bmapa\b|\bcharge\b|\btirinha\b|\bdiagrama\b|\bimagem\b', re.I)
CAPA = re.compile(r'[Ff]olha de [Rr]espostas|campo designado com o código|caderno de provas?|fiscal de sala|marcação de ambos os campos', re.I)
TITULO = re.compile(r'^(NOÇÕES|LÍNGUA|PORTUGUÊS|DIREITO|LEGISLAÇÃO|CONTABILIDADE|ADMINISTRAÇÃO|INFORMÁTICA|MATEMÁTICA|RACIOCÍNIO|ECONOMIA|ESTATÍSTICA|AUDITORIA|ATUALIDADES|ARQUIVOLOGIA|FINANÇAS|ÉTICA|HISTÓRIA|GEOGRAFIA|CONTROLE|PROCESSO|CRIMINOLOGIA|MEDICINA|TECNOLOGIA|GESTÃO|FÍSICA|QUÍMICA|BIOLOGIA|ENGENHARIA|SAÚDE|EDUCAÇÃO|DIREITOS|CIÊNCIA|ORÇAMENTO|TEORIA|POLÍTICAS?|REDAÇÃO|ESTATUTO|LEIS?|SEGURANÇA|REALIDADE|CONHECIMENTOS|FUNDAMENTOS|DIDÁTICA|BANCO|REDES)\b[^a-z.;:?!]{0,70}$')
REMETE = re.compile(r'\b(texto|situação|situações|caso|informações|dados|fragmento|trecho|figura|tabela|gráfico|código|cenário|proposiç\w+|hipótese|considerando[- ]se?|quadro|algoritmo|comando|script|argumento|excerto|contexto)\b', re.I)

def pedacos(pg):
    """Pedacos de texto com posicao, tamanho e sinal de formula."""
    r = []
    for b in pg.get_text('dict', flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_PRESERVE_LIGATURES)['blocks']:
        for l in b.get('lines', []):
            if abs(l['dir'][0]) < .99: continue
            for s in l['spans']:
                if s['text'].strip(): r.append((s['bbox'][0], s['origin'][1], s['bbox'][2], s['size'], s['text'], s['bbox'][1], s['bbox'][3]))
    return r

def linhas(ps):
    """Junta os pedacos de mesma altura numa linha: x, y, x2, texto, topo, base, ruim, vao (distancia entre a 1a e a 2a palavra)."""
    ps = sorted(ps, key=lambda p: -p[3]); ls = []
    for p in ps:
        for l in ls:
            t = l['t']
            if min(p[6], l['b']) - max(p[5], l['tp']) > .5 * (p[6] - p[5]) and abs(p[1] - l['y']) < .62 * l['s']: l['p'].append(p); break
        else: ls.append(dict(y=p[1], s=p[3], tp=p[5], b=p[6], p=[p], t=None))
    r = []
    for l in ls:
        l['p'].sort(key=lambda p: p[0]); t = ''; ruim = False; fim = None; vao = 0; prim = True
        for p in l['p']:
            s = p[4]; dy = l['y'] - p[1]
            if p[3] < .82 * l['s'] and abs(dy) > .8 and s.strip():
                n = s.strip(); m = SOBE if dy > 0 else DESCE; v = n.translate(m)
                if len(n) <= 5 and all(a != b for a, b in zip(n, v)): s = v
                else: ruim = True
            elif abs(dy) > 1.6 and p[3] > .6 * l['s']: ruim = True
            if fim is not None:
                g = p[0] - fim
                if g > .18 * l['s'] and not t.endswith(' ') and not s.startswith(' '): t += ' '
                if prim and t.strip(): vao = p[0] - l['p'][0][0]; prim = False
            t += s; fim = p[2]
        if re.search('[\ue000-\uf8ff\ufffd\x00-\x08]', t): ruim = True
        t = re.sub(r'[ \t\u00a0]+', ' ', re.sub(r'!FimDoTexto!|<[A-Z][A-Z0-9_]{9,}>|\b\d{5,}_\d\d[A-Z]\d{5,}\b', '', t)).strip()
        if not t: continue
        r.append(dict(x=l['p'][0][0], y=l['y'], x2=max(p[2] for p in l['p']), t=t, a=min(p[5] for p in l['p']), b=max(p[6] for p in l['p']), s=l['s'], ruim=ruim, s0=l['p'][0][3], xs=[p[0] for p in l['p'] if p[4].strip()]))
    return sorted(r, key=lambda l: l['y'])

def chave_traco(q): return tuple(round(v / 3) for v in (q.x0, q.y0, q.x1, q.y1))
def molduras(doc):
    """Tracos no mesmo lugar em muitas paginas sao enfeite (faixa, nome do curso, numero), nao figura."""
    c = collections.Counter(k for pg in doc for k in {chave_traco(d['rect']) for d in pg.get_drawings() if d['rect'].y1 < 70 or d['rect'].y0 > pg.rect.height - 75}); return {k for k, n in c.items() if n >= max(3, .2 * len(doc))}
def ler_prova(doc, uma=False):
    """Linhas de todas as paginas na ordem de leitura, coluna por coluna. `uma`: a pagina tem uma coluna so."""
    todas = []; moldura = molduras(doc)
    for n, pg in enumerate(doc):
        W, H = pg.rect.width, pg.rect.height; meio = W / 2; ps = [p for p in pedacos(pg) if 20 < p[1] < H - 22]
        larga = linhas(ps); capa = [l['y'] for l in larga if CAPA.search(l['t'])]
        if capa: # instrucoes da capa: ocupam a largura toda e terminam no titulo da secao
            corte = max(capa); tit = [l['y'] for l in larga if SECAO.match(l['t']) and corte < l['y'] < corte + 110]; seg = [l for l in larga if l['y'] > corte]
            if tit: corte = max(tit)
            else:
                for l in seg:
                    if l['y'] - corte > 14.5: break
                    corte = l['y']
            ps = [p for p in ps if p[1] > corte + 1]; larga = linhas(ps)
        cruza = [l for l in larga if any(p[0] < meio - 25 and p[2] > meio + 25 for p in ps if abs(p[1] - l['y']) < 1)]
        riscos = []
        faixas = [y for y, k in collections.Counter(round(d['rect'].y0) for d in pg.get_drawings() if d['rect'].height < 9 and d['rect'].width < 9).items() if k >= 20]   # fileira de quadradinhos: faixa de 'area livre'
        for q in (r for d in pg.get_drawings() for r in ([pymupdf.Rect(i[1], i[2]).normalize() for i in d['items']] if d['type'] == 's' and len(d['items']) <= 3 and all(i[0] == 'l' for i in d['items']) else [d['rect']])):   # ate tres retas soltas: divisorias da pagina, cada uma por si
            if q.width < 1.5 and q.height > 60: continue
            if q.y0 < 45 and q.width > 200: continue
            if q.height < 5 and q.width > .36 * W: continue
            if q.is_empty and q.width < 3 and q.height < 3: continue
            if q.width > .8 * W and q.height > .7 * H: continue   # fundo ou moldura em volta da pagina inteira
            if chave_traco(q) in moldura: continue
            if q.height < 9 and any(abs(q.y0 - y) < 10 for y in faixas): continue
            riscos.append((q.x0, q.y0, q.x1, q.y1))
        for im in pg.get_image_info():
            x0, y0, x1, y1 = im['bbox']
            if y0 > 40 and x1 - x0 > 6 and y1 - y0 > 6: riscos.append((x0, y0, x1, y1))
        enfeite = [(l['x'], l['y']) for l in larga for _ in [0] if re.search(r'^QUESTÃO\s+\d{1,3}\b|\bQUESTÃO\s+\d{1,3}$', l['t'].upper())] # faixa e logotipo ao lado de "Questao 12"
        riscos = [r for r in riscos if not any(r[1] > y - 26 and r[3] < y + 20 for _, y in enfeite) and r[1] < H - 42 and not (r[3] < 53 and r[3] - r[1] < 5)]
        cols = [(0, W, ps)] if uma or len(cruza) > .4 * max(1, len(larga)) else [(0, meio, [p for p in ps if p[0] < meio - 3]), (meio, W, [p for p in ps if p[0] >= meio - 3])]
        for c0, c1, q in cols:
            ls = [l for l in linhas(q) if not (CABECA.match(l['t']) and (l['y'] < 48 or l['y'] > H - 45 or not re.fullmatch(r'\d{1,3}', l['t'])))]
            if not ls: continue
            xs = sorted(round(l['x']) for l in ls); marg = min((x for x in set(xs) if xs.count(x) >= max(2, .06 * len(xs))), default=xs[0])
            vaos = sorted(b['y'] - a['y'] for a, b in zip(ls, ls[1:]) if 8 < b['y'] - a['y'] < 24); mg = vaos[len(vaos) // 3] if vaos else 12.4
            for k, l in enumerate(ls):
                l.update(mg=mg, pg=n, m=marg, novo=k == 0, c0=c0, c1=c1, risco=any(r[0] < c1 - 4 and r[2] > c0 + 4 and r[3] > l['a'] - 3 and r[1] < l['b'] + 3 for r in riscos)); l['gap'] = 0 if k == 0 else l['y'] - ls[k - 1]['y']
            soltos = [r for r in riscos if c0 - 4 <= r[0] < c1 and not any(r[3] > l['a'] - 3 and r[1] < l['b'] + 3 for l in ls)]
            for r in soltos: # figura sem texto por cima: entra como linha vazia, no lugar certo
                l = dict(x=r[0], y=r[3], x2=r[2], t='', a=r[1], b=r[3], s=10, ruim=True, s0=10, xs=[r[0]], pg=n, m=marg, novo=False, c0=c0, c1=c1, risco=True, gap=0, mg=mg); ls.append(l)
            todas += sorted(ls, key=lambda l: l['y'])
    for k, l in enumerate(todas): l['ord'] = k
    return todas

def gabarito(doc):
    g = {}
    for pg in doc:
        w = [(x[0], x[1], x[2], x[3], x[4]) for x in pg.get_text('words')]; nums = [x for x in w if re.fullmatch(r'\d{1,3}', x[4])]; let = [x for x in w if re.fullmatch('[A-EX]', x[4])]
        for x in nums:
            n = int(x[4]); cx = (x[0] + x[2]) / 2
            if not n: continue
            ab = [l for l in let if abs((l[0] + l[2]) / 2 - cx) < 9 and 0 < l[1] - x[1] < 32]
            if ab:
                l = min(ab, key=lambda l: l[1])[4]
                if n in g and g[n] != l: return {}   # duas respostas para o mesmo numero: arquivo com mais de um caderno
                g[n] = l
    return g

def texto(ls):
    """Refaz os paragrafos: linha nova so quando ha recuo ou espaco maior."""
    s = ''; ant = None
    for l in ls:
        if not l['t']: continue
        if ant is None: s = l['t']
        else:
            quebra = (not l['novo'] and l['gap'] > 1.32 * l['mg']) or l['x'] > ant['x'] + 12 and l['x'] > l['m'] + 24 or (ant['x2'] < ant['m'] + .72 * min(268, ant['c1'] - ant['c0']) and re.search(r'[.;:!?”"]$', ant['t'])) or re.match(r'^([IVX]{1,4}|[a-e]\)|[•·–—-])\s', l['t'])
            if quebra: s += '\n' + l['t']
            elif s.endswith('-') and re.search(r'[a-zà-ú]-$', s) and re.match('[a-zà-ú]', l['t']): s += l['t']
            else: s += ' ' + l['t']
        ant = l
    return unicodedata.normalize('NFC', re.sub(r' +', ' ', s)).strip()

def areas(ls):
    """Regioes da pagina que cobrem exatamente estas linhas: nunca junta o que tem outra questao no meio."""
    r = []
    for l in ls:
        u = r[-1] if r else None
        if u and u[0] == l['pg'] and u[5] == l['c0'] and -6 <= l['a'] - u[4] < 22 and l.get('ord', 0) - u[6] == 1: u[4] = max(u[4], l['b']); u[3] = max(u[3], l['x2'] + 3); u[1] = min(u[1], l['x'] - 4); u[6] = l['ord']
        else: r.append([l['pg'], min(l['m'], l['x']) - 4, l['a'], max(l['x2'] + 3, l['m'] + 100), l['b'], l['c0'], l.get('ord', 0)])
    return [[p, round(max(0, x), 1), round(y - 1.5, 1), round(x2, 1), round(y2 + 2, 1)] for p, x, y, x2, y2, _, _ in r]

JUST = re.compile(r'^\W*JUSTIFICATIVAS?\b')
def separar(ls):
    """Tira a justificativa da banca, que entregaria a resposta: vira comentario."""
    k = next((i for i, l in enumerate(ls) if JUST.match(l['t'])), None)
    return (ls, None) if k is None else (ls[:k], texto(ls[k:]))

def blocos_certo_errado(ls, g):
    itens = []; bloco = []; atual = None; tit = None; esp = min(g)
    fim = max(g)
    def abre(l):
        m = re.match(r'^(\d{1,3})\s+(\S.*)$', l['t'])
        if not m or not (esp <= int(m[1]) <= min(esp + 2, fim)) or l['x'] > l['m'] + 7 or l['s0'] < 6.8 or int(m[1]) not in g: return None
        return int(m[1]) if any(l['m'] + 11 <= x <= l['m'] + 27 for x in l['xs'][1:2]) or (len(l['xs']) == 1) else None
    for l in ls:
        if l['t'] and SECAO.match(l['t']): bloco = []; atual = None; tit = None; continue
        if l['t'] and TITULO.match(l['t']) and len(l['t']) > 8 and l['x'] > l['m'] + 12: tit = l['t'].strip(' -–—'); bloco = []; atual = None; continue
        n = abre(l) if l['t'] else None
        if n:
            if atual is None: grupo = bloco; bloco = []
            l = {**l, 't': re.sub(r'^\d{1,3}\s+', '', l['t'])}; atual = dict(n=n, ls=[l], grupo=grupo, titulo=tit); itens.append(atual); esp = n + 1; continue
        if atual is not None:
            cont = l['m'] + 10 <= l['x'] <= l['m'] + 24 or not l['t'] or (l['x'] > l['m'] + 24 and l['gap'] < 1.4 * l['mg'] and not l['novo'])
            if cont and (l['novo'] or l['gap'] < 2.7 * l['mg']): atual['ls'].append(l); continue
            atual = None; bloco = []
        m = re.match(r'^(\d{1,3}) +(\S.*)$', l['t']) # numero de linha ao lado do texto, de 3 em 3
        if m and (l['s0'] < 6.8 or int(m[1]) % 3 == 1) and len(l['xs']) > 1 and l['xs'][1] > l['m'] + 14: l = {**l, 't': m[2], 'x': l['xs'][1]}
        bloco.append(l)
    return itens

def blocos_multipla(ls, g):
    itens = []; bloco = []; atual = None; tit = None; ult = 'E' if 'E' in g.values() else 'D'
    for l in ls:
        m = re.match(r'^QUESTÃO\s+(\d{1,3})\s*$', l['t'].upper()) if l['t'] else None
        if l['t'] and SECAO.match(l['t']): bloco = []; atual = None; tit = None; continue
        if l['t'] and TITULO.match(l['t']) and len(l['t']) > 8 and l['x'] > l['m'] + 12: tit = l['t'].strip(' -–—'); bloco = []; atual = None; continue
        if m:
            atual = dict(n=int(m[1]), ls=[], grupo=bloco, op=0, titulo=tit); bloco = []; itens.append(atual); continue
        if atual is not None:
            if re.match(rf'^{ult}(\s|$)', l['t']) and l['x'] < l['m'] + 7: atual['op'] = 1; atual['ls'].append(l); continue
            if atual['op'] and l['t'] and (l['x'] < l['m'] + 7 or l['gap'] > 1.9 * l['mg'] and not l['novo'] or l['x'] > l['m'] + 34): atual = None; bloco = [l]; continue
            atual['ls'].append(l); continue
        bloco.append(l)
    return itens

def um(p):
    try:
        f = lambda n: os.path.join(PASTA, f"{p['ev']}__{n}".replace(' ', '_')); g = gabarito(pymupdf.open(f(p['g'])))
        if len(g) < 5: return dict(erro='gabarito', p=p)
        ls = ler_prova(pymupdf.open(f(p['p'])))
        tudo = ' '.join(l['t'] for l in ls[:400]); multipla = sum(bool(re.match(r'^QUESTÃO\s+\d+\s*$', l['t'].upper())) for l in ls) >= 5
        if not multipla and set(g.values()) - set('CEX'): return dict(erro='formato', p=p)
        itens = (blocos_multipla if multipla else blocos_certo_errado)(ls, g); q = []; apoio = None; grupo_ant = None; ap = None; nomeados = {}
        for it in itens:
            if it['n'] not in g: continue
            it['ls'], coment = separar(it['ls'])
            if not it['ls']: continue
            if any(JUST.match(l['t']) for l in it['grupo']): continue
            gr = it['grupo']; cmd = ''; ruim = False
            if multipla:
                if gr:
                    cab = re.search(r'\bTexto\s+([\w.-]+)', texto(gr)[:60]); ap = gr
                    if cab: nomeados[cab[1]] = gr
                corpo = it['ls']; idx = {}; lim = len(corpo)
                letras = 'ABCDE' if 'E' in g.values() else 'ABCD'
                for L in reversed(letras):
                    k = next((i for i in range(lim - 1, -1, -1) if re.match(rf'^{L}(\s|$)', corpo[i]['t']) and corpo[i]['x'] < corpo[i]['m'] + 9), None)
                    if k is None: break
                    idx[L] = lim = k
                en = corpo[:idx['A']] if 'A' in idx else corpo; txt = texto(en); usa = None
                nome = next((k for k in nomeados if re.search(rf'\b{re.escape(k)}(?![\w-])', txt)), None)
                if nome: usa = nomeados[nome]
                elif ap and re.search(r'\btexto\b|precedente|anterior|apresentad', txt, re.I): usa = ap
                if len(idx) == len(letras):
                    c = [idx[L] for L in letras] + [len(corpo)]; alt = []
                    for i in range(len(letras)): t = corpo[c[i]:c[i + 1]]; alt.append(texto([{**t[0], 't': re.sub(r'^[A-E]\s*', '', t[0]['t'])}] + t[1:]))
                else: alt = []
                x = dict(n=it['n'], enunciado=txt, apoio=texto(usa) if usa else None, alternativas=alt, ce=False)
                partes = [usa or [], corpo]; todas = (usa or []) + corpo; ruim = not alt or any(not a for a in alt)
            else:
                if gr is not grupo_ant:
                    grupo_ant = gr; pos = None
                    for i in range(len(gr) - 1, -1, -1):
                        if re.search(r'\bjulgue|\bjulgar\b|\bitens?\b|\bjudge\b|\bítems?\b|\bitems\b|\bjuzgue', gr[i]['t'], re.I): pos = i; break
                    ini = pos
                    if pos is not None: # o comando comeca no inicio do paragrafo onde esta "julgue"
                        while ini > 0 and not (gr[ini]['gap'] > 1.25 * gr[ini]['mg'] and not gr[ini]['novo']) and not (gr[ini - 1]['x2'] < gr[ini - 1]['m'] + 190 and re.search(r'[.:!?”]$', gr[ini - 1]['t'])) and gr[ini - 1]['t']: ini -= 1
                    cm = gr[ini:] if pos is not None else gr; proprio = [l for l in (gr[:ini] if pos is not None else [])]
                    if proprio and len(texto(proprio)) < 3 and not any(l['risco'] for l in proprio): proprio = []
                    tc = texto(cm)
                    if proprio: apoio = proprio
                    elif not REMETE.search(tc): apoio = None
                    cur = (tc, apoio, cm)
                tc, usa, cm = cur; t = texto(it['ls']); x = dict(n=it['n'], enunciado=(tc + '\n\n' + t).strip() if tc else t, apoio=texto(usa) if usa else None, alternativas=[], ce=True, sem=not tc)
                partes = [usa or [], cm, it['ls']]; todas = (usa or []) + cm + it['ls']; ruim = not re.search(r'[.!?”"):;]$', t)
            junto = (x['apoio'] or '') + ' ' + x['enunciado'] + ' '.join(x['alternativas'])
            x['porque'] = [k for k, v in (('ruim', ruim), ('linha', any(l['ruim'] for l in todas)), ('risco', any(l['risco'] for l in todas)), ('pede', bool(PEDE_IMAGEM.search(junto)))) if v]; x['figura'] = ruim or any(l['ruim'] or l['risco'] for l in todas) or bool(PEDE_IMAGEM.search(junto)); x['areas'] = [a for p1 in partes for a in areas(p1)]; x['gabarito'] = g[it['n']]; x['comentario'] = coment; x['titulo'] = it.get('titulo')
            if re.search(r'JUSTIFICATIVA\s*[-–—:]|GABARITO\s*[:-]', junto): continue # sobrou algo que entrega a resposta
            if len(junto) < 25 or len(junto) > 24000 or len(x['areas']) > 14: continue
            q.append(x)
        return dict(p=p, multipla=multipla, total=len(g), q=q)
    except Exception as e: return dict(erro=f'{type(e).__name__}: {e}'[:120], p=p)

def _ini(pasta): global PASTA; PASTA = pasta
if __name__ == '__main__':
    P = json.load(open(sys.argv[1])); PASTA = sys.argv[2]; n = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    tem = lambda p: all(os.path.exists(os.path.join(PASTA, f"{p['ev']}__{f}".replace(' ', '_'))) for f in (p['p'], p['g'])); P = [p for p in P if tem(p)]
    if n: import random; random.seed(7); P = random.sample(P, min(n, len(P)))
    tot = ach = img = 0; er = {}
    with mp.Pool(4, _ini, (PASTA,)) as pool, open(sys.argv[3], 'w', encoding='utf-8') as s:
        for r in pool.imap(um, P, 8):
            s.write(json.dumps(r, ensure_ascii=False) + '\n')
            if 'erro' in r: er[r['erro'][:40]] = er.get(r['erro'][:40], 0) + 1
            else: tot += r['total']; ach += len(r['q']); img += sum(x['figura'] for x in r['q'])
    print(f'provas {len(P)}; erros {er}; questoes no gabarito {tot}; separadas {ach} ({100*ach/max(1,tot):.1f}%); com recorte {img}')
