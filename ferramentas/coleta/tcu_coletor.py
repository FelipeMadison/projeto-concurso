"""Súmulas vigentes e jurisprudência selecionada recente do TCU (dados abertos oficiais)."""
import argparse
import csv
import datetime
import html
import io
import json
import re
import time
import urllib.request
from pathlib import Path

BASE = 'https://sites.tcu.gov.br/dados-abertos/jurisprudencia/arquivos/'
SUMULAS = BASE + 'sumula/sumula.csv'
SELECIONADA = BASE + 'jurisprudencia-selecionada/jurisprudencia-selecionada.csv'
UA = 'Mozilla/5.0 (coleta educada; estudo pessoal; 1 req/s)'
RAIZ = Path(__file__).resolve().parents[2]


def limpar(t):
    t = re.sub(r'(?i)</?(p|br|div|li)\b[^>]*>', ' ', t or '')
    t = html.unescape(re.sub(r'<[^>]+>', '', t))
    return re.sub(r'\s+', ' ', t).strip()


def ler(texto):
    csv.field_size_limit(10 ** 9)
    return csv.DictReader(io.StringIO(texto), delimiter='|')


def registro(tipo, numero, linha, fonte, hoje):
    return {'orgao': 'TCU', 'tipo': tipo, 'numero': numero, 'enunciado': limpar(linha['ENUNCIADO']),
            'area': linha['AREA'], 'materia': linha['TEMA'], 'data': linha['DATASESSAOFORMATADA'],
            'fonte_url': fonte, 'coletado_em': hoje}


def estruturar(sumulas_csv, selecionada_csv, desde, hoje):
    saida = []
    for r in ler(sumulas_csv):
        if r['VIGENTE'] != 'true':
            continue
        reg = registro('sumula', r['NUMERO'], r, SUMULAS, hoje)
        reg['enunciado'] = re.sub(r'^S[ÚU]MULA TCU \d+:\s*', '', reg['enunciado'])
        saida.append(reg)
    for r in ler(selecionada_csv):
        if not r['ANOACORDAO'].isdigit() or int(r['ANOACORDAO']) < desde:
            continue
        numero = f"Acórdão {r['NUMACORDAO']}/{r['ANOACORDAO']}-{r['COLEGIADO']}"
        saida.append(registro('jurisprudencia_selecionada', numero, r, SELECIONADA, hoje))
    return [r for r in saida if r['enunciado']]


def baixar(url):
    pedido = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(pedido, timeout=600) as resposta:
        return resposta.read().decode('utf-8-sig')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--saida', default=str(RAIZ / 'local/trabalho/_trab_100/coleta/jurisprudencia_tcu.json'))
    ap.add_argument('--desde', type=int, default=2023)
    ap.add_argument('--de', help='pasta com sumula.csv e jurisprudencia-selecionada.csv já baixados')
    a = ap.parse_args()
    textos = []
    for url in (SUMULAS, SELECIONADA):
        if a.de:
            textos.append((Path(a.de) / url.rsplit('/', 1)[1]).read_text(encoding='utf-8-sig'))
        else:
            textos.append(baixar(url))
            time.sleep(1)
    regs = estruturar(*textos, a.desde, datetime.date.today().isoformat())
    Path(a.saida).parent.mkdir(parents=True, exist_ok=True)
    Path(a.saida).write_text(json.dumps(regs, ensure_ascii=False, indent=1), encoding='utf-8')
    for tipo in ('sumula', 'jurisprudencia_selecionada'):
        print(tipo, sum(r['tipo'] == tipo for r in regs))


if __name__ == '__main__':
    main()
