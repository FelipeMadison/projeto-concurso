"""Dá matéria às questões que estão sem. Nunca troca uma matéria que já existe, nem o número ou o texto da questão.

  python -X utf8 ferramentas/montagem/reclassificar.py <cópia do acervo.db> <materias.json>

O arquivo traz {"número da questão": "nome da matéria"}, só com matérias que o acervo já tem.
"""
import json
import sqlite3
import sys
from contextlib import closing
from pathlib import Path


def aplicar(acervo, novas):
    with closing(sqlite3.connect(Path(acervo).resolve().as_uri() + '?mode=rw', uri=True)) as d, d:
        ids = {nome: i for i, nome in d.execute('SELECT id,nome FROM materia')}
        estranhas = sorted(set(novas.values()) - set(ids))
        if estranhas:
            raise SystemExit(f'Matérias que o acervo não tem: {", ".join(estranhas)}.')
        indice = json.loads(d.execute("SELECT valor FROM meta WHERE nome='indice'").fetchone()[0])
        lugar = {nome: i for i, nome in enumerate(indice['materias'])}
        vazias = {i for i, in d.execute('SELECT id FROM questao WHERE materia IS NULL')}
        feitas = 0
        for q, nome in sorted((int(q), nome) for q, nome in novas.items()):
            if q not in vazias:
                continue
            d.execute('UPDATE questao SET materia=? WHERE id=?', (ids[nome], q))
            if q <= len(indice['m']):  # as anuladas ficam fora da lista
                indice['m'][q - 1] = lugar[nome]
            feitas += 1
        d.execute("UPDATE meta SET valor=? WHERE nome='indice'", (json.dumps(indice, ensure_ascii=False, separators=(',', ':')),))
    return feitas


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    pedidas = json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
    print(aplicar(sys.argv[1], pedidas), 'de', len(pedidas), 'questões ganharam matéria')
