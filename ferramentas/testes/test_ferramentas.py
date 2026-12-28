"""Testes unitarios (TDD) das ferramentas da Frente 3: inep, pdf_para_md, assimilar_telegram e incremental."""
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pymupdf
import pytest

COLETA = Path(__file__).resolve().parents[1] / 'coleta'


# =====================================================================
# 1. pdf_para_md.py
# =====================================================================
def _criar_pdf_uma_coluna(path: Path) -> None:
    doc = pymupdf.open()
    pg = doc.new_page(width=595, height=842)
    pg.insert_text((50, 70), "DIREITO CONSTITUCIONAL", fontsize=16)
    pg.insert_text((50, 110), "Art. 5o Todos sao iguais perante a lei.", fontsize=11)
    # Desenha tabela simples (linhas + celulas)
    x0, y0, w, h = 50, 150, 200, 24
    dados = [["Principio", "Artigo"], ["Legalidade", "Art. 5 II"], ["Impessoalidade", "Art. 37"]]
    for r, row in enumerate(dados):
        for c, val in enumerate(row):
            rect = pymupdf.Rect(x0 + c * w, y0 + r * h, x0 + (c + 1) * w, y0 + (r + 1) * h)
            pg.draw_rect(rect, color=(0, 0, 0), width=0.7)
            pg.insert_text((rect.x0 + 6, rect.y0 + 16), val, fontsize=10)
    doc.save(path)
    doc.close()


def _criar_pdf_duas_colunas(path: Path) -> None:
    doc = pymupdf.open()
    pg = doc.new_page(width=595, height=842)
    # Coluna esquerda
    pg.insert_text((45, 80), "COLUNA_ESQ_LINHA_1 primeiro bloco esquerda", fontsize=11)
    pg.insert_text((45, 100), "COLUNA_ESQ_LINHA_2 segundo bloco esquerda", fontsize=11)
    pg.insert_text((45, 120), "COLUNA_ESQ_LINHA_3 terceiro bloco esquerda", fontsize=11)
    # Coluna direita
    pg.insert_text((320, 80), "COLUNA_DIR_LINHA_1 primeiro bloco direita", fontsize=11)
    pg.insert_text((320, 100), "COLUNA_DIR_LINHA_2 segundo bloco direita", fontsize=11)
    pg.insert_text((320, 120), "COLUNA_DIR_LINHA_3 terceiro bloco direita", fontsize=11)
    doc.save(path)
    doc.close()


def _criar_pdf_escaneado(path: Path) -> None:
    from PIL import Image
    import io

    img = Image.new("RGB", (200, 200), (220, 220, 220))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    doc = pymupdf.open()
    pg = doc.new_page(width=595, height=842)
    pg.insert_image(pymupdf.Rect(50, 50, 500, 700), stream=buf.getvalue())
    doc.save(path)
    doc.close()


def test_pdf_para_md_uma_coluna_e_tabela(tmp_path):
    import pdf_para_md

    pdf = tmp_path / "constitucional.pdf"
    _criar_pdf_uma_coluna(pdf)
    md = pdf_para_md.converter_arquivo(pdf)
    assert "DIREITO CONSTITUCIONAL" in md
    assert "Todos sao iguais perante a lei" in md
    assert "| Principio | Artigo |" in md
    assert "| Legalidade |" in md and "5" in md
    assert "| Impessoalidade |" in md and "37" in md


# =====================================================================
# 4. inep.py (cabecas para 2005, 2007, 2009 e ENEM 2026 D2)
# =====================================================================
def _mk_linha(t, pg=1, x=30.0, m=30.0, y=100.0):
    return dict(x=x, y=y, x2=x + 200, t=t, a=y - 10, b=y + 2, s=10, ruim=False, s0=10, xs=[x], pg=pg, m=m, novo=False, c0=0, c1=500, risco=False, gap=12, mg=12, ord=0)


