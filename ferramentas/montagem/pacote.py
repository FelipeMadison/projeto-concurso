"""Delta PCQ1 de arquivos SQLite fechados, sem WAL pendente.

python pacote.py gerar base.db nova.db atualizacao.pcq
python pacote.py gerar base.db novas.jsonl atualizacao.pcq
python pacote.py aplicar base.db atualizacao.pcq saida.db

Cabeçalho seguido de gzip com uma marca por bloco (0 copia, 1 substitui).
O hash verifica integridade e versão da base, não a autoria do pacote.
"""
import argparse
import gzip
import hashlib
import shutil
import sqlite3
import struct
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

CAB = struct.Struct("<4s32s32sQ")
BLOCO = 8192
MAXIMO = 16 << 30


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").digest()


def validar(path):
    if Path(str(path) + "-wal").exists():
        raise ValueError("Feche o banco e consolide o WAL antes de continuar")
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as con:
        con.execute("PRAGMA trusted_schema=OFF")
        if con.execute("SELECT 1 FROM sqlite_schema WHERE type IN ('view','trigger')").fetchone():
            raise ValueError("Esquema de acervo não permitido")
        if con.execute("PRAGMA quick_check(1)").fetchone() != ("ok",):
            raise ValueError("Acervo corrompido")
        if not con.execute("SELECT 1 FROM meta WHERE nome='indice'").fetchone():
            raise ValueError("Índice ausente")
        con.execute("SELECT id FROM questao LIMIT 1")
        con.execute("SELECT rowid FROM busca WHERE busca MATCH 'teste' LIMIT 1")


def gerar(base, entrada, destino):
    base, entrada, destino = map(Path, (base, entrada, destino))
    validar(base)
    with TemporaryDirectory(dir=destino.parent) as pasta:
        nova = entrada
        if entrada.suffix.lower() == ".jsonl":
            import incremental
            nova = Path(pasta) / "nova.db"
            shutil.copyfile(base, nova)
            incremental.aplicar(nova, [entrada])
        validar(nova)
        tamanho = nova.stat().st_size
        if not 0 < tamanho <= MAXIMO:
            raise ValueError("Tamanho inválido")
        tmp = Path(pasta) / "delta"
        with tmp.open("wb") as out, base.open("rb") as a, nova.open("rb") as b:
            out.write(CAB.pack(b"PCQ1", digest(base), digest(nova), tamanho))
            with gzip.GzipFile(fileobj=out, mode="wb", mtime=0) as z:
                while bloco := b.read(BLOCO):
                    z.write(bytes([0]) if bloco == a.read(len(bloco)) else bytes([1]) + bloco)
        destino.hardlink_to(tmp)


def aplicar(base, pacote, destino):
    base, pacote, destino = map(Path, (base, pacote, destino))
    validar(base)
    with TemporaryDirectory(dir=destino.parent) as pasta, pacote.open("rb") as arquivo:
        tmp = Path(pasta) / "nova.db"
        cab = arquivo.read(CAB.size)
        if len(cab) != CAB.size:
            raise ValueError("Cabeçalho truncado")
        magic, antes, depois, tamanho = CAB.unpack(cab)
        if magic != b"PCQ1" or not 0 < tamanho <= MAXIMO or digest(base) != antes:
            raise ValueError("Pacote inválido ou base incompatível")
        with gzip.GzipFile(fileobj=arquivo, mode="rb") as z, base.open("rb") as a, tmp.open("wb") as out:
            for pos in range(0, tamanho, BLOCO):
                n = min(BLOCO, tamanho - pos)
                marca = z.read(1)
                bloco = a.read(n)
                if marca == bytes([1]):
                    bloco = z.read(n)
                if marca not in (bytes([0]), bytes([1])) or len(bloco) != n:
                    raise ValueError("Bloco inválido")
                out.write(bloco)
            if z.read(1):
                raise ValueError("Dados extras")
        if digest(tmp) != depois:
            raise ValueError("Hash incorreto")
        validar(tmp)
        destino.hardlink_to(tmp)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("acao", choices=["gerar", "aplicar"])
    parser.add_argument("base", type=Path)
    parser.add_argument("entrada", type=Path)
    parser.add_argument("destino", type=Path)
    args = parser.parse_args()
    (gerar if args.acao == "gerar" else aplicar)(args.base, args.entrada, args.destino)
