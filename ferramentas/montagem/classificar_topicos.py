"""Liga cada questao ativa a um topico da ficha da sua materia. Le o acervo so para leitura.

Hibrido e explicavel: (1) BM25 simplificado por materia sobre o texto de cada topico, com idf entre os topicos;
(2) expressoes exatas curadas (normas, institutos, comandos); (3) centroides aprendidos das atribuicoes seguras.
Sem seguranca suficiente, a questao fica sem topico.

Uso: python classificar_topicos.py [--banco acervo.db] [--fichas fichas.json] --saida topicos_acervo.json
"""
import argparse
import collections
import json
import math
import hashlib
import functools
import re
import sqlite3
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]

VAZIAS = set("""a o as os um uma uns umas de da do das dos em no na nos nas por para pela pelo pelas pelos com sem sob
sobre entre ate que se e ou mas como mais menos muito pouco ja nao sim ser sao foi era sera sendo sido estar esta estao
ter tem tinha haver ha houve seu sua seus suas esse essa esses essas este estes estas isso isto aquele aquela qual quais
quando onde quem cujo cuja ao aos lhe ele ela eles elas seguinte seguintes assinale alternativa alternativas correta
corretas correto corretos incorreta incorreto item itens julgue afirmar afirmativa afirmativas afirmacao afirmacoes
texto acordo relacao considere considerando acerca respeito caso situacao apenas somente tambem pode podem deve devem
exceto seguir abaixo acima forma opcao verdadeiro verdadeira falso falsa analise marque indique apresenta apresentado
referente relativo relacionado sentido ainda cada todo toda todos todas outro outra outros outras mesmo mesma assim
pois porque entao sendo conforme segundo durante apos antes desde contra qualquer algum alguma nenhum uso utilizado
utiliza utilizada exemplo tipo tipos parte dois duas tres primeiro segunda segundo nesse nessa neste nesta desse dessa
deste desta podera devera sera dado dada questao questoes prova anos ano dia pessoa pessoas""".split())

# O vocabulario do texto-base vem na questao e engana o BM25: nessas materias so vale a expressao do comando.
EXIGE_DICA = {'Língua Portuguesa'}
# Nelas a dica so vale no fim do enunciado (o comando): o texto-base cita "narrativa", "referente", "sentido" etc.
CAUDA = 450


def plano(t):
    return ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if unicodedata.category(c) != 'Mn')


def raiz(p):
    """Radical curto: junta plural, genero e as terminacoes mais comuns."""
    if p.isdigit() or len(p) <= 4:
        return p[:-1] if len(p) == 4 and p.endswith('s') else p
    for a, b in (('coes', 'c'), ('cao', 'c'), ('soes', 's'), ('sao', 's'), ('oes', 'ao'), ('ais', 'al'), ('eis', 'el'),
                 ('res', 'r'), ('ns', 'm')):
        if p.endswith(a):
            p = p[:-len(a)] + b
            break
    for s in ('amentos', 'imentos', 'amento', 'imento', 'mente', 'idades', 'idade', 'ivos', 'ivas', 'ivo', 'iva',
              'ados', 'adas', 'ado', 'ada', 'idos', 'idas', 'ido', 'ida', 'ar', 'er', 'ir'):
        if p.endswith(s) and len(p) - len(s) >= 4:
            return p[:-len(s)]
    if p.endswith('s'):
        p = p[:-1]
    if p[-1] in 'aoe' and len(p) > 4:
        p = p[:-1]
    return p


def termos(texto):
    ws = [raiz(w) for w in re.findall(r'[a-z0-9_+#]+', plano(texto)) if len(w) > 1 and w not in VAZIAS]
    return ws + [a + ' ' + b for a, b in zip(ws, ws[1:])]