def test_inep_cabecas_enem_2026_espacado():
    import inep

    g = {n: "A" for n in range(91, 101)}
    ls = []
    for n in range(91, 101):
        titulo = f"QUESTãO {n}" if n < 95 else f"Q U ES T Ã O {n}"
        ls.append(_mk_linha(titulo))
        ls.append(_mk_linha(f"Enunciado da questao {n} sobre fisica."))
    cab = inep.cabecas(ls, g)
    assert set(cab.values()) == set(g.keys())


def test_inep_cabecas_enade_2005_com_salto():
    import inep

    g = {n: "B" for n in [1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 14, 16, 17, 18]}
    ls = []
    # 1..7, depois 1..3 discursivas (sem (A)), depois 8..14, pula 15, continua 16..18
    for n in [1, 2, 3, 4, 5, 6, 7]:
        ls.extend([_mk_linha(str(n)), _mk_linha("Enunciado"), _mk_linha("(A) op1"), _mk_linha("(B) op2")])
    for n in [1, 2, 3]:
        ls.extend([_mk_linha(str(n)), _mk_linha("Discursiva sem opcoes")])
    for n in [8, 9, 10, 11, 12, 13, 14, 16, 17, 18]:
        ls.extend([_mk_linha(str(n)), _mk_linha("Enunciado"), _mk_linha("(A) op1"), _mk_linha("(B) op2")])
    cab = inep.cabecas(ls, g)
    assert len(set(cab.values()) & set(g.keys())) >= 12


def test_inep_cabecas_enade_2007_sem_numeros_em_texto():
    import inep

    g = {n: "C" for n in range(1, 9)}
    ls = []
    for n in range(1, 9):
        ls.append(_mk_linha(f"Texto base da questao {n} de formacao geral."))
        ls.append(_mk_linha("(A) Primeira alternativa."))
        ls.append(_mk_linha("(B) Segunda alternativa."))
        ls.append(_mk_linha("(C) Terceira alternativa."))
        ls.append(_mk_linha("(D) Quarta alternativa."))
        ls.append(_mk_linha("(E) Quinta alternativa."))
    cab = inep.cabecas(ls, g)
    assert set(cab.values()) == set(g.keys())


def test_inep_cabecas_enade_2009_ocr_sem_espaco():
    import inep

    g = {n: "D" for n in range(1, 11)}
    ls = []
    for n in range(1, 11):
        ls.append(_mk_linha(f"QUESTAO{n:02d}:"))
        ls.append(_mk_linha(f"Enunciado OCR da questao {n}."))
    cab = inep.cabecas(ls, g)
    assert set(cab.values()) == set(g.keys())


def test_pdf_para_md_duas_colunas_ordem_leitura(tmp_path):
    import pdf_para_md

    pdf = tmp_path / "duas_colunas.pdf"
    _criar_pdf_duas_colunas(pdf)
    md = pdf_para_md.converter_arquivo(pdf)
    pos_esq_3 = md.index("COLUNA_ESQ_LINHA_3")
    pos_dir_1 = md.index("COLUNA_DIR_LINHA_1")
    assert pos_esq_3 < pos_dir_1


def test_pdf_para_md_aviso_pagina_escaneada(tmp_path):
    import pdf_para_md

    pdf = tmp_path / "scan.pdf"
    _criar_pdf_escaneado(pdf)
    md = pdf_para_md.converter_arquivo(pdf)
    assert "escaneada" in md.lower()


