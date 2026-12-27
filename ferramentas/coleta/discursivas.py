"""Junta as provas discursivas do Cebraspe com o padrao de resposta que a banca publicou.

  python -I discursivas.py <disc.json> <pasta dos PDFs> <ceb_ev.json> <saida.json>

Cada item da saida e uma proposta (questao, dissertacao, peca, parecer) com o enunciado, o padrao e os quesitos."""
import sys, os, re, json, collections, hashlib, multiprocessing as mp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from cebraspe import ler_prova

ITEM = re.compile(r'^\W*(?:(?:prova|grupo|parte|bloco)\b.{0,90}?[-–—]\s*)?((?:quest[ãa]o(?:\s+discursiva)?(?:\s+pr[áa]tica)?)\s*(?:n\.?º?\s*)?\d{1,2}|disserta[çc][ãa]o(?:\s*\d)?|reda[çc][ãa]o|pe[çc]a\s+(?:t[ée]cnica|pr[áa]tic\w+|processual|profissional|judicial|jur[íi]dica)[\w\s-]{0,40}|parecer(?:\s+\w+)?|senten[çc]a(?:\s+(?:c[íi]vel|criminal|penal))?|estudo\s+de\s+caso(?:\s*\d)?|texto\s+(?:dissertativo|\d))\W*$', re.I)
CAPA = re.compile(r'nesta prova|na prova a seguir|caderno de textos? definitivos?|folha de textos? definitivos?|fragmentos? de texto|marca identificadora|espa[çc]os? para rascunho|ser[ãa]o atribu[íi]dos at[ée]|ao quesito apresenta', re.I)
CABE = re.compile(r'^(CEBRASPE|CESPE|CONCURSO PÚBLICO|PROCESSO SELETIVO|CARGO\b|APLICAÇÃO\b|PROVA (ESCRITA )?DISCURSIVA|PADR[ÃA]O (DE|DEFINITIVO|PRELIMINAR|PROVIS)|RASCUNHO|ESPAÇO LIVRE|EDITAL)|^\W*(Aplica[çc][ãa]o:|Cebraspe\b|Rascunho)|^[-–—\s]*PROVAS?\s+(ESCRITA\s+)?(DISCURSIVA|PR[ÁA]TICA|ESCRITA)[^a-z]*$', 0)
QUES = re.compile(r'^\W*(?:quesitos?\s*(?:avaliados?)?\s*(\d[\d.]*)?)(.*)$', re.I)

def chaves(d):
    d = d.upper(); r = set()
    for nome, n in re.findall(r'\b(CARGOS?|PERFIL|[ÁA]REA|ESPECIALIDADE|BLOCO|HABILITA[ÇC][ÃA]O|QUEST[ÃA]O|GRUPO|EMPREGO|DISCIPLINA|PROVIMENTO|REMO[ÇC][ÃA]O)\b[\s:]*(?:DE\s+)?(\d{1,3}|[IVX]{1,4})?\b', d):
        if n or nome[:3] in ('PRO', 'REM'): r.add((nome[:4].replace('Á', 'A'), n.lstrip('0')))
    for n in re.findall(r'\bP\s?_?([₁-₉1-9])\b', d): r.add(('P', n.translate(str.maketrans('₁₂₃₄₅₆₇₈₉', '123456789'))))
    return r
def paragrafos(ls):
    """Linhas viram paragrafos: vale o recuo, o vao maior e o comeco de topico."""
    r = []
    for l in ls:
        t = l['t']; novo = not re.match(r'^\[?valor\b', t) and (not r or l['gap'] > 1.45 * l['mg'] or l['x'] > l['m'] + 14 and r and l['x'] > r[-1][1] + 8 or re.match(r'^([•●▪–-]\s|\d{1,2}(\.\d+)*[\s.)-]\s*[A-ZÁÉÍÓÚÂÊÔÃÕÇ<]|[a-e][.)]\s|[IVX]+\s+[A-Z]|Conceito \d|Quesito|QUESITO)', t)) or not r
        if novo: r.append([t, l['x']])
        else:
            a = r[-1][0]; r[-1] = [a[:-1] + t if re.search(r'[a-zà-ú]-$', a) and re.match(r'[a-zà-ú]', t) else a + ' ' + t, l['x']]
    return [p for p, _ in r]