def campos(t):
    """(texto, peso) de cada campo do topico."""
    yield t['nome'], 6
    yield t.get('busca', ''), 5
    for x in t.get('pontos', []):
        yield x, 1.5
    for x in t.get('cartoes', []):
        yield x['frente'] + ' ' + x['verso'], 1
    yield t.get('resumo', ''), 1.2
    for x in t.get('pegadinhas', []):
        yield x, 0.8
    q = t.get('quadro')
    if q:
        yield ' '.join([*q.get('colunas', []), *(str(c) for l in q.get('linhas', []) for c in l)]), 1.5
    for e in t.get('erros', []):
        yield e['certo'], 0.8
    for chave in ('exemplo', 'resolvido'):
        x = t.get(chave)
        if x:
            yield json.dumps(list(x.values()), ensure_ascii=False), 0.6


def dicas():
    """Expressoes (sem acento) que, sozinhas, apontam o topico. Ficam no arquivo ao lado."""
    d = json.loads(Path(__file__).with_name('topicos_dicas.json').read_text(encoding='utf-8'))
    return {m: {n: re.compile(r'\b(?:%s)' % r) for n, r in v.items()} for m, v in d.items()}


class Materia:
    def __init__(self, ficha, dic):
        self.topicos = ficha['topicos']
        n = len(self.topicos)
        docs = []
        for t in self.topicos:
            d = collections.Counter()
            for texto, peso in campos(t):
                for x in set(termos(texto)):
                    d[x] += peso
            docs.append(d)
        df = collections.Counter(x for d in docs for x in d)
        self.peso = collections.defaultdict(list)
        for i, d in enumerate(docs):
            for x, f in d.items():
                idf = math.log((n + 0.5) / df[x]) / math.log(n + 0.5)
                self.peso[x].append((i, idf * idf * f / (f + 3) * (1.3 if ' ' in x else 1)))
        nomes = dict(dic.get(ficha['materia'], {}))
        self.veto = nomes.pop('_veto', None)             # enunciado que casa fica sem topico
        falta = set(nomes) - {t['nome'] for t in self.topicos}
        assert not falta, f"{ficha['materia']}: dica para topico que nao existe {falta}"
        self.dicas = [(i, nomes[t['nome']]) for i, t in enumerate(self.topicos) if t['nome'] in nomes]

    def pontuar(self, q, texto_enunciado, texto_alt):
        s = [0.0] * len(self.topicos)
        casados = [0] * len(self.topicos)
        for x, w in q.items():
            for i, p in self.peso.get(x, ()):
                s[i] += w * p
                casados[i] += p > 0.12
        marcado = [0.0] * len(self.topicos)
        for i, r in self.dicas:
            a = {m.group() for m in r.finditer(texto_enunciado)}
            b = {m.group() for m in r.finditer(texto_alt)}
            marcado[i] = min(len(a), 3) + 0.34 * min(len(b - a), 3)
        return s, casados, marcado


def ordenar(s):
    o = sorted(range(len(s)), key=lambda i: -s[i])
    a, b = s[o[0]], s[o[1]] if len(o) > 1 else 0
    return o[0], a, (a - b) / a if a > 0 else 0


def consulta(enunciado, alternativas):
    q = dict.fromkeys(termos(' '.join(alternativas)), 0.4)
    q.update(dict.fromkeys(termos(enunciado), 1.0))
    return q


def reservar(enunciado):
    """Holdout fixo de 10% por enunciado normalizado, incluindo duplicatas."""
    chave = re.sub('[^a-z0-9]', '', plano(enunciado))
    return int(hashlib.sha256(chave.encode()).hexdigest()[:8], 16) % 10 == 0


_GRAMATICA = {'Pontuação', 'Regência e Crase', 'Concordância Verbal e Nominal', 'Ortografia, Acentuação e Formação de Palavras'}
_ANALISE = {'Coesão, Coerência e Conectivos', 'Semântica, Vocabulário e Figuras', 'Funções Sintáticas da Oração', 'Coordenação e Subordinação'}
# Quando dois tópicos casam, o mais geral cede ao ponto específico cobrado.
PREFERIR = (
    ('Compreensão e Interpretação de Texto', _GRAMATICA | _ANALISE | {'Reescrita e Paralelismo', 'Classes de Palavras, Verbos e Pronomes', 'Tipologia, Gêneros e Discurso'}),
    ('Reescrita e Paralelismo', _GRAMATICA),
    ('Classes de Palavras, Verbos e Pronomes', _GRAMATICA | _ANALISE | {'Reescrita e Paralelismo'}),
    ('Semântica, Vocabulário e Figuras', {'Reescrita e Paralelismo'}),
    ('Coesão, Coerência e Conectivos', {'Reescrita e Paralelismo', 'Pontuação'}),
)


