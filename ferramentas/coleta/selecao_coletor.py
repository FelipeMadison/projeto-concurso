"""Coletor das bancas hospedadas na plataforma selecao.net.br (IBFC, Selecon, Consulpam).

So baixa anexo de host cujo robots.txt permite: anexos.cdn.selecao.net.br proibe
robos e e sempre pulado. So aceita prova com gabarito definitivo.

Uso: python ferramentas/coleta/selecao_coletor.py [--saida ARQ] [--paginas N]
"""
import argparse
import collections
import hashlib
import html
import json
import re
import time
import unicodedata
import urllib.error
import urllib.request
import urllib.robotparser
from pathlib import Path
from urllib.parse import urlsplit

UA = 'Mozilla/5.0 (coleta educada; estudo pessoal; 1 req/s)'
BANCAS = {
    'IBFC': 'https://concursos.ibfc.org.br',
    'Selecon': 'https://selecon.selecao.net.br',
    'Consulpam': 'https://consulpam.selecao.net.br',
}
LOG = collections.Counter()
IMG = '§IMG§'
FORMULA = '§FORMULA§'
# fonte matematica: fracoes, expoentes e raizes perdem o desenho na extracao
MATEMATICO = re.compile('[\U0001d400-\U0001d7ff√∑∫]')
FIG = re.compile(r'(?i)\b(figura|gr[aá]fico|imagem|charge|tirinha|quadrinho|esquema|diagrama|'
                 r'ilustra\w*|mostrad[oa]|(tabela|quadro|mapa) (a seguir|abaixo|acima))\b')
RUIM = re.compile(r'[\ufffd\ue000-\uf8ff]')
_robots = {}


def permitido(url, buscar=None):
    """Consulta o robots.txt do host; sem robots (404) libera, erro qualquer bloqueia."""
    p = urlsplit(url)
    host = f'{p.scheme}://{p.netloc}'
    if host not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            rp.parse((buscar or baixar_cru)(host + '/robots.txt').decode('utf-8', 'replace').splitlines())
        except urllib.error.HTTPError as e:
            rp.parse([] if e.code == 404 else ['User-agent: *', 'Disallow: /'])
        except OSError:
            rp.parse(['User-agent: *', 'Disallow: /'])
        _robots[host] = rp
    return _robots[host].can_fetch(UA, url)


def baixar_cru(url):
    time.sleep(1)
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
        return r.read()


def baixar(url):
    if not permitido(url):
        LOG['bloqueado_robots'] += 1
        return None
    try:
        return baixar_cru(url)
    except OSError:
        LOG['erro_http'] += 1
        return None


def texto(b):
    try:
        return b.decode('utf-8')
    except UnicodeDecodeError:
        return b.decode('latin-1')


def anexos(pagina):
    """[(rotulo, url)] de todos os PDFs de uma pagina de concurso."""
    achados = re.findall(r'<a[^>]+href="(https?://[^"]+\.pdf[^"]*)"[^>]*>(.*?)</a>', pagina, re.S)
    return [(' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', t)).split()), u) for u, t in achados]


def classificar(rotulo):
    r = rotulo.lower()
    if 'gabarito' in r:
        if 'prelim' not in r and re.search(r'definitiv|final|oficial|p[oó]s', r):
            return 'gabarito'
        return None
    return 'caderno' if re.search(r'caderno de (quest|prova)|provas? aplicada', r) else None


def parse_gabarito(txt):
    """{codigo_do_cargo ou '': {numero: letra}}."""
    saida, atual = {}, ''
    for linha in txt.splitlines():
        linha = linha.strip()
        cargo = re.match(r'(\d{3})\s*[-–]\s*\S', linha)
        if cargo:
            atual = cargo.group(1)
            continue
        m = re.fullmatch(r'(\d{1,3})\s*:\s*([A-EX*])', linha)
        if m:
            saida.setdefault(atual, {})[int(m.group(1))] = m.group(2).replace('*', 'X')
    return saida


def escolher_gabarito(chaves, codigo):
    """Pelo codigo do caderno; sem codigo, so se todos os cargos tiverem a mesma chave."""
    if codigo in chaves:
        return chaves[codigo]
    unicas = {tuple(sorted(c.items())) for c in chaves.values()}
    return dict(unicas.pop()) if len(unicas) == 1 else None


