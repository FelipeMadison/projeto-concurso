"""POSCOMP (SBC) a partir de um clone local de github.com/amimaro/Provas-POSCOMP.

So entram anos cujo gabarito publicado nao e provisorio. Questao com formula,
desenho ou imagem e descartada: a extracao de texto perde o sentido.

Uso: python ferramentas/coleta/poscomp_coletor.py PASTA_DO_CLONE [--saida ARQ]
"""
import argparse
import collections
import json
import re
import unicodedata
from pathlib import Path

from selecao_coletor import FORMULA, IMG, fixo, motivo_descarte

ANOS = range(2003, 2015)
ACENTOS = {'´': '́', '`': '̀', '˜': '̃', 'ˆ': '̂', '¨': '̈', '¸': '̧'}


def acentos(t):
    """PDF em LaTeX separa o acento da letra: '´e' vira 'é'."""
    t = re.sub(r'([´`˜ˆ¨¸])\s?([A-Za-zı])',
               lambda m: unicodedata.normalize('NFC', m[2].replace('ı', 'i') + ACENTOS[m[1]]), t)
    # ligaduras que as fontes Type3 de 2010 entregam como 'Æ' e 'Ø'
    t = re.sub(r'(?<=[a-z])Æ|Æ(?=[a-z])', 'fi', re.sub(r'(?<=[a-z])Ø|Ø(?=[a-z])', 'fl', t))
    return unicodedata.normalize('NFKC', t.replace('ﬁ ', 'fi').replace('ﬂ ', 'fl'))


def parse_chave(txt):
    pares = re.findall(r'(?<!\d)(\d{1,2})(?!\d)\s*[-.]?\s*\(?\s*([A-Ea-e](?![a-zA-ZÀ-ú])|∗|\*|-?\s*[Aa]nulada)', txt)
    return {int(n): r.upper() if r in 'ABCDEabcde' else 'X' for n, r in pares}


def parse_questoes(linhas, total=70):
    qs, q, esperado = [], None, 1
    for s in (p.strip() for l in linhas for p in re.split(r'\s(?=\([b-e]\)\s|[b-e]\)\s)', l)):
        if not s:
            continue
        ini = re.match(r'(?:Quest[ãa]o\s+)?(\d{1,2})(?:\s*[.)](?!\d)|$)\s*(.*)', s)
        n = int(ini[1]) if ini else 0
        if 0 < n <= total and (n == esperado or (esperado < n <= esperado + 3 and ini[2][:1].isupper())):
            q = {'n': n, 'enunciado': [ini[2]], 'alts': []}
            qs.append(q)
            esperado = n + 1
            continue
        if q is None:
            continue
        alt = re.match(r'\(([a-eA-E])\)\s*(.*)|([a-eA-E])\)\s*(.*)', s)
        letra = alt and (alt[1] or alt[3]).upper()
        if alt and 'ABCDE'.index(letra) == len(q['alts']):
            q['alts'].append([alt[2] if alt[1] else alt[4]])
        elif q['alts']:
            q['alts'][-1].append(s)
        else:
            q['enunciado'].append(s)

    def junta(p):
        return re.sub(r'(\w)-\s+(\w)', r'\1\2', ' '.join(' '.join(p).split()))

    return [{'n': q['n'], 'enunciado': junta(q['enunciado']).removeprefix('[MT] ').removeprefix('[MAT] '),
             'apoio': '', 'alternativas': [junta(a) for a in q['alts']]} for q in qs]