# Pergunta sobre o conteúdo do texto, sem falar da língua: é interpretação.
LEITURA = re.compile(r'\b(?:o autor|a autora|para o autor|o texto|no texto|do texto|nos textos|os textos|narrador|o poeta|o eu lirico|nesse texto|neste texto|a cronica|o cartum|a charge|a tirinha|o anuncio|a campanha|os dois textos|o cronista|o enunciador|a reportagem|a noticia|a entrevista)\b')
METALINGUAGEM = re.compile(r'\b(?:palavra|vocabul|termo|expressao|frase|oracao|periodo|verb|pronome|substitu|correc|correto emprego|gramati|linguisti|linguage|virgula|'
                           r'sentido|figura|genero|tipolog|narrativ|descritiv|argumentativ|dissertativ|estrutur|literatur|romantis|modernis|arcadis|parnasian|'
                           r'simbolis|realis|barroc|emprego|segmento|trecho|forma|nivel de|coesa|coeren|paragrafo que|palavras)')


@functools.lru_cache(maxsize=1)
def regras_portugues():
    return dicas()['Língua Portuguesa']


def portugues(comando, alternativas, ce):
    """Só comandos explícitos. Menções concorrentes exigem abstenção."""
    if re.search(r'�|\[[A-E]\]|\b[a-e]\)\s|(?:^|\s)III[. -]|Pág\.', comando):
        return None
    texto = plano(comando[-CAUDA:]).strip()
    if re.search(r'julgue .{0,45}itens?.{0,90}\.$|(?:^|\s)(?:oficio|mrpr|manual de redacao)\b', texto):
        return None
    if re.search(r'manual de redacao|redacao oficial|cartao de respostas|\[a\]|\(a\).+\(b\)', texto, re.S):
        return None
    # Eliminar o contexto introdutório de julgamentos independentes.
    texto = re.split(r'julgue (?:o|os) ite(?:m|ns)[^.]*\.\s*|\n\s*\n', texto)[-1] or texto
    # o comando fica no fim: a última frase decide antes do parágrafo inteiro
    ultima = re.split(r'(?<=[.!?])\s+(?=\S)|\n+', texto)[-1]
    return escolher(ultima) or escolher(texto) or (LEITURA.search(texto) and not METALINGUAGEM.search(texto)
                                                 and not regras_casam(texto) and 'Compreensão e Interpretação de Texto' or None)


def regras_casam(texto):
    return {nome for nome, regra in regras_portugues().items() if regra.search(texto)}


def escolher(texto):
    candidatos = regras_casam(texto)
    for geral, especificos in PREFERIR:
        if geral in candidatos and candidatos & especificos:
            candidatos.discard(geral)
    return candidatos.pop() if len(candidatos) == 1 else None