def parse_questoes(linhas):
    """Questoes 'N.' em sequencia, alternativas 'A)'; devolve [{n, enunciado, apoio, alternativas, materia}]."""
    qs, q, apoio, materia, esperado = [], None, [], None, 1
    # alternativas lado a lado viram uma por linha
    for bruta in (p for l in linhas for p in re.split(r'\s(?=[B-E]\)\s)', l)):
        s = bruta.strip()
        if not s:
            continue
        sec = re.fullmatch(r'(?:NOÇÕES DE )?(LÍNGUA \w+|MATEMÁTICA|INFORMÁTICA|RACIOCÍNIO LÓGICO[ \w-]*|'
                           r'CIÊNCIAS (?:DA NATUREZA|HUMANAS)|CONHECIMENTOS (?:ESPECÍFICOS|GERAIS)|LEGISLAÇÃO[ \w]*)', s)
        if sec:
            materia, apoio, q = sec.group(1).title().replace(' Da ', ' da ').replace(' De ', ' de '), [], None
            continue
        if re.match(r'TEXTO\b', s):
            apoio, q = apoio + [s], None
            continue
        if s in ('RASCUNHO', 'CONHECIMENTOS BÁSICOS', 'PROVA DE REDAÇÃO'):
            q = None
            continue
        ini = re.match(r'(\d{1,2})\s*\.(?!\d)\s*(.*)', s)
        n = int(ini.group(1)) if ini else 0
        # uma questao ilegivel nao pode travar a sequencia: pula ate 2 depois de uma completa
        if n == esperado or (q and len(q['alts']) >= 4 and esperado < n <= esperado + 2 and ini.group(2)[:1].isupper()):
            q = {'n': n, 'enunciado': [ini.group(2)], 'alts': [], 'materia': materia, 'apoio': list(apoio)}
            qs.append(q)
            esperado = n + 1
            continue
        if q is None:
            apoio.append(s)
            continue
        alt = re.match(r'\(?([A-E])\)\s*(.*)', s)
        if alt and 'ABCDE'.index(alt.group(1)) == len(q['alts']):
            q['alts'].append([alt.group(2)])
        elif q['alts']:
            q['alts'][-1].append(s)
        else:
            q['enunciado'].append(s)

    def junta(partes):
        return re.sub(r'(\w)- (\w)', r'\1\2', ' '.join(' '.join(partes).split()))

    saida = []
    for q in qs:
        enun = junta(q['enunciado'])
        usa_texto = re.search(r'(?i)texto|par[aá]grafo|excerto|linha \d|fragmento|trecho', enun)
        saida.append({'n': q['n'], 'enunciado': enun, 'materia': q['materia'],
                      'apoio': junta(q['apoio']) if usa_texto or q['materia'] == 'Língua Portuguesa' else '',
                      'alternativas': [junta(a) for a in q['alts']]})
    return saida


def motivo_descarte(q, chave):
    tudo = ' '.join([q['enunciado'], q['apoio'], *q['alternativas']])
    if q['n'] not in chave:
        return 'sem_gabarito'
    if chave[q['n']] == 'X':
        return 'anulada'
    if len(q['alternativas']) < 4 or not all(q['alternativas']):
        return 'alternativas_incompletas'
    if chave[q['n']] not in 'ABCDE'[:len(q['alternativas'])]:
        return 'gabarito_fora_das_alternativas'
    if any(len(a) > 400 or re.search(r'\b[B-E]\) |\s\d{1,2}\. [A-ZÀ-Ú]', a) for a in q['alternativas']):
        return 'alternativa_misturada'
    if IMG in tudo or FIG.search(tudo):
        return 'depende_de_figura'
    if FORMULA in tudo or re.search(r'(?i)(express[aã]o|equa[çc][aã]o|inequa[çc][aã]o|matriz|fra[çc][aã]o)( \w+)? (a seguir|abaixo|acima|:)|(observe|considere) a (seguinte )?(express|equa|inequa)', tudo):
        return 'formula_ilegivel'
    # fracao achatada ('5 16 de xicara') ou expressao que ficou fora do texto
    if re.search(r' \d{1,2} \d{1,2} de |valor da express[aã]o est', q['enunciado']) or any(
            len(x) > 25 and re.search('[÷×]', x) for x in q['alternativas']):
        return 'formula_ilegivel'
    if RUIM.search(tudo):
        return 'texto_corrompido'
    if re.search(r'(?i)texto|par[aá]grafo|excerto', q['enunciado']) and len(q['apoio']) < 200 and len(q['enunciado']) < 250:
        return 'sem_texto_de_apoio'
    return None


def linhas_pdf(doc):
    """Linhas em ordem de leitura (duas colunas), com marcador onde houver imagem."""
    linhas = []
    for pag in list(doc)[1:]:
        meio, alto = pag.rect.width / 2, pag.rect.height
        blocos = [(b[0], b[1], b[4]) for b in pag.get_text('blocks') if b[6] == 0]
        for info in pag.get_image_info():
            x0, y0, x1, y1 = info['bbox']
            if y0 > alto * .1 and y1 < alto * .92 and (y1 - y0) > 25 and (x1 - x0) * (y1 - y0) < meio * alto:
                blocos.append((x0, y0, IMG))
        for _, _, t in sorted((b for b in blocos if alto * .06 < b[1] < alto * .93), key=lambda b: (b[0] >= meio - 10, b[1])):
            if MATEMATICO.search(t):
                t += '\n' + FORMULA
            linhas += unicodedata.normalize('NFKC', t.replace('\ufb01 ', 'fi').replace('\ufb02 ', 'fl')).splitlines()
    return linhas