def test_pdf_para_md_docx_html_txt_e_cli(tmp_path):
    from docx import Document

    in_dir = tmp_path / "entrada"
    out_dir = tmp_path / "saida"
    in_dir.mkdir()

    # DOCX
    d = Document()
    d.add_heading("Resumo Administrativo", level=1)
    d.add_paragraph("Ato administrativo possui presuncao de legitimidade.")
    d.save(in_dir / "resumo.docx")

    # HTML
    (in_dir / "lei.html").write_text(
        "<html><body><h1>Lei 8.112</h1><p>Art. 1o Esta Lei institui o regime juridico.</p></body></html>",
        encoding="utf-8",
    )

    # TXT
    (in_dir / "notas.txt").write_text("Topico 1\nConteudo de estudo limpo.\n", encoding="utf-8")

    proc = subprocess.run(
        [sys.executable, "-X", "utf8", str(COLETA / "pdf_para_md.py"), str(in_dir), str(out_dir)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    assert "Resumo Administrativo" in (out_dir / "resumo.md").read_text(encoding="utf-8")
    assert "Lei 8.112" in (out_dir / "lei.md").read_text(encoding="utf-8")
    assert "Conteudo de estudo limpo." in (out_dir / "notas.md").read_text(encoding="utf-8")


# =====================================================================
# 2. assimilar_telegram.py
# =====================================================================
def test_assimilar_telegram_export_classifica_e_deduplica(tmp_path):
    import assimilar_telegram

    tg_dir = tmp_path / "export_tg"
    files_dir = tg_dir / "files"
    files_dir.mkdir(parents=True)

    # 1. PDF de prova objetiva
    prova_pdf = files_dir / "prova_cebraspe.pdf"
    doc = pymupdf.open()
    pg = doc.new_page()
    pg.insert_text(
        (45, 60),
        "QUESTAO 1\nAssinale a alternativa correta sobre direito administrativo.\n"
        "(A) Principio da legalidade.\n(B) Principio da impessoalidade.\n"
        "(C) Principio da moralidade.\n(D) Principio da publicidade.\n"
        "GABARITO: 1-A\n",
        fontsize=11,
    )
    doc.save(prova_pdf)
    doc.close()

    # 2. Copia duplicada exata da prova (mesmo SHA-256)
    dup_pdf = files_dir / "prova_cebraspe_copia.pdf"
    dup_pdf.write_bytes(prova_pdf.read_bytes())

    # 3. TXT de lei/resumo
    lei_txt = files_dir / "constituicao_art5.txt"
    lei_txt.write_text(
        "Lei seca e resumo\nArt. 5o Todos sao iguais perante a lei, sem distincao de qualquer natureza.\n"
        "Art. 37. A administracao publica direta e indireta obedecera aos principios de legalidade.",
        encoding="utf-8",
    )

    # 4. TXT de proposta discursiva
    disc_txt = files_dir / "discursiva_pf.txt"
    disc_txt.write_text(
        "PROVA DISCURSIVA - POLICIAL FEDERAL\n"
        "Redija um texto dissertativo de ate 30 linhas acerca da seguranca publica e do papel da Policia Federal.\n"
        "Padrao de resposta: O candidato deve abordar os quesitos avaliados no art. 144 da CF.",
        encoding="utf-8",
    )

    result_json = {
        "name": "Canal Concursos",
        "messages": [
            {"id": 1, "date": "2026-12-01T10:00:00", "text": "Prova nova", "file": "files/prova_cebraspe.pdf"},
            {"id": 2, "date": "2026-12-01T10:01:00", "text": "Repost prova", "file": "files/prova_cebraspe_copia.pdf"},
            {"id": 3, "date": "2026-12-01T10:02:00", "text": "Lei seca", "file": "files/constituicao_art5.txt"},
            {"id": 4, "date": "2026-12-01T10:03:00", "text": "Discursiva", "file": "files/discursiva_pf.txt"},
        ],
    }
    (tg_dir / "result.json").write_text(json.dumps(result_json, ensure_ascii=False), encoding="utf-8")

    out_dir = tmp_path / "pacote"
    res = assimilar_telegram.assimilar_export(tg_dir, out_dir)
    assert res["total_arquivos"] == 4
    assert res["duplicados_ignorados"] == 1
    assert res["unicos"] == 3
    assert res["por_classe"]["prova"] == 1
    assert res["por_classe"]["lei_resumo"] == 1
    assert res["por_classe"]["discursiva"] == 1
    assert (out_dir / "pacote_telegram.json").exists()
    pacote = json.loads((out_dir / "pacote_telegram.json").read_text(encoding="utf-8"))
    assert len(pacote["itens"]) == 3


def test_assimilar_telegram_filtro_extensao_e_tamanho():
    import assimilar_telegram

    assert assimilar_telegram.arquivo_permitido("prova.pdf", 2 * 1024 * 1024, max_mb=10) is True
    assert assimilar_telegram.arquivo_permitido("video.mp4", 1 * 1024 * 1024, max_mb=10) is False
    assert assimilar_telegram.arquivo_permitido("enorme.pdf", 25 * 1024 * 1024, max_mb=10) is False


# =====================================================================
# 3. incremental.py
# =====================================================================
def _criar_acervo_base(db_path: Path) -> None:
    d = sqlite3.connect(db_path)
    d.executescript(
        """
        PRAGMA page_size=8192;
        PRAGMA application_id=0x41435256;
        PRAGMA user_version=1;
        CREATE TABLE prova(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, banca TEXT, orgao TEXT, ano INTEGER, colecao INTEGER NOT NULL, config TEXT NOT NULL, legado TEXT);
        CREATE TABLE questao(id INTEGER PRIMARY KEY, materia INTEGER, apoio INTEGER, enunciado TEXT NOT NULL, alternativas TEXT NOT NULL, gabarito TEXT NOT NULL, ce INTEGER NOT NULL, figura INTEGER NOT NULL, comentario TEXT, h TEXT);
        CREATE TABLE apoio(id INTEGER PRIMARY KEY, texto TEXT NOT NULL);
        CREATE TABLE materia(id INTEGER PRIMARY KEY, nome TEXT NOT NULL);
        CREATE TABLE item(prova INTEGER NOT NULL, numero INTEGER NOT NULL, questao INTEGER NOT NULL, codigo TEXT, PRIMARY KEY(prova,numero)) WITHOUT ROWID;
        CREATE TABLE imagem(id INTEGER PRIMARY KEY, b BLOB NOT NULL);
        CREATE TABLE figura(questao INTEGER NOT NULL, ordem INTEGER NOT NULL, imagem INTEGER NOT NULL, PRIMARY KEY(questao,ordem)) WITHOUT ROWID;
        CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL);
        CREATE VIRTUAL TABLE busca USING fts5(texto, content='', tokenize="unicode61 remove_diacritics 2");
        CREATE INDEX questao_h ON questao(h) WHERE h IS NOT NULL;
        """
    )
    d.execute("INSERT INTO materia VALUES(1, 'Direito Constitucional')")
    cfg1 = json.dumps(dict(nome="Prova Base 2025", primeira=1, quantidade=2, alternativas="ABCD", descontoErro=0, anuladaPontua=True))
    d.execute("INSERT INTO prova VALUES(1, 'uid-base-1', 'Prova Base 2025', 'Inep', 'Enade', 2025, 8, ?, NULL)", (cfg1,))
    h1 = hashlib.sha256(b"enunciado antigo um alt a alt b alt c alt d").hexdigest()[:16]
    h2 = hashlib.sha256(b"enunciado antigo dois alt a alt b alt c alt d").hexdigest()[:16]
    alts = json.dumps(["Alt A", "Alt B", "Alt C", "Alt D"])
    d.execute("INSERT INTO questao VALUES(1, 1, NULL, 'Enunciado antigo um', ?, 'A', 0, 0, NULL, ?)", (alts, h1))
    d.execute("INSERT INTO questao VALUES(2, 1, NULL, 'Enunciado antigo dois', ?, 'B', 0, 0, NULL, ?)", (alts, h2))
    d.execute("INSERT INTO item VALUES(1, 1, 1, 'Enade 2025 nº 1')")
    d.execute("INSERT INTO item VALUES(1, 2, 2, 'Enade 2025 nº 2')")
    d.execute("INSERT INTO busca(rowid, texto) VALUES(1, 'Enunciado antigo um Inep Enade Direito Constitucional')")
    d.execute("INSERT INTO busca(rowid, texto) VALUES(2, 'Enunciado antigo dois Inep Enade Direito Constitucional')")
    ix = dict(
        colecoes=["Concursos", "OAB", "ENEM e Encceja", "Vestibulares", "Carreiras militares", "Residências em saúde", "Escolas técnicas", "Olimpíadas", "Enade"],
        materias=["Direito Constitucional"],
        bancas=["Inep"],
        orgaos=["Enade"],
        provas=[["uid-base-1", "Prova Base 2025", 0, 0, 2025, 8, 2, "ABCD", 1]],
        p=[0, 0],
        n=[1, 2],
        m=[0, 0],
        x=[],
    )
    d.execute("INSERT INTO meta VALUES('indice', ?)", (json.dumps(ix, ensure_ascii=False, separators=(",", ":")),))
    d.commit()
    d.close()


def test_incremental_preserva_ids_deduplica_e_atualiza_indice_fts(tmp_path):
    import incremental

    db_path = tmp_path / "acervo_teste.db"
    _criar_acervo_base(db_path)

    # JSONL com: (1) prova ja existente pelo mesmo uid; (2) prova nova com 1 questao duplicada por h + 2 ineditas (1 CE em prova multipla)
    jsonl_path = tmp_path / "novas.jsonl"
    registros = [
        {
            "uid": "uid-base-1",
            "nome": "Prova Base 2025",
            "banca": "Inep",
            "orgao": "Enade",
            "ano": 2025,
            "col": 8,
            "alt": "ABCD",
            "q": [
                {"n": 1, "enunciado": "Enunciado antigo um", "apoio": None, "alternativas": ["Alt A", "Alt B", "Alt C", "Alt D"], "ce": False, "gabarito": "A", "figura": False}
            ],
        },
        {
            "uid": "uid-nova-2",
            "nome": "Enade 2009: Arquivologia",
            "banca": "Inep",
            "orgao": "Enade",
            "ano": 2009,
            "col": 8,
            "alt": "ABCDE",
            "q": [
                # Duplicada exata da questao 1 (mesmo texto -> mesmo h)
                {"n": 1, "enunciado": "Enunciado antigo um", "apoio": None, "alternativas": ["Alt A", "Alt B", "Alt C", "Alt D"], "ce": False, "gabarito": "A", "figura": False, "materia": "Arquivologia"},
                # Inedita normal
                {"n": 2, "enunciado": "A tabela de temporalidade documental define prazos de guarda arquivistica.", "apoio": None, "alternativas": ["A1", "B1", "C1", "D1", "E1"], "ce": False, "gabarito": "C", "figura": False, "materia": "Arquivologia"},
                # Inedita CE dentro de prova multipla escolha (deve entrar em indice['x'])
                {"n": 3, "enunciado": "Julgue o item sobre arquivologia permanente.", "apoio": None, "alternativas": [], "ce": True, "gabarito": "C", "figura": False, "materia": "Arquivologia"},
            ],
        },
    ]
    jsonl_path.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in registros) + "\n", encoding="utf-8")

    res = incremental.aplicar(db_path, [jsonl_path])
    assert res["provas_ignoradas_uid"] == 1
    assert res["provas_inseridas"] == 1
    assert res["questoes_reaproveitadas_h"] == 1
    assert res["questoes_inseridas"] == 2

    con = sqlite3.connect(db_path)
    # 100% dos IDs antigos preservados
    assert con.execute("SELECT id, uid, nome FROM prova ORDER BY id").fetchall() == [
        (1, "uid-base-1", "Prova Base 2025"),
        (2, "uid-nova-2", "Enade 2009: Arquivologia"),
    ]
    assert con.execute("SELECT prova, numero, questao FROM item WHERE prova=1 ORDER BY numero").fetchall() == [
        (1, 1, 1),
        (1, 2, 2),
    ]
    # Prova nova reaproveita questao 1 no item 1 e cria questoes 3 e 4
    assert con.execute("SELECT prova, numero, questao FROM item WHERE prova=2 ORDER BY numero").fetchall() == [
        (2, 1, 1),
        (2, 2, 3),
        (2, 3, 4),
    ]
    # Busca FTS5 (query exata do acervo.rs)
    achadas = [r[0] for r in con.execute('SELECT rowid FROM busca WHERE busca MATCH \'"temporalidade"* "arquivistica"*\'').fetchall()]
    assert achadas == [3]
    # meta.indice valido e compativel com tabela.ts / acervo.rs
    ix = json.loads(con.execute("SELECT valor FROM meta WHERE nome='indice'").fetchone()[0])
    assert len(ix["provas"]) == 2
    assert ix["provas"][0][0] == "uid-base-1"
    assert ix["provas"][1][0] == "uid-nova-2"
    assert len(ix["p"]) == len(ix["n"]) == len(ix["m"]) == 4
    assert ix["p"][0] == 0 and ix["n"][0] == 1  # questao 1 continua apontando para prova 0 (base)
    assert ix["p"][2] == 1 and ix["n"][2] == 2  # questao 3 aponta para prova 1 (nova), numero 2
    assert ix["x"] == [4]  # questao 4 e CE em prova ABCDE
    assert "Arquivologia" in ix["materias"]

    # Valida compatibilidade com todas as queries SQL usadas pelo backend Rust (acervo.rs)
    itens_p2 = con.execute(
        "SELECT i.numero, i.questao FROM item i JOIN prova p ON p.id=i.prova WHERE p.uid=? ORDER BY i.numero",
        ("uid-nova-2",),
    ).fetchall()
    assert itens_p2 == [(1, 1), (2, 3), (3, 4)]
    textos_p2 = con.execute(
        "SELECT q.id, q.enunciado, a.texto, q.alternativas, q.ce, q.figura, q.comentario IS NOT NULL, m.nome, p.nome, p.banca, p.orgao, p.ano, i.codigo, i.numero, p.uid "
        "FROM questao q LEFT JOIN apoio a ON a.id=q.apoio LEFT JOIN materia m ON m.id=q.materia "
        "JOIN item i ON i.questao=q.id JOIN prova p ON p.id=i.prova WHERE p.uid=? ORDER BY i.numero",
        ("uid-nova-2",),
    ).fetchall()
    assert len(textos_p2) == 3
    assert textos_p2[1][7] == "Arquivologia"
    assert con.execute("SELECT gabarito FROM questao WHERE id=?", (3,)).fetchone()[0] == "C"
    con.close()


