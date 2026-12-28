import json
import shutil
import sqlite3
import pytest

from test_ferramentas import _criar_acervo_base


def test_assinatura(monkeypatch):
    import publicar
    for valor in ("", "  "):
        monkeypatch.setenv("TAURI_SIGNING_PRIVATE_KEY_PASSWORD", valor)
        with pytest.raises(SystemExit):
            publicar.senha_assinatura()
        assert publicar.senha_assinatura(True) == valor


def test_delta_fts_e_base_incorreta(tmp_path):
    import pacote
    original, nova, saida, pcq = [tmp_path / n for n in ("base.db","nova.db","saida.db","delta.pcq")]
    _criar_acervo_base(original)
    shutil.copyfile(original, nova)
    with sqlite3.connect(nova) as con:
        con.execute("INSERT INTO busca(rowid,texto) VALUES(3,'buscavel')")
    pacote.gerar(original, nova, pcq)
    pacote.aplicar(original, pcq, saida)
    assert saida.read_bytes() == nova.read_bytes()
    with pytest.raises(ValueError):
        pacote.aplicar(nova, pcq, tmp_path / "erro.db")
    pcq.write_bytes(pcq.read_bytes()[:-5])
    with pytest.raises((ValueError, EOFError, OSError)):
        pacote.aplicar(original, pcq, tmp_path / "erro.db")
    assert not (tmp_path / "erro.db").exists()


def test_jsonl(tmp_path):
    import pacote
    base, entrada, pcq, destino = [tmp_path / n for n in ("base.db","q.jsonl","q.pcq","nova.db")]
    _criar_acervo_base(base)
    entrada.write_text(json.dumps({"uid":"nova", "nome":"Teste", "banca":"Teste", "q":[
        {"n":1,"enunciado":"Qual sistema adota escalonamento preemptivo?", "alternativas": list("ABCDE"), "gabarito":"B", "topico":"Processos"}]}))
    pacote.gerar(base, entrada, pcq)
    pacote.aplicar(base, pcq, destino)
    with sqlite3.connect(destino) as con:
        assert con.execute("SELECT topico FROM questao WHERE id=3").fetchone() == ("Processos",)
        assert con.execute("SELECT rowid FROM busca WHERE busca MATCH 'preemptivo'").fetchone() == (3,)