def linhas_pdf(doc):
    """Linhas de cima para baixo; marca formula (expoente/indice), desenho e imagem."""
    linhas = []
    for pag in doc:
        if 'INSTRUÇÕES' in pag.get_text():
            continue
        alto = pag.rect.height
        itens = []
        for b in pag.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                spans = [s for s in l['spans'] if s['text'].strip()]
                if not spans:
                    continue
                corpo = max(s['size'] for s in spans)
                t = acentos(''.join(s['text'] for s in l['spans']))
                if re.fullmatch(r'\s*(Página \d+ de \d+|\d+ / \d+.*|TECNOLOGIA.*|\d{1,2})\s*', t) and l['bbox'][1] > alto * .85:
                    continue
                # vetor desenhado e fonte matematica do Word chegam como glifos soltos
                if any(s['size'] < corpo * .85 for s in spans) or re.search('[√∑∫𝐀-🟿\u0530-\u1fff]|− ?→', t):
                    t += '\n' + FORMULA
                itens.append((l['bbox'][1], l['bbox'][0], t))
        caixas = [(i['bbox'], IMG) for i in pag.get_image_info()]
        caixas += [(d['rect'], FORMULA) for d in pag.get_drawings() # fora: caixa do numero da questao (margem esquerda) e filete de pagina
                   if 4 < d['rect'].width < 300 and not (d['rect'].width < 20 and d['rect'].x0 < 90)]
        itens += [(c[1], c[0], marca) for c, marca in caixas if alto * .09 < c[1] < alto * .91]
        for _, _, t in sorted((i for i in itens if alto * .06 < i[0] < alto * .93), key=lambda i: (round(i[0] / 3), i[1])):
            linhas += t.split('\n')
    return linhas


def montar(ano, cadernos, chave, log):
    import pymupdf
    linhas = []
    for c in cadernos:
        linhas += linhas_pdf(pymupdf.open(c))
    qs = []
    for q in parse_questoes(linhas):
        motivo = motivo_descarte(q, chave)
        if motivo is None and q['enunciado'].startswith('Relacione'):
            motivo = 'associacao_em_colunas'
        if motivo is None and len(q['alternativas']) != 5:
            motivo = 'alternativas_incompletas'
        if motivo:
            log[motivo] += 1
            continue
        qs.append({**q, 'ce': False, 'gabarito': chave[q['n']], 'figura': 0,
                   'materia': 'Matemática' if q['n'] <= 20 else None})
    return {'uid': fixo(f'POSCOMP {ano}'), 'nome': f'POSCOMP {ano}', 'abr': f'POSCOMP {ano}', 'banca': 'SBC',
            'orgao': 'SBC', 'ano': ano, 'col': 0, 'alt': 'ABCDE', 'primeira': qs[0]['n'] if qs else 1,
            'fonte_url': 'https://github.com/amimaro/Provas-POSCOMP', 'q': qs}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('clone', type=Path)
    ap.add_argument('--saida', type=Path, default=Path('local/trabalho/_trab_100/coleta/poscomp_2002_2014.jsonl'))
    a = ap.parse_args()
    import pymupdf
    provas, log, por_ano = [], collections.Counter(), {}
    for ano in ANOS:
        pasta = a.clone / str(ano)
        gab = '\n'.join(p.get_text() for p in pymupdf.open(pasta / f'gabarito_{ano}.pdf'))
        if re.search('(?i)provis[óo]ri|preliminar', gab):
            por_ano[ano] = 'excluido: gabarito provisorio'
            continue
        cadernos = [pasta / f'caderno_{ano}.pdf']
        if not cadernos[0].exists():
            cadernos = [pasta / f'caderno_{k}_{ano}.pdf' for k in ('matematica', 'fundamentos', 'tecnologia')]
        p = montar(ano, cadernos, parse_chave(gab), log)
        por_ano[ano] = len(p['q'])
        if p['q']:
            provas.append(p)
    a.saida.write_text(''.join(json.dumps(p, ensure_ascii=False) + '\n' for p in provas), encoding='utf-8')
    resumo = {'provas': len(provas), 'questoes': sum(len(p['q']) for p in provas), 'por_ano': por_ano, **log}
    a.saida.with_suffix('.log.json').write_text(json.dumps(resumo, ensure_ascii=False, indent=1), encoding='utf-8')
    print(resumo)


if __name__ == '__main__':
    main()