def ler(arq):
    """[(rotulo, [linhas])] na ordem do documento."""
    try: d = pymupdf.open(arq); ls = [l for l in ler_prova(d, True) if l['t'].strip()]
    except Exception as e: return arq, None, str(e)[:80]
    folha = {}   # linhas numeradas da folha de rascunho, por pagina
    for n, pg in enumerate(d):
        t = pg.get_text()
        if 'RASCUNHO' in t.upper():
            v = {int(x) for x in re.findall(r'(?m)^\s*(\d{1,3})\s*$', t)}; k = 0
            while k + 1 in v: k += 1
            if k >= 8: folha[n] = k
    itens = [['', [], 0]]; capa = False
    for l in ls:
        t = l['t'].strip(); m = ITEM.match(t)
        if CAPA.search(t) and len(itens[-1][1]) < 12: capa = True; continue
        if m and len(t) < 130 and not re.match(r'(?i)texto \d', t):
            r = ' '.join(m[1].split()).capitalize()
            if r != itens[-1][0]: itens.append([r, [], l['pg']])
            capa = False; continue
        if re.match(r'(?i)^\W*texto \d\W*$', t) and l['x'] > l['m'] + 15: itens.append([' '.join(t.split()).strip('-– ').capitalize(), [], l['pg']]); capa = False; continue
        if CABE.match(t) or re.search(r'RASCUNHO', t): capa = False; continue
        if capa and l['gap'] <= 1.4 * l['mg']: continue
        capa = False
        if re.fullmatch(r'[\d\s]{1,6}|_+|\W+', t): continue
        itens[-1][1].append(l)
    fim = [i[2] for i in itens[1:]] + [len(d)]; S = []
    for (r, x, a), b in zip(itens, fim):
        if sum(len(k['t']) for k in x) > 60: S.append((r, paragrafos(x), any(k['ruim'] for k in x), max((v for n, v in folha.items() if a <= n < max(b, a + 1)), default=None)))
    return arq, S, None
def tipo(rot, texto):
    z = (rot + ' ' + texto[-900:]).lower()
    if re.search(r'senten[çc]a', rot.lower()) or re.search(r'(profira|elabore|redija)[^.]{0,60}senten[çc]a', z): return 'Sentença'
    if 'parecer' in z and re.search(r'(elabore|redija|emita)[^.]{0,80}parecer', z): return 'Parecer'
    if 'peça' in rot.lower() or re.search(r'(elabore|redija)[^.]{0,80}(peça|petição|recurso|contestação|denúncia|relatório|informação|nota técnica|ofício|apelação|agravo)', z): return 'Peça ou documento técnico'
    if re.search(r'estudo de caso|situação hipotética|caso hipotético', (rot + ' ' + texto).lower()): return 'Estudo de caso'
    if re.search(r'texto dissertativo|dissertaç', z): return 'Dissertação'
    return 'Questão discursiva'
def separar(ps):
    """Separa o padrao de resposta dos quesitos com os conceitos."""
    k = next((i for i, p in enumerate(ps) if re.match(r'(?i)^\W*quesitos?\s*(avaliados?|\d)', p)), len(ps)); q = []
    for p in ps[k:]:
        m = re.match(r'(?i)^\W*quesitos?\s*(avaliados?)?\s*(\d[\d.]*)?\s*[-–—:]?\s*(.*)$', p); c = re.match(r'^Conceito (\d+)\s*[-–—:]?\s*(.*)$', p)
        if m and (m[2] or m[1]):
            if m[2]: q.append([(m[2].strip('.') + ' ' + m[3]).strip(), []])
        elif c and q: q[-1][1].append([int(c[1]), c[2]])
        elif q and q[-1][1]: q[-1][1][-1][1] += ' ' + p
        elif q: q[-1][0] += ' ' + p
    return ps[:k], [x for x in q if x[1]]
