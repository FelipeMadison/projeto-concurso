"""Separa o acervo completo nos dois arquivos que se distribuem. A origem so e lida.

  python ferramentas/montagem/pacotes.py material app/src-tauri/acervo/acervo.db app/src-tauri/acervo/material.db
  python ferramentas/montagem/pacotes.py questoes app/src-tauri/acervo/acervo.db app/instalador/acervo-questoes.db --ordem 1
"""
import argparse
import hashlib
import os
import sqlite3
from contextlib import closing
from pathlib import Path

# textos das bancas (propostas de redacao) ficam so no acervo
SEM_PROPOSTAS = "chave NOT LIKE 'proposta:%' AND chave <> 'propostas'"
SOMBRAS = ('data', 'idx', 'docsize', 'config')  # o indice sem conteudo so se copia pelas tabelas internas


def sha256(arq):
    with open(arq, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def somente_leitura(arq):
    return Path(arq).resolve().as_uri() + '?mode=ro'


def preparar(origem, saida):
    origem, saida = Path(origem), Path(saida)
    if not origem.is_file():
        raise SystemExit(f'Não achei {origem}.')
    if saida.exists() and os.path.samefile(origem, saida):
        raise SystemExit('A saída não pode ser o próprio acervo.')
    saida.parent.mkdir(parents=True, exist_ok=True)
    tmp = saida.with_name(saida.name + '.parcial')
    tmp.unlink(missing_ok=True)
    return origem, saida, tmp


def material(origem, saida, versao=None):
    origem, saida, tmp = preparar(origem, saida)
    with closing(sqlite3.connect(tmp.resolve().as_uri(), uri=True, isolation_level=None)) as d:
        d.execute('PRAGMA page_size=8192')
        d.execute('ATTACH ? AS o', (somente_leitura(origem),))
        d.execute('BEGIN')
        for (sql,) in d.execute("SELECT sql FROM o.sqlite_master WHERE name IN ('material','artigo','busca_lei') ORDER BY name<>'artigo', name").fetchall():
            d.execute(sql)
        d.execute('CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL)')
        d.execute(f'INSERT INTO material SELECT chave,valor FROM o.material WHERE {SEM_PROPOSTAS} ORDER BY chave')
        d.execute('INSERT INTO artigo SELECT * FROM o.artigo ORDER BY id')
        for s in SOMBRAS:
            d.execute(f'DELETE FROM busca_lei_{s}')
            d.execute(f'INSERT INTO busca_lei_{s} SELECT * FROM o.busca_lei_{s}')
        if versao is None:  # mesma entrada, mesma versao
            h = hashlib.sha256()
            for linha in d.execute('SELECT chave,valor FROM material ORDER BY chave'):
                h.update(repr(linha).encode())
            for linha in d.execute('SELECT id,lei,ordem,texto FROM artigo ORDER BY id'):
                h.update(repr(linha).encode())
            versao = h.hexdigest()[:12]
        d.execute("INSERT INTO meta VALUES('material_versao',?)", (versao,))
        d.execute('COMMIT')
        d.execute('DETACH o')
        d.execute('VACUUM')
    os.replace(tmp, saida)
    return versao


def questoes(origem, saida, versao=None, ordem=None):
    origem, saida, tmp = preparar(origem, saida)
    versao = versao or sha256(origem)[:12]
    with closing(sqlite3.connect(somente_leitura(origem), uri=True)) as o:
        o.execute('VACUUM INTO ?', (str(tmp),))  # copia ja compactada, sem carregar na memoria
    with closing(sqlite3.connect(tmp)) as d:
        with d:
            marcas = [('acervo_versao', versao), ('acervo_formato', '1')]
            if ordem is not None:  # o aplicativo só adota o do instalador se a ordem for maior
                marcas.append(('acervo_ordem', str(ordem)))
            d.executemany('INSERT OR REPLACE INTO meta VALUES(?,?)', marcas)
    os.replace(tmp, saida)
    return versao


def ordem_de(arq):
    """A ordem de publicação gravada no arquivo; sem arquivo ou sem marca, 0."""
    if not Path(arq).is_file():
        return 0
    with closing(sqlite3.connect(somente_leitura(arq), uri=True)) as d:
        achado = d.execute("SELECT valor FROM meta WHERE nome='acervo_ordem'").fetchone()
    return int(achado[0]) if achado else 0


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('o_que', choices=['material', 'questoes'])
    p.add_argument('origem')
    p.add_argument('saida')
    p.add_argument('--versao', help='texto mostrado no aplicativo; sem isto, sai do conteúdo')
    p.add_argument('--ordem', type=int, help='questoes: obrigatório; número que cresce a cada acervo publicado')
    a = p.parse_args(argv)
    if a.o_que == 'questoes':
        # o instalador só troca o acervo da pessoa por um de ordem maior: sem ela, ou repetida, a versão nova não chega
        antes = max(ordem_de(a.origem), ordem_de(a.saida))
        if a.ordem is None or a.ordem <= antes:
            p.error(f'--ordem é obrigatório e tem de ser maior que {antes}.')
    if a.o_que == 'material':
        v = material(a.origem, a.saida, a.versao)
    else:
        v = questoes(a.origem, a.saida, a.versao, a.ordem)
    n = Path(a.saida).stat().st_size
    print(f'{a.saida}\n  versão  {v}\n  tamanho {n} bytes ({n / 1048576:.1f} MB)\n  SHA-256 {sha256(a.saida)}')


if __name__ == '__main__':
    main()