def classificar(banco, fichas):
    dic = dicas()
    ms = {f['materia']: Materia(f, dic) for f in json.loads(Path(fichas).read_text(encoding='utf-8'))}
    db = sqlite3.connect(f'file:{Path(banco).as_posix()}?mode=ro', uri=True)
    linhas = db.execute("""SELECT q.id, m.nome, q.enunciado, q.alternativas, q.ce FROM questao q
                           JOIN materia m ON m.id=q.materia WHERE q.gabarito<>'X' ORDER BY q.id""").fetchall()
    saida, pendentes = {}, []
    centro = collections.defaultdict(collections.Counter)   # (materia, topico) -> termos das seguras
    total = collections.Counter()
    for qid, mat, enun, alt, ce in linhas:
        m = ms.get(mat)
        if not m:
            continue
        alts = json.loads(alt or '[]')
        if mat in EXIGE_DICA:
            nome = portugues(enun, alts, ce)
            if nome:
                indice = next(j for j, t in enumerate(m.topicos) if t['nome'] == nome)
                saida[qid] = (mat, indice)
            continue
        q = consulta(enun, alts)
        comando = plano(enun)
        s, casados, marcado = m.pontuar(q, comando, plano(' \n '.join(alts)))
        mi, ma, mm = ordenar(marcado)
        i, a, margem = ordenar(s)
        topo = None
        if m.veto and m.veto.search(plano(enun)):
            continue
        if ma >= 1 and mm >= 0.5:                       # dica clara; o BM25 nao pode apontar longe
            if i == mi or s[mi] >= 0.45 * a or ma >= 2:
                topo = mi
        elif ma == 0 and a >= 1.0 and margem >= 0.4 and casados[i] >= 3:
            topo = i
        if topo is None:
            comb = [x + 1.2 * y for x, y in zip(s, marcado)]
            pendentes.append((qid, mat, q, comb, casados))
        else:
            saida[qid] = (mat, topo)
            if reservar(enun):
                continue
            centro[mat, topo].update(q.keys())
            total[mat, topo] += 1
    # segunda passada: centroides das atribuicoes seguras precisam concordar com o BM25
    vet = {}
    for mat, m in ms.items():
        n = len(m.topicos)
        df = collections.Counter(x for i in range(n) for x in centro[mat, i])
        for i in range(n):
            c = total[mat, i]
            if c < 8:
                continue
            todos = sum(total[mat, j] for j in range(n))
            v = {}
            for x, f in centro[mat, i].items():
                if f < 3:
                    continue
                fora = sum(centro[mat, j][x] for j in range(n) if j != i)
                p, o = f / c, fora / max(todos - c, 1)
                if p > 2 * o:
                    v[x] = math.log((p + 0.002) / (o + 0.002)) * math.sqrt(p) / (1 + 0.15 * df[x])
            norma = math.sqrt(sum(y * y for y in v.values())) or 1
            vet[mat, i] = {x: y / norma for x, y in v.items()}
    for qid, mat, q, comb, casados in pendentes:
        n = len(ms[mat].topicos)
        sim = [sum(w * vet.get((mat, i), {}).get(x, 0) for x, w in q.items()) for i in range(n)]
        j, a, mj = ordenar(sim)
        i, b, mi = ordenar(comb)
        if (i == j and b >= 0.26 and a >= 0.07 and casados[i] >= 1
                or b >= 0.42 and mi >= 0.26 and casados[i] >= 1
                or a >= 0.25 and mj >= 0.40 and b > 0 and comb[j] >= 0.45 * b):
            if a >= 0.25 and mj >= 0.40 and mi < 0.26:
                i = j
            saida[qid] = (mat, i)
    ids = {k: ms[m].topicos[i]['id'] for k, (m, i) in saida.items()}
    cont = collections.Counter(mat for _, mat, _, _, _ in linhas)
    atr = collections.Counter(mat for mat, _ in saida.values())
    return ids, {m: (atr[m], cont[m]) for m in cont}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--banco', default=RAIZ / 'app/src-tauri/acervo/acervo.db')
    ap.add_argument('--fichas', default=RAIZ / 'conteudo/fichas.json')
    ap.add_argument('--saida', required=True)
    a = ap.parse_args()
    ids, cob = classificar(a.banco, a.fichas)
    Path(a.saida).parent.mkdir(parents=True, exist_ok=True)
    Path(a.saida).write_text(json.dumps({str(k): v for k, v in sorted(ids.items())}, separators=(',', ':')),
                             encoding='utf-8')
    Path(a.saida).with_name('cobertura_topicos.json').write_text(
        json.dumps({m: {'atribuidas': x, 'ativas': t} for m, (x, t) in sorted(cob.items())}, ensure_ascii=False,
                   indent=1), encoding='utf-8')
    com = sum(t for m, (x, t) in cob.items() if x)
    print(f'{len(ids)} atribuidas de {sum(t for _, t in cob.values())} ativas; '
          f'{len(ids) / com:.1%} nas materias com ficha')


if __name__ == '__main__':
    main()