def fixo(t):
    h = hashlib.sha256(t.encode()).hexdigest()
    return f'{h[:8]}-{h[8:12]}-8{h[13:16]}-a{h[17:20]}-{h[20:32]}'


def montar_prova(banca, url_concurso, rotulo, caderno, gabarito, vistos):
    """Recebe os bytes dos dois PDFs; devolve o registro do incremental.py ou None."""
    import pymupdf
    doc = pymupdf.open(stream=caderno, filetype='pdf')
    gab_txt = '\n'.join(p.get_text() for p in pymupdf.open(stream=gabarito, filetype='pdf'))
    capa = doc[0].get_text()
    codigo = re.match(r'\s*(\d{3})\b', capa)
    chave = escolher_gabarito(parse_gabarito(gab_txt), codigo.group(1) if codigo else '')
    if not chave:
        LOG['prova_sem_chave_inequivoca'] += 1
        return None
    qs = []
    for q in parse_questoes(linhas_pdf(doc)):
        motivo = motivo_descarte(q, chave)
        marca = fixo(q['enunciado'] + '|'.join(q['alternativas']))
        if motivo is None and marca in vistos:
            motivo = 'repetida_no_lote'
        if motivo:
            LOG[motivo] += 1
            continue
        vistos.add(marca)
        qs.append({**q, 'ce': False, 'gabarito': chave[q['n']], 'figura': 0})
    if not qs:
        LOG['prova_vazia'] += 1
        return None
    cab = [l.strip() for l in gab_txt.splitlines() if l.strip()]
    orgao = cab[0] if cab else banca
    ano = re.search(r'\b(20\d\d)\b', rotulo)
    ano = int(ano.group(1)) if ano else None
    codigo = codigo.group(1) if codigo else ''
    cargo = re.search(rf'^\s*{codigo}\s*[-–]\s*(.+?)\s*$', gab_txt, re.M) if codigo else None
    tecnico = bool(re.search(r'(?i)curso t[eé]cnico|cursos (t[eé]cnicos|integrados)|processo seletivo\s*[-\n]', capa + gab_txt[:600]))
    nome = f"{orgao} {ano}" + (f" - {cargo.group(1).title()}" if cargo else '')
    num = url_concurso.rstrip('/').rsplit('/', 1)[-1]
    return {'uid': fixo(f'{banca} {num} {codigo} {ano}'), 'nome': nome, 'abr': f'{banca} {num}', 'banca': banca,
            'orgao': orgao, 'ano': ano, 'col': 6 if tecnico else 0,
            'alt': 'ABCDE' if any(len(q['alternativas']) == 5 for q in qs) else 'ABCD',
            'primeira': qs[0]['n'], 'fonte_url': url_concurso, 'q': qs}


def concursos(base, paginas):
    ids = []
    for indice in ('1', '2', '3'):
        for pg in range(1, paginas + 1):
            b = baixar(f'{base}/index/{indice}/?&pg={pg}')
            novos = [i for i in re.findall(r'informacoes/(\d+)', texto(b)) if i not in ids] if b else []
            if not novos:
                break
            ids += dict.fromkeys(novos)
    return [f'{base}/informacoes/{i}/' for i in ids]


def coletar(paginas):
    provas, vistos = [], set()
    for banca, base in BANCAS.items():
        for url in concursos(base, paginas):
            pagina = baixar(url)
            if not pagina:
                continue
            LOG[f'concursos_{banca}'] += 1
            todos = anexos(texto(pagina))
            cadernos = [(r, u) for r, u in todos if classificar(r) == 'caderno']
            gabaritos = [(r, u) for r, u in todos if classificar(r) == 'gabarito']
            if not cadernos or not gabaritos:
                continue
            if len(gabaritos) > 1:
                LOG['concurso_com_varios_gabaritos'] += 1
                continue
            gab = baixar(gabaritos[0][1])
            if not gab:
                continue
            for rotulo, u in cadernos:
                cad = baixar(u)
                prova = cad and montar_prova(banca, url, rotulo, cad, gab, vistos)
                if prova:
                    provas.append(prova)
                    print(banca, url, len(prova['q']), prova['nome'], flush=True)
    return provas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--saida', default='local/trabalho/_trab_100/coleta/selecao_novas.jsonl')
    ap.add_argument('--paginas', type=int, default=3)
    a = ap.parse_args()
    provas = coletar(a.paginas)
    saida = Path(a.saida)
    saida.parent.mkdir(parents=True, exist_ok=True)
    saida.write_text(''.join(json.dumps(p, ensure_ascii=False) + '\n' for p in provas), encoding='utf-8')
    log = {'provas': len(provas), 'questoes': sum(len(p['q']) for p in provas), **LOG}
    saida.with_suffix('.log.json').write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding='utf-8')
    print(log)


if __name__ == '__main__':
    main()
