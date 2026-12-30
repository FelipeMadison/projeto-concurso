"""Monta o acervo.db que acompanha o aplicativo: junta as fontes, tira repetidas, recorta figuras e deixa o indice pronto.
Uso: python -I acervo.py <pasta de trabalho> <acervo.db>
A pasta de trabalho tem: ceb_tudo2.jsonl e ceb/ (Cebraspe), bs2.py, dados/ e imgs2.db (vestibulares), ac/oab.json (oab_legado.mjs) e mat/modelo.pkl (opcional).
Regra: o identificador e a numeracao de uma prova ja publicada nunca mudam; prova corrigida entra com outro identificador."""
import sys, os, json, re, hashlib, sqlite3, io, collections, multiprocessing as mp, unicodedata, glob, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nomes import nomear
from higienizar import higienizar
T, SAIDA = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
COLECOES = ['Concursos', 'OAB', 'ENEM e Encceja', 'Vestibulares', 'Carreiras militares', 'Residências em saúde', 'Escolas técnicas', 'Olimpíadas', 'Enade']   # so acrescentar no fim: o filtro guardado aponta para o nome, o indice para a posicao

def fixo(t): h = hashlib.sha256(t.encode()).hexdigest(); return f'{h[:8]}-{h[8:12]}-8{h[13:16]}-a{h[17:20]}-{h[20:32]}'
ACENTO = {ord(a): b for g, b in (('áàâãä', 'a'), ('éêèë', 'e'), ('íìîï', 'i'), ('óôõòö', 'o'), ('úùûü', 'u'), ('ç', 'c')) for a in g}
def simples(s): return ' '.join(''.join(c.lower() for c in s).translate(ACENTO).split())   # igual a `simples` em lib.rs
def h_de(apoio, enunciado, alts): t = simples(f"{apoio or ''} {enunciado} {' '.join(alts)}"); return hashlib.sha256(t.encode()).hexdigest()[:16] if len(t.encode()) >= 20 else None
# cita um texto que a fonte nao trouxe: nao da para responder sozinha
CITA = re.compile(r"\b(?:o|a|do|da|no|na|ao|pelo|deste|desse|neste|nesse|segundo|conforme)\s+(?:mesmo |referido |próprio |último parágrafo do |segundo parágrafo do |primeiro parágrafo do )?(?:texto|poema|crônica)\b(?! (?:a seguir|abaixo|seguinte|que segue|constitucional|legal|da lei|original|normativ|da constituição))|\b(?:the|this) (?:text|passage)\b|\bel texto\b|\((?:l|r|linhas?|ref)s?\.? ?\d+|\blinhas? \d+", re.I)
def solta(x): return not x['apoio'] and len(x['enunciado']) < 450 and bool(CITA.search(x['enunciado']))
def limpo(s, n): return ''.join(' ' if unicodedata.category(c) == 'Cc' and c != '\n' else c for c in unicodedata.normalize('NFC', s or '').replace('\r\n', '\n')).strip()[:n]

# ---------- figuras ----------
def comprimir(im):
    """Oito tons sem perda deixa letra e grafico nitidos; foto fica menor com perda. Vale o menor. Cor so quando existe."""
    from PIL import Image
    p = im.convert('RGB').resize((min(120, im.width), min(120, im.height))); cor = sum(max(x) - min(x) > 40 for x in p.getdata()) > .012 * p.width * p.height
    def web(i, **k): b = io.BytesIO(); i.save(b, 'WEBP', method=5, **k); return b.getvalue()
    if cor: return web(im.convert('RGB'), quality=38)
    g = im.convert('L'); return min(web(g, quality=30), web(g.point(lambda v: round(v / 255 * 7) * 36).convert('RGB'), lossless=True, quality=90), key=len)
def recortar(a):
    arq, pedidos = a; import pymupdf; from PIL import Image; r = []
    try:
        d = pymupdf.open(arq)
        for area in pedidos:
            k = pymupdf.Rect(area[1:]); z = min(1.75, 1000 / max(1, k.width)); m = d[area[0]].get_pixmap(matrix=pymupdf.Matrix(z, z), clip=k)
            r.append((tuple(area), comprimir(Image.frombytes('RGB', (m.width, m.height), m.samples)) if m.width > 4 and m.height > 4 else None))
    except Exception as e: print('recorte falhou', os.path.basename(arq), e, flush=True)
    return arq, r