num = lambda r: (re.findall(r'\d+', r) or [''])[0]
def principal():
    P, Q = json.load(open(sys.argv[1], encoding='utf-8')); pasta, ev = sys.argv[2], json.load(open(sys.argv[3], encoding='utf-8'))
    arq = lambda a: os.path.join(pasta, f'{a[0]}__{a[2]}'.replace(' ', '_')); fora = re.compile(r'COMUNICADO|SEM EFEITO|ADAPTAD|AMPLIAD|LEDOR|BRAIL|LIBRAS|ORIENTA', re.I)
    P = [a for a in P if not fora.search(a[2] + a[3]) and os.path.exists(arq(a))]; Q = [a for a in Q if not fora.search(a[2] + a[3]) and os.path.exists(arq(a))]
    with mp.Pool(6) as p: lidos = {a: (i, e) for a, i, e in p.imap_unordered(ler, sorted({arq(a) for a in P + Q}), 8)}
    por = collections.defaultdict(list)
    for a in P: por[a[0]].append(a)
    R = []; cont = collections.Counter(); vistos = {}
    for q in Q:
        itens, e = lidos[arq(q)]
        if not itens: cont['sem texto'] += 1; continue
        kq = chaves(q[3] + ' '); melhor = []
        for p in por[q[0]]:
            kp = chaves(p[3] + ' ' ); tq, tp = dict(kq), dict(kp)
            if any(k in tq and tq[k] != tp[k] and k != 'QUES' and not ((k, tq[k]) in kp or (k, tp[k]) in kq) for k in tp): continue
            comum = len(kq & kp); sobra = len({k for k, _ in kp ^ kq if k != 'QUES'})
            melhor.append(((comum, -sobra, 'DEFINITIV' in p[3].upper(), 'ATUALIZAD' in p[3].upper()), p))
        melhor.sort(key=lambda z: z[0], reverse=True); escolha = [p for n, p in melhor if n[:3] == melhor[0][0][:3]] if melhor and (melhor[0][0][0] or len(por[q[0]]) == 1 and len(kq) == 0 or melhor[0][0][1] == 0) else []
        varios = len({tuple(v for k, v in chaves(p[3]) if k == 'QUES') for p in escolha}) > 1; pads = []
        for p in (escolha if varios else escolha[:1]):
            it = lidos[arq(p)][0] or []; nq = dict(chaves(p[3])).get('QUES')
            pads += [((f'Questão {nq}' if nq and not num(r) else r), ps, 'DEFINITIV' in p[3].upper()) for r, ps, _, _ in it]
        itens = [i for i in itens if i[0] or len(itens) == 1 or len(' '.join(i[1])) > 400 and re.search(r'redija|discorra|elabore', ' '.join(i[1]), re.I)]
        for k, (rot, ps, ruim, folha) in enumerate(itens):
            t = '\n\n'.join(ps); cont['itens'] += 1
            if len(t) < 180 or not re.search(r'redija|discorra|elabore|responda|disserte|apresente|explique|profira|descreva|escreva|analise|aborde|comente|indique|esclare', t, re.I): cont['sem comando'] += 1; continue
            c = [x for x in pads if x[0] and num(x[0]) and num(x[0]) == num(rot) and x[0][:4].lower() == rot[:4].lower()] or [x for x in pads if x[0] and not num(rot) and x[0][:5].lower() == rot[:5].lower()]
            if not c and len(pads) == len(itens): c = [pads[k]]
            if not c and len(itens) == 1: c = pads[:1]
            pad, ques, definitivo = [], [], False
            if c: corpo = [y for x in c for y in x[1]]; definitivo = c[0][2]; pad, ques = separar(corpo)
            h = hashlib.sha256(re.sub(r'\W+', '', t.lower()).encode()).hexdigest()
            linhas = [int(n) for n in re.findall(r'\b(\d{2,3})\s*(?:\([^)]*\)\s*)?linhas', t)]
            x = ev.get(q[0]) or {}; item = dict(uid=h[:20], ev=q[0], evento=x.get('eventoNomeAbreviado') or q[0], orgao=x.get('eventoNomeCompleto') or '', ano=q[1], prova=q[3], rotulo=rot, tipo=tipo(rot, t), enunciado=t, linhas=max(linhas) if linhas else folha, padrao='\n\n'.join(pad), definitivo=definitivo, quesitos=ques, ruim=ruim, arquivo=q[2])
            if h in vistos:
                o = vistos[h]; cont['repetida'] += 1
                if len(item['padrao']) > len(o['padrao']): o.update(padrao=item['padrao'], quesitos=item['quesitos'], definitivo=definitivo)
                continue
            vistos[h] = item; R.append(item); cont['com padrao' if pad else 'sem padrao'] += 1; cont['com quesitos'] += bool(ques)
    json.dump(R, open(sys.argv[4], 'w', encoding='utf-8'), ensure_ascii=False); print(cont, collections.Counter(x['tipo'] for x in R).most_common(), 'falhas', [e for _, e in lidos.values() if e][:4])
if __name__ == '__main__': principal()