def test_incremental_separa_anuladas_normaliza_materia_e_importa_imagens(tmp_path):
    import incremental

    db_path = tmp_path / "acervo_anulada.db"
    _criar_acervo_base(db_path)
    # Adiciona uma questao anulada antiga na posicao 3 (fora da lista p, que tem tamanho 2)
    con = sqlite3.connect(db_path)
    alts = json.dumps(["A", "B", "C", "D"])
    con.execute("INSERT INTO questao VALUES(3, 1, NULL, 'Questao antiga anulada', ?, 'X', 0, 0, NULL, NULL)", (alts,))
    con.execute("INSERT INTO item VALUES(1, 3, 3, 'Enade 2025 nº 3')")
    con.execute("UPDATE prova SET config=? WHERE id=1", (json.dumps(dict(nome="Prova Base 2025", primeira=1, quantidade=3, alternativas="ABCD", descontoErro=0, anuladaPontua=True)),))
    con.commit()
    con.close()

    # Banco de imagens WebP simulado (formato inep_25_imgs.db)
    imgs_db = tmp_path / "imgs.db"
    ci = sqlite3.connect(imgs_db)
    ci.execute("CREATE TABLE im(arq TEXT NOT NULL, pg INTEGER NOT NULL, x0 REAL, y0 REAL, x1 REAL, y1 REAL, b BLOB NOT NULL, PRIMARY KEY(arq, pg, x0, y0, x1, y1))")
    ci.execute("INSERT INTO im VALUES('PROVA_IMG.pdf', 1, 10.0, 20.0, 200.0, 300.0, ?)", (b"WEBP_FAKE_BYTES",))
    ci.commit()
    ci.close()

    jsonl = tmp_path / "lote.jsonl"
    reg_fgv = {
        "base": "fgv_teste_1",
        "nome": "FGV Teste 2026",
        "banca": "FGV",
        "orgao": "TJ",
        "ano": 2026,
        "col": 0,
        "alt": "ABCDE",
        "q": [
            {"n": 1, "enunciado": "Questao valida nova com materia ruidosa de PDF.", "alternativas": ["A", "B", "C", "D", "E"], "ce": False, "gabarito": "B", "materia": "Twinkle, Twinkle, Little Star"},
            {"n": 2, "enunciado": "Questao valida com alias de materia.", "alternativas": ["A", "B", "C", "D", "E"], "ce": False, "gabarito": "C", "materia": "Noções de Direito Administrativo"},
            {"n": 3, "enunciado": "Questao nova anulada pela banca.", "alternativas": ["A", "B", "C", "D", "E"], "ce": False, "gabarito": "X", "materia": "Direito Constitucional"},
        ],
    }
    reg_inep = {
        "p": {"e": "enade", "a": 2005, "p": "https://download.inep.gov.br/download/enade/2005/provas/PROVA_IMG.pdf", "g": "g.pdf"},
        "q": [
            {"n": 1, "enunciado": "Observe o grafico a seguir e assinale a correta.", "apoio": None, "alternativas": ["A1", "B1", "C1", "D1", "E1"], "gabarito": "A", "figura": True, "porque": ["pede"], "areas": [[1, 10.0, 20.0, 200.0, 300.0]]}
        ],
    }
    jsonl.write_text(json.dumps(reg_fgv) + "\n" + json.dumps(reg_inep) + "\n", encoding="utf-8")

    res = incremental.aplicar(db_path, [jsonl], [imgs_db])
    assert res["questoes_validas_inseridas"] == 3
    assert res["questoes_fora_lista_inseridas"] == 1
    assert res["imagens_inseridas"] == 1
    assert res["figuras_vinculadas"] == 1
    assert res["materias_ruido_descartadas"] == 1

    con = sqlite3.connect(db_path)
    ix = json.loads(con.execute("SELECT valor FROM meta WHERE nome='indice'").fetchone()[0])
    # 2 antigas validas + 3 novas validas = 5 na lista; anuladas (antiga + nova) ficam na faixa reservada.
    assert len(ix["p"]) == 5
    assert "Twinkle, Twinkle, Little Star" not in ix["materias"]
    assert "Direito Administrativo" in ix["materias"]
    assert con.execute("SELECT count(*) FROM questao WHERE id<=5 AND gabarito='X'").fetchone()[0] == 0
    assert con.execute("SELECT gabarito FROM questao WHERE id=10000000").fetchone()[0] == "X"
    assert con.execute("SELECT gabarito FROM questao WHERE id=10000001").fetchone()[0] == "X"
    # Item 3 da prova base ainda aponta para a questao anulada antiga (agora id 10000000)
    assert con.execute("SELECT q.enunciado FROM item i JOIN questao q ON q.id=i.questao WHERE i.prova=1 AND i.numero=3").fetchone()[0] == "Questao antiga anulada"
    # Imagem WebP vinculada a questao 5 (Inep)
    assert con.execute("SELECT im.b FROM figura f JOIN imagem im ON im.id=f.imagem WHERE f.questao=5").fetchone()[0] == b"WEBP_FAKE_BYTES"
    con.close()