# ---------- fontes: cada prova = dict(base, nome, banca, orgao, ano, col, alt, q=[dict(n, enunciado, apoio, alternativas, ce, gabarito, fig, imgs, comentario, titulo, materia)]) ----------
MIN = {'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'a', 'o', 'as', 'os', 'à', 'às', 'ao', 'ou', 'no', 'na', 'nos', 'nas', 'com', 'por'}
def titulo(s):
    s = ' '.join(s.replace('_', ' ').split())
    if sum(c.isupper() for c in s) < .7 * sum(c.isalpha() for c in s): return s
    return ' '.join(w if re.fullmatch(r'[IVX]+|[A-Z]{2}|\d+\S*|[A-Z]+/[A-Z]+', w) and w.lower() not in MIN or re.search(r'\d', w) else (w.lower() if w.lower() in MIN and i else w.capitalize()) for i, w in enumerate(s.split(' ')))
def nome_ceb(p):
    org = ' '.join(p['abr'].replace('_', ' ').split()); ano = str(p['ano'])
    org = re.sub(r'(?<!\d)(\d\d)(?!\d)', lambda m: ' ' if m[1] == ano[2:] else m[0], org.replace(ano, ' ')); org = ' '.join(org.split()) or p['org']
    d = re.sub(r'(?i)^\s*(caderno de provas?|prova objetiva|provas objetivas|prova)\b[\s–-]*', '', p['d'].strip()); d = re.sub(r'\s*[–-]\s*', ' - ', d); d = titulo(d).strip(' :-'); d = d[:1].upper() + d[1:]; return org, nomear(f'{org} {ano}', d, False)
def consertar(R):
    """Alguns nomes de prova chegam com letras acentuadas perdidas (U+FFFD). Vale a palavra do mesmo formato mais comum nas questoes."""
    ruins = [r for r in R if '\ufffd' in r['p']['d']]; voc = collections.defaultdict(collections.Counter)
    for r in R:
        for t in (r['p']['d'], *(x['enunciado'] for x in r['q'])):
            for w in re.findall(r'\w*[^\W\x00-\x7f]\w*', t.lower()): voc[len(w)][w] += 1
    def palavra(m):
        w = m[0]; k = re.compile(''.join('[^\\x00-\\x7f]' if c == '\ufffd' else re.escape(c) for c in w.lower())); l = [(n, v) for v, n in voc[len(w)].items() if k.fullmatch(v)]
        if not l: return w
        v = max(l)[1]; return ''.join((v[i].upper() if w.isupper() or w[:1].isupper() and i == 0 else v[i]) if c == '\ufffd' else c for i, c in enumerate(w))
    for r in ruins: r['p']['d'] = re.sub(r'\w*(?:\ufffd\w*)*[\w\ufffd]*\ufffd[\w\ufffd]*', palavra, re.sub(r'(^|\s)\ufffd(?=\s)', r'\1-', r['p']['d'])).replace('\ufffd', '')
    print('nomes consertados', len(ruins), [r['p']['d'][:90] for r in ruins[:3]])
def cebraspe():
    R = [json.loads(l) for l in open(f'{T}/ceb_tudo2.jsonl', encoding='utf-8')]; R = [r for r in R if len(r.get('q', [])) >= 5]; consertar(R)
    grande = lambda r: bool(re.search('SUPER|LEDOR|AMPLI|LIBRAS', r['p']['p'].upper()))
    for r in sorted(R, key=lambda r: (-r['p']['ano'], r['p']['ev'], grande(r), r['p']['p'])):
        p = r['p']; org, nome = nome_ceb(p); arq = os.path.join(T, 'ceb', f"{p['ev']}__{p['p']}".replace(' ', '_')); q = []; quatro = all(len(x['alternativas']) <= 4 and x['gabarito'] != 'E' for x in r['q'])
        for x in sorted(r['q'], key=lambda x: x['n']):
            if q and q[-1]['n'] == x['n']: continue
            fora = {'linha', 'ruim'} & set(x['porque'])   # o texto nao basta: sem as alternativas confiaveis, vale o recorte
            q.append(dict(n=x['n'], enunciado=limpo(x['enunciado'], 30000), apoio=limpo(x['apoio'], 40000) or None, alternativas=[limpo(a, 6000) for a in x['alternativas']] if not x['ce'] and all(x['alternativas']) else [], ce=x['ce'], gabarito=x['gabarito'], fig=x['figura'], imgs=[(arq, tuple(a)) for a in x['areas']] if x['figura'] else [], comentario=limpo(x['comentario'], 8000) or None, titulo=x['titulo'], so_imagem=bool(fora) or x['figura'] and '\ufffd' in x['enunciado'] + ''.join(x['alternativas']), grupo=p['ev']))
        yield dict(base=f"cebraspe {p['ev']} {p['p']}", nome=nome, abr=f"{org} {p['ano']}", banca='Cebraspe', orgao=org, ano=p['ano'], col=0, alt='ABCD' if r['multipla'] and quatro else 'ABCDE' if r['multipla'] else 'CE', q=q)
NOMES = {'enem_inep': 'ENEM', 'encceja': 'Encceja', 'fuvest': 'Fuvest', 'upe': 'UPE', 'pas_unb': 'PAS UnB', 'unb': 'UnB', 'espcex': 'EsPCEx', 'unicamp': 'Unicamp', 'cefetmg': 'CEFET-MG', 'ime': 'IME', 'obmep': 'OBMEP', 'afa': 'AFA', 'cotuca': 'Cotuca', 'escola_naval': 'Escola Naval', 'ita': 'ITA', 'epcar': 'EPCAR', 'cotil': 'Cotil', 'obf': 'OBF', 'cp2': 'Colégio Pedro II', 'etec': 'Etec', 'efomm': 'EFOMM', 'uerj': 'UERJ', 'obq': 'OBQ'}
def vestibulares():
    os.chdir(T); g = {}; exec(open('bs2.py', encoding='utf-8').read().split('if __name__')[0], g); por = collections.defaultdict(list); tem = {i for a in glob.glob('imgs[23].db') for i, in sqlite3.connect(a).execute('SELECT id FROM im')}
    for x in g['f']:
        d = g['dados'](x)
        if not d or d[3] and x['id'] not in tem: continue
        por[x['prova']].append((x, d))
    col = {'enem': 2, 'encceja': 2, 'vestibular': 3, 'ime_ita': 3, 'militar_superior': 4, 'militar_medio': 4, 'ingresso_tecnico': 6, 'olimpiada': 7}
    for prova, l in sorted(por.items(), key=lambda z: (-(z[1][0][0]['ano'] or 0), z[0])):
        x0 = l[0][0]; b = x0['banca']; org = NOMES.get(b, b.upper()); resto = re.sub(r'\b(prova|provas|caderno)\b', '', (x0['prova_descricao'] or '')); resto = re.sub(r'\bd(\d)\b', r'dia \1', re.sub(r'\bdia(\d)\b', r'dia \1', resto)); resto = re.sub(r'\bssa(\d)', r'SSA \1', re.sub(r'\betapa(\d)', r'etapa \1', re.sub(r'\bfase(\d)', r'fase \1', resto))); resto = ' '.join(resto.split()); nome = nomear(f"{org} {x0['ano']}", resto, True); vistos = set(); q = []
        for x, (e, alts, ce, rec) in sorted(l, key=lambda z: (z[0]['numero'] or 0, z[0]['id'])):
            m = [y for y in (x['materias'] or [])]
            q.append(dict(n=x['numero'], enunciado=limpo(e, 30000), apoio=None, alternativas=[limpo(a, 6000) for a in alts], ce=ce, gabarito=x['gabarito'], fig=rec, imgs=[('bs', x['id'])] if rec else [], comentario=None, titulo=m[0] if len(m) == 1 else None, so_imagem=rec, grupo=x['id'] if rec else '', quatro=len(x['alternativas'] or []) == 4))
        q = [y for y in q if len(y['enunciado']) >= 15 and (y['fig'] or '\ufffd' not in y['enunciado'] + ''.join(y['alternativas']))]
        for k in range(0, len(q), 300):
            pt = q[k:k + 300]; ces = all(y['ce'] for y in pt); quatro = all(len(y['alternativas']) <= 4 and (y['alternativas'] or y['quatro']) and y['gabarito'] != 'E' for y in pt if not y['ce'])
            yield dict(base=f'bsvaz {prova} {k}', nome=nome, abr=f"{org} {x0['ano']}", banca=org, orgao=org, ano=x0['ano'], col=col.get(x0['nivel'], 3), alt='CE' if ces else 'ABCD' if quatro and not any(y['ce'] for y in pt) else 'ABCDE', q=pt)
def saude():
    import pyarrow.parquet as pq
    por = collections.defaultdict(list)
    for x in pq.read_table(glob.glob(f'{T}/dados/Larxel*/*')[0]).to_pylist():
        p = re.split(r"\n?\s*'([A-E])':\s*'", x['question']); alts = [a.strip().rstrip("'").strip() for a in p[2::2]]
        if p[1::2] != list('ABCDE')[:len(alts)] or not 3 < len(alts) < 6 or x['answer'] not in 'ABCDE'[:len(alts)] or re.search(r'\b(figura|imagem|gráfico|tabela|quadro|radiografia|eletrocardiograma|ECG|foto\w*)\b[^.]{0,40}\b(a seguir|abaixo|acima|apresentad|mostrad|anexo)', p[0], re.I): continue
        por[(x['source'], x['year'], x['group'] if x['source'].startswith('Enare') else None)].append((p[0].strip(), alts, x['answer'], x['group']))
    for (s, a, g), l in sorted(por.items(), key=lambda z: (-int(z[0][1]), z[0][0], z[0][2] or '')):
        rev = s == 'Revalida'; org = 'Revalida' if rev else 'Enare'; nome = f'Revalida {a}' if rev else f"{'Enare' if 'Multi' not in s else 'Enare Multiprofissional'} {a}: {g or 'Conhecimentos gerais'}"
        for k in range(0, len(l), 300):
            q = [dict(n=k + i + 1, enunciado=limpo(e, 30000), apoio=None, alternativas=[limpo(z, 6000) for z in al], ce=False, gabarito=r, fig=False, imgs=[], comentario=None, titulo=None, materia=None if not g else g, so_imagem=False, grupo='', saude=True) for i, (e, al, r, g) in enumerate(l[k:k + 300])]
            yield dict(base=f'healthqa {s} {a} {g} {k}', nome=nome[:118], abr=f'{org} {a}', banca='Inep' if rev else 'FGV' if False else org, orgao=org, ano=int(a), col=5, alt='ABCDE' if any(len(y['alternativas']) == 5 for y in q) else 'ABCD', q=q)
def oab():
    for p in json.load(open(f'{T}/ac/oab.json', encoding='utf-8')):
        ev = {t: c for _, t, c in p['eventos']}; g = {i['questao']: i['gabarito'] or 'X' for i in ev['chave']['itens']}
        yield dict(base=None, uid=p['id'], legado=json.dumps(dict(sha=p['sha'], config=p['config'], eventos=p['eventos']), ensure_ascii=False), nome=p['config']['nome'], abr='OAB', banca='FGV', orgao='OAB', ano=ev['questoes']['itens'][0]['ano'], col=1, alt=p['config']['alternativas'], primeira=p['config']['primeira'],
            q=[dict(n=x['questao'], enunciado=x['enunciado'], apoio=x['apoio'], alternativas=x['alternativas'], ce=False, gabarito=g[x['questao']], fig=False, imgs=[], comentario=None, titulo=None, materia=x['materia'], so_imagem=False, grupo='', codigo=x['codigo']) for x in ev['questoes']['itens']])

def inep():
    """Enade, Enem e Revalida lidos direto dos PDFs do Inep (inep.py). Entram depois das outras fontes: a prova ja publicada fica com a questao repetida."""
    if not os.path.exists(f'{T}/inep.jsonl'): return
    from cursos import curso
    R = [json.loads(l) for l in open(f'{T}/inep.jsonl', encoding='utf-8')]; R = [r for r in R if len(r.get('q', [])) >= 5]
    for r in sorted(R, key=lambda r: (-r['p']['a'], r['p']['e'], r['p']['p'])):
        p = r['p']; ano = p['a']; arq = os.path.join(T, 'inep', hashlib.md5(p['p'].encode()).hexdigest() + '.pdf'); base = p['p'].split('download.inep.gov.br/')[-1]; m = None
        if p['e'] == 'enade': c, m = curso(p['p']); assert c, p['p']; nome, org, col = f'Enade {ano}: {c}', 'Enade', 8
        elif p['e'] == 'enem': nome, org, col = f"ENEM {ano}: {'1º' if '_D1_' in p['p'] else '2º'} dia", 'ENEM', 2
        else: nome, org, col = f"Revalida {ano}.{2 if re.search(rf'{ano}_2', p['p']) else 1}", 'Revalida', 5
        geral = 10 if ano < 2010 else 8; q = []
        for x in sorted(r['q'], key=lambda x: x['n']):
            if q and q[-1]['n'] == x['n']: continue
            fora = bool({'linha', 'ruim'} & set(x['porque'])); alts = [limpo(a, 6000) for a in x['alternativas']]; fig = x['figura'] or fora or not all(alts) or '\ufffd' in x['enunciado'] + ''.join(alts)
            if fig and not x['areas'] or len(x['enunciado']) < 15 and not fig: continue
            fg = p['e'] == 'enade' and x['n'] <= geral
            q.append(dict(n=x['n'], enunciado=limpo(x['enunciado'], 30000).replace('\ufffd', ' '), apoio=limpo(x['apoio'], 40000) or None, alternativas=alts if all(alts) and alts else [], ce=False, gabarito=x['gabarito'], fig=fig, imgs=[(arq, tuple(a)) for a in x['areas']] if fig else [], comentario=None, titulo=None, materia='Medicina' if col == 5 else None if fg or col == 2 else m, so_imagem=fora or not all(alts) or '\ufffd' in x['enunciado'] + ''.join(alts), grupo=f'enade {ano}' if fg else base))
        if len(q) >= 5: yield dict(base='inep ' + base, nome=nome[:118], abr=f'{org} {ano}', banca='Inep', orgao=org, ano=ano, col=col, alt='ABCD' if all(len(y['alternativas']) <= 4 and y['gabarito'] != 'E' for y in q) else 'ABCDE', q=q, novo=True)

def principal():
    t0 = time.time(); P = [p for f in (cebraspe, oab, vestibulares, saude, inep) for p in f()]; os.chdir(T); ja = set(); rep = [p for p in P if p['base'] and (p['base'] in ja or ja.add(p['base']))]; print('entradas repetidas', len(rep), [p['base'] for p in rep[:4]]); P = [p for p in P if not any(p is r for r in rep)]; P.sort(key=lambda p: (p.get('novo', False), -min(p['ano'] or 0, 2026), p['col']))   # provas de ingresso em 2027 foram aplicadas em 2026
    print('lidas', len(P), 'provas', sum(len(p['q']) for p in P), 'questoes', round(time.time() - t0), 's', flush=True)
    # repetidas: mesmo texto e mesma resposta; com figura, so dentro do mesmo concurso
    unicas = {}; U = []; porconj = {}; boas = []
    for p in P:
        for x in p['q']:
            higienizar(x)
            x['h'] = h_de(x['apoio'], x['enunciado'], x['alternativas']); k = (x['h'] or x['enunciado'], x['gabarito'], x['ce'], x['grupo'] if x['fig'] else '')
            if k not in unicas: unicas[k] = len(U); U.append(dict(x, prova=p)); 
            x['u'] = unicas[k]
        s = frozenset(x['u'] for x in p['q']); c = (p['orgao'], p['ano'])
        if p['base'] and any(len(s & o) >= .95 * len(s) for o in porconj.get(c, [])): continue   # outro tipo do mesmo caderno
        porconj.setdefault(c, []).append(s); vistos = set(); p['q'] = [x for x in p['q'] if not (x['u'] in vistos or vistos.add(x['u']))] if p['base'] else p['q']; boas.append(p)
    P = boas; iguais = collections.Counter()
    for p in P:
        iguais[p['nome']] += 1
        if iguais[p['nome']] > 1: p['nome'] += f" ({iguais[p['nome']]})"
    usadas = {x['u'] for p in P for x in p['q']}
    from materias import classificar; mats = classificar(U, T)
    ordem = sorted(usadas, key=lambda u: (U[u]['gabarito'] == 'X' or solta(U[u]), u)); qid = {u: i + 1 for i, u in enumerate(ordem)}   # anuladas e as que citam texto ausente por ultimo: ficam na prova, fora da lista
    validas = sum(U[u]['gabarito'] != 'X' and not solta(U[u]) for u in usadas); print('sem o texto', sum(U[u]['gabarito'] != 'X' and solta(U[u]) for u in usadas), 'provas', len(P), 'questoes unicas', len(usadas), 'na lista', validas, round(time.time() - t0), 's', flush=True)
    if os.path.exists(SAIDA): os.remove(SAIDA)
    d = sqlite3.connect(SAIDA); d.executescript('''PRAGMA page_size=8192; PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA application_id=0x41435256; PRAGMA user_version=1;
      CREATE TABLE prova(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, banca TEXT, orgao TEXT, ano INTEGER, colecao INTEGER NOT NULL, config TEXT NOT NULL, legado TEXT);
      CREATE TABLE questao(id INTEGER PRIMARY KEY, materia INTEGER, apoio INTEGER, enunciado TEXT NOT NULL, alternativas TEXT NOT NULL, gabarito TEXT NOT NULL, ce INTEGER NOT NULL, figura INTEGER NOT NULL, comentario TEXT, h TEXT);
      CREATE TABLE apoio(id INTEGER PRIMARY KEY, texto TEXT NOT NULL); CREATE TABLE materia(id INTEGER PRIMARY KEY, nome TEXT NOT NULL);
      CREATE TABLE item(prova INTEGER NOT NULL, numero INTEGER NOT NULL, questao INTEGER NOT NULL, codigo TEXT, PRIMARY KEY(prova,numero)) WITHOUT ROWID;
      CREATE TABLE imagem(id INTEGER PRIMARY KEY, b BLOB NOT NULL); CREATE TABLE figura(questao INTEGER NOT NULL, ordem INTEGER NOT NULL, imagem INTEGER NOT NULL, PRIMARY KEY(questao,ordem)) WITHOUT ROWID;
      CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL); CREATE VIRTUAL TABLE busca USING fts5(texto, content='', tokenize="unicode61 remove_diacritics 2");''')
    nm = {}; mat = lambda n: None if not n else nm.setdefault(n, len(nm) + 1); ap = {}; hs = collections.Counter(U[u]['h'] for u in usadas); onde = {}; nomes = collections.defaultdict(list)
    for i, p in enumerate(P):
        primeira = p.get('primeira', 1); uid = p.get('uid') or fixo(p['base']); cfg = dict(nome=p['nome'], primeira=primeira, quantidade=len(p['q']), alternativas=p['alt'], descontoErro=1 if p['alt'] == 'CE' else 0, anuladaPontua=True)
        d.execute('INSERT INTO prova VALUES(?,?,?,?,?,?,?,?,?)', (i + 1, uid, p['nome'], p['banca'], p['orgao'], p['ano'], p['col'], json.dumps(cfg, ensure_ascii=False), p.get('legado')))
        for j, x in enumerate(p['q']): d.execute('INSERT INTO item VALUES(?,?,?,?)', (i + 1, primeira + j, qid[x['u']], x.get('codigo') or f"{p['abr']} nº {x['n']}")); onde.setdefault(x['u'], (i, primeira + j)); nomes[x['u']] += [p['nome'], x.get('codigo') or f"{p['abr']} {x['n']}"]
    def aid(t):
        if not t: return None
        if t not in ap: ap[t] = len(ap) + 1; d.execute('INSERT INTO apoio VALUES(?,?)', (ap[t], t))
        return ap[t]
    for u in ordem:
        x = U[u]; p = P[onde[u][0]]; d.execute('INSERT INTO questao VALUES(?,?,?,?,?,?,?,?,?,?)', (qid[u], mat(mats[u]), aid(x['apoio']), x['enunciado'], json.dumps(x['alternativas'], ensure_ascii=False), x['gabarito'], x['ce'], 2 if x['so_imagem'] else 1 if x['fig'] else 0, x['comentario'], x['h'] if hs[x['h']] == 1 and not x['fig'] else None))
        d.execute('INSERT INTO busca(rowid,texto) VALUES(?,?)', (qid[u], ' '.join(filter(None, (x['apoio'], x['enunciado'], *x['alternativas'], *dict.fromkeys(nomes[u]), p['banca'], p['orgao'], mats[u])))))
    d.executemany('INSERT INTO materia VALUES(?,?)', [(i, n) for n, i in nm.items()]); d.commit(); print('textos', round(os.path.getsize(SAIDA) / 1e6), 'MB', round(time.time() - t0), 's', flush=True)
    # figuras: recorta cada regiao uma vez; regioes iguais viram uma imagem so
    pede = collections.defaultdict(set); quem = collections.defaultdict(list)
    for u in ordem:
        for k, (arq, a) in enumerate(U[u]['imgs']): quem[(arq, a)].append((qid[u], k)); pede[arq].add(a)
    img = {}; falta = 0
    def por(chave, b):
        nonlocal falta
        if not b: falta += 1; return
        s = hashlib.sha256(b).digest()
        if s not in img: img[s] = len(img) + 1; d.execute('INSERT INTO imagem VALUES(?,?)', (img[s], b))
        d.executemany('INSERT INTO figura VALUES(?,?,?)', [(q, k, img[s]) for q, k in quem[chave]])
    bs = pede.pop('bs', set())
    for arq in sorted(glob.glob('imgs[23].db')):
        o = sqlite3.connect(arq)
        for a in sorted(bs):
            r = o.execute('SELECT b FROM im WHERE id=?', (a,)).fetchone()
            if r: por(('bs', a), r[0]); bs.discard(a)
    falta += len(bs)
    if os.environ.get('SEM_FIGURAS'): pede.clear()
    with mp.Pool(6) as pool:
        for arq, r in pool.imap(recortar, [(a, sorted(s)) for a, s in pede.items()], 2):
            for a, b in r: por((arq, a), b)
    d.commit()
    # indice compacto: posicao i = questao i+1
    dic = lambda c: (lambda v: (v, {x: i for i, x in enumerate(v)}))(sorted({p[c] for p in P if p[c]}))
    B, bi = dic('banca'); O, oi = dic('orgao'); nl = sorted(nm, key=nm.get)
    ix = dict(colecoes=COLECOES, materias=nl, bancas=B, orgaos=O, provas=[[p.get('uid') or fixo(p['base']), p['nome'], bi.get(p['banca'], -1), oi.get(p['orgao'], -1), p['ano'], p['col'], len(p['q']), p['alt'], p.get('primeira', 1)] for p in P], p=[onde[u][0] for u in ordem[:validas]], n=[onde[u][1] for u in ordem[:validas]], m=[(nm[mats[u]] - 1 if mats[u] else -1) for u in ordem[:validas]])
    ce = {r[0] for r in d.execute('SELECT id FROM questao WHERE ce=1')}; ix['x'] = [i + 1 for i, k in enumerate(ix['p']) if i + 1 in ce and P[k]['alt'] != 'CE']  # certo ou errado dentro de prova de multipla escolha
    d.execute("INSERT INTO meta VALUES('indice',?)", (json.dumps(ix, ensure_ascii=False, separators=(',', ':')),)); d.execute("INSERT INTO busca(busca) VALUES('optimize')"); d.executescript('CREATE INDEX questao_h ON questao(h) WHERE h IS NOT NULL;'); d.commit(); d.execute('VACUUM'); d.close()
    print('figuras', len(img), 'sem figura', falta, 'materias', collections.Counter(bool(mats[u]) for u in usadas), round(os.path.getsize(SAIDA) / 1e6), 'MB', round(time.time() - t0), 's')
if __name__ == '__main__': principal()
