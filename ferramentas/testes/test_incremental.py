import json
import sqlite3

from test_ferramentas import _criar_acervo_base


def test_anulada_estavel_em_duas_atualizacoes(tmp_path):
    import incremental
    db = tmp_path / "base.db"
    _criar_acervo_base(db)
    with sqlite3.connect(db) as con:
        con.execute("INSERT INTO questao VALUES(3,1,NULL,'Antiga anulada','[]','X',1,0,NULL,NULL)")
        con.execute("INSERT INTO item VALUES(1,3,3,'Antiga')")
    for n in [1, 2]:
        entrada = tmp_path / "provas.jsonl"
        entrada.write_text(json.dumps({"uid": f"extra-{n}", "nome": f"Extra {n}", "alt": "ABCDE", "col": 0, "banca": "Teste", "orgao": "Teste", "ano": 2026,
            "q": [{"n": 1, "enunciado": f"Qual a finalidade do documento de arquivo tipo {n}?",
                   "alternativas": list("ABCDE"), "gabarito": "A"}]}), encoding="utf8")
        assert incremental.aplicar(db, [entrada])["questoes_validas_inseridas"] == 1
        with sqlite3.connect(db) as con:
            assert con.execute("SELECT questao FROM item WHERE prova=1 AND numero=3").fetchone() == (10_000_000,)
            assert con.execute("SELECT rowid FROM busca WHERE busca MATCH 'anulada'").fetchone() == (10_000_000,)