def test_leis_alteracoes_que_o_texto_compilado_nao_trazia():
    """O Normas.leg.br ainda nao tinha incorporado estas leis; rodar leis.py de novo pode desfaze-las."""
    import json, pathlib, re
    d = {x['sigla']: x['artigos'] for x in json.loads((pathlib.Path(__file__).resolve().parents[2] / 'conteudo' / 'leis.json').read_text(encoding='utf-8'))}

    def art(sigla, n):
        return next(a for _, a in d[sigla] if re.match(rf'Art\. {re.escape(n)}[º°]?(?![\d.]*\d)(?!-[A-Z])', a))

    for sigla, n, trecho in [('CPC', '927', 'III-A'), ('CPC', '988', 'V – em casos excepcionais'), ('CPC', '1.035-A', 'relevante'),
                             ('10741', '94', 'não se aplica a Lei nº 9.099'), ('10741', '99', '8 (oito) a 14'), ('13146', '18', 'dignidade sexual'),
                             ('14133', '44-A', 'capacidade instalada'), ('6015', '53', 'natimorto.'), ('12527', '8º-A', 'serviço social autônomo'),
                             ('13709', '55-A', 'Agência Nacional')]:
        assert trecho in art(sigla, n), (sigla, n)
    assert 'em vigor a partir de 01/01/2027' in art('CLT', '473')
