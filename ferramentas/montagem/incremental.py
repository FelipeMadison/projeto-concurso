"""Atualizador incremental do acervo.db preservando 100% dos IDs de provas e questoes validas ja publicados.

Uso CLI:
  python -X utf8 incremental.py <acervo.db> <novas1.jsonl> [novas2.jsonl ...] [--imgs <imgs.db>]

Regras inviolaveis:
  - Nunca altera prova.id, prova.uid, item.prova, item.numero ou questao.id das questoes validas antigas (1..old_p_len).
  - Questoes validas (gabarito != 'X' e nao soltas) ocupam sempre 1..len(meta.indice.p).
  - Questoes anuladas ('X') ou soltas (antigas e novas) ficam a partir de 10_000_000, fora da lista/simulados.
  - Materias novas passam por normalizacao canonica contra AREAS + materia existente (nunca polui o filtro com lixo de PDF).
"""
import collections
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import sys
import unicodedata

sys.path.insert(0, str(Path(__file__).resolve().parent))
from conteudo import AREAS
from cursos import curso
from higienizar import higienizar

COLECOES_PADRAO = [
    "Concursos",
    "OAB",
    "ENEM e Encceja",
    "Vestibulares",
    "Carreiras militares",
    "Residências em saúde",
    "Escolas técnicas",
    "Olimpíadas",
    "Enade",
]
ACENTO = {
    ord(a): b
    for g, b in (("áàâãä", "a"), ("éêèë", "e"), ("íìîï", "i"), ("óôõòö", "o"), ("úùûü", "u"), ("ç", "c"))
    for a in g
}
CITA = re.compile(
    r"\b(?:o|a|do|da|no|na|ao|pelo|deste|desse|neste|nesse|segundo|conforme)\s+"
    r"(?:mesmo |referido |próprio |último parágrafo do |segundo parágrafo do |primeiro parágrafo do )?"
    r"(?:texto|poema|crônica)\b(?! (?:a seguir|abaixo|seguinte|que segue|constitucional|legal|da lei|original|normativ|da constituição))"
    r"|\b(?:the|this) (?:text|passage)\b|\bel texto\b|\((?:l|r|linhas?|ref)s?\.? ?\d+|\blinhas? \d+",
    re.I,
)
CANONICAS = {m for ms in AREAS.values() for m in ms}


def fixo(t: str) -> str:
    h = hashlib.sha256(t.encode()).hexdigest()
    return f"{h[:8]}-{h[8:12]}-8{h[13:16]}-a{h[17:20]}-{h[20:32]}"


def simples(s: str) -> str:
    return " ".join("".join(c.lower() for c in s).translate(ACENTO).split())


def h_de(apoio: str | None, enunciado: str, alts: list[str]) -> str | None:
    t = simples(f"{apoio or ''} {enunciado} {' '.join(alts)}")
    return hashlib.sha256(t.encode()).hexdigest()[:16] if len(t.encode()) >= 20 else None


def solta(q: dict) -> bool:
    return not q.get("apoio") and len(q["enunciado"]) < 450 and bool(CITA.search(q["enunciado"]))


def limpo(s: str | None, n: int) -> str:
    return "".join(
        " " if unicodedata.category(c) == "Cc" and c != "\n" else c
        for c in unicodedata.normalize("NFC", s or "").replace("\r\n", "\n")
    ).strip()[:n]


ALIASES_MATERIA = {
    "portugues": "Língua Portuguesa",
    "lingua portuguesa": "Língua Portuguesa",
    "ingles": "Língua Inglesa",
    "lingua inglesa": "Língua Inglesa",
    "espanhol": "Língua Espanhola",
    "lingua espanhola": "Língua Espanhola",
    "matematica": "Matemática",
    "raciocinio logico matematico": "Raciocínio Lógico",
    "raciocinio logico-matematico": "Raciocínio Lógico",
    "raciocinio logico matematico e": "Raciocínio Lógico",
    "matematica financeira e estatistica": "Matemática Financeira",
    "informatica": "Informática",
    "tecnologia da informacao": "Desenvolvimento de Software",
    "fluencia de dados": "Ciência de Dados",
    "contabilidade": "Contabilidade Geral",
    "administracao financeira e": "Administração Financeira e Orçamentária",
    "administracao geral e publica": "Administração Pública",
    "auditoria e controle governamental": "Auditoria",
    "controle e etica na administracao": "Ética no Serviço Público",
    "controle e gestao": "Administração Pública",
    "fundamentos da educacao": "Pedagogia",
    "educacional": "Legislação Educacional",
    "engenharia ambiental": "Meio Ambiente e Saneamento",
    "engenharia sanitaria": "Meio Ambiente e Saneamento",
    "legislacao ambiental": "Direito Ambiental",
    "estatuto da crianca e do adolescente": "Direito da Criança e do Adolescente",
    "saude coletiva": "Saúde Pública e SUS",
    "biomedicina": "Análises Clínicas",
    "fisica medica": "Radiologia",
    "ciencias biologicas": "Biologia",
}


def normalizar_materia(nome: str | None, permitidas: dict[str, str]) -> str | None:
    """Mapeia somente para materias canonicas conhecidas; descarta ruido de cabecalho de PDF."""
    if not nome:
        return None
    bruto = " ".join(nome.split()).strip(" ,.;:-–—")
    if not bruto or len(bruto) < 3:
        return None
    s = simples(bruto)
    if s in permitidas:
        return permitidas[s]
    if s in ALIASES_MATERIA and simples(ALIASES_MATERIA[s]) in permitidas:
        return permitidas[simples(ALIASES_MATERIA[s])]
    sem_noc = re.sub(r"^nocoes (basicas )?(de|do|da|dos|das|sobre) ", "", s).strip()
    if sem_noc in permitidas:
        return permitidas[sem_noc]
    if sem_noc in ALIASES_MATERIA and simples(ALIASES_MATERIA[sem_noc]) in permitidas:
        return permitidas[simples(ALIASES_MATERIA[sem_noc])]
    return None


def _normalizar_registro(reg: dict) -> dict | None:
    """Converte formatos inep.jsonl ou normalizado (Frente 2) para o formato interno."""
    if "erro" in reg or not reg.get("q"):
        return None
    if "uid" in reg or ("nome" in reg and "banca" in reg):
        uid = reg.get("uid") or fixo(reg.get("base") or f"{reg['banca']} {reg['nome']} {reg.get('ano')}")
        qs = []
        vistos_n = set()
        for x in sorted(reg["q"], key=lambda z: z["n"]):
            if x["n"] in vistos_n:
                continue
            vistos_n.add(x["n"])
            alts = [limpo(a, 6000) for a in (x.get("alternativas") or [])]
            qs.append(
                dict(
                    n=x["n"],
                    enunciado=limpo(x["enunciado"], 30000),
                    apoio=limpo(x.get("apoio"), 40000) or None,
                    alternativas=alts,
                    ce=bool(x.get("ce", False)),
                    gabarito=x.get("gabarito") or "X",
                    figura=int(x.get("figura", 0)) if isinstance(x.get("figura"), int) else (1 if x.get("figura") or x.get("fig") else 0),
                    areas=x.get("areas") or [],
                    arq_pdf=None,
                    comentario=limpo(x.get("comentario"), 8000) or None,
                    materia=x.get("materia"),
                    topico=limpo(x.get("topico"), 250) or None,
                    codigo=x.get("codigo"),
                )
            )
        if not qs:
            return None
        alt = reg.get("alt") or ("CE" if all(q["ce"] for q in qs) else "ABCDE" if any(len(q["alternativas"]) == 5 for q in qs) else "ABCD")
        return dict(
            uid=uid,
            nome=reg["nome"][:118],
            abr=reg.get("abr") or f"{reg.get('orgao') or reg['banca']} {reg.get('ano') or ''}".strip(),
            banca=reg["banca"],
            orgao=reg.get("orgao") or reg["banca"],
            ano=reg.get("ano"),
            col=int(reg.get("col", 0)),
            alt=alt,
            primeira=int(reg.get("primeira", 1)),
            q=qs,
        )

    p = reg.get("p") or {}
    if "e" in p and "p" in p:
        ano = p["a"]
        base = p["p"].split("download.inep.gov.br/")[-1]
        arq_pdf = p["p"].rsplit("/", 1)[-1]
        mat_curso = None
        if p["e"] == "enade":
            c, mat_curso = curso(p["p"])
            c = c or Path(p["p"]).stem
            nome, org, col = f"Enade {ano}: {c}", "Enade", 8
        elif p["e"] == "enem":
            nome, org, col = f"ENEM {ano}: {'1º' if '_D1_' in p['p'] else '2º'} dia", "ENEM", 2
        else:
            nome, org, col = f"Revalida {ano}.{2 if re.search(rf'{ano}_2', p['p']) else 1}", "Revalida", 5
        geral = 10 if ano < 2010 else 8
        qs = []
        vistos_n = set()
        for x in sorted(reg["q"], key=lambda z: z["n"]):
            if x["n"] in vistos_n:
                continue
            vistos_n.add(x["n"])
            fora = bool({"linha", "ruim"} & set(x.get("porque") or []))
            alts = [limpo(a, 6000) for a in (x.get("alternativas") or [])]
            fig = bool(x.get("figura")) or fora or not all(alts) or "\ufffd" in (x["enunciado"] + "".join(alts))
            so_img = fora or not all(alts) or "\ufffd" in (x["enunciado"] + "".join(alts))
            fg = p["e"] == "enade" and x["n"] <= geral
            qs.append(
                dict(
                    n=x["n"],
                    enunciado=limpo(x["enunciado"], 30000).replace("\ufffd", " "),
                    apoio=limpo(x.get("apoio"), 40000) or None,
                    alternativas=alts if all(alts) and alts else [],
                    ce=False,
                    gabarito=x["gabarito"],
                    figura=2 if so_img else (1 if fig else 0),
                    areas=x.get("areas") or [],
                    arq_pdf=arq_pdf,
                    comentario=None,
                    materia="Medicina" if col == 5 else (None if fg or col == 2 else mat_curso),
                    codigo=None,
                )
            )
        if not qs:
            return None
        alt = "ABCD" if all(len(y["alternativas"]) <= 4 and y["gabarito"] != "E" for y in qs) else "ABCDE"
        return dict(
            uid=fixo("inep " + base),
            nome=nome[:118],
            abr=f"{org} {ano}",
            banca="Inep",
            orgao=org,
            ano=ano,
            col=col,
            alt=alt,
            primeira=1,
            q=qs,
        )
    return None


def _carregar_imgs_db(imgs_paths: list[str | Path]) -> dict[tuple, bytes]:
    mapa: dict[tuple, bytes] = {}
    for p in imgs_paths:
        if not p or not Path(p).exists():
            continue
        c = sqlite3.connect(str(p))
        for arq, pg, x0, y0, x1, y1, b in c.execute("SELECT arq, pg, x0, y0, x1, y1, b FROM im"):
            mapa[(arq, int(pg), round(float(x0), 1), round(float(y0), 1), round(float(x1), 1), round(float(y1), 1))] = b
        c.close()
    return mapa


def validar_invariantes(
    con: sqlite3.Connection,
    ids_antigos_prova: list[tuple],
    itens_validos_antigos: list[tuple],
    contagem_itens_antigos: int,
) -> dict:
    """Valida integridade referencial, preservacao de IDs antigos, zero anuladas na lista e meta.indice."""
    provas_atuais = con.execute("SELECT id, uid FROM prova ORDER BY id").fetchall()
    assert provas_atuais[: len(ids_antigos_prova)] == ids_antigos_prova, "IDs ou UIDs de provas antigas foram alterados!"

    if ids_antigos_prova:
        max_old_pid = ids_antigos_prova[-1][0]
        assert (
            con.execute("SELECT count(*) FROM item WHERE prova<=?", (max_old_pid,)).fetchone()[0] == contagem_itens_antigos
        ), "Quantidade de itens de provas antigas mudou!"
        if itens_validos_antigos:
            max_valid_old_qid = max(q for _, _, q in itens_validos_antigos)
            atuais_validos = con.execute(
                "SELECT prova, numero, questao FROM item WHERE prova<=? AND questao<=? ORDER BY prova, numero",
                (max_old_pid, max_valid_old_qid),
            ).fetchall()
            assert atuais_validos == itens_validos_antigos, "IDs de questoes validas antigas foram alterados!"

    ix = json.loads(con.execute("SELECT valor FROM meta WHERE nome='indice'").fetchone()[0])
    for k in ("colecoes", "materias", "bancas", "orgaos", "provas", "p", "n", "m", "x"):
        assert k in ix, f"Chave ausente em meta.indice: {k}"
    n_provas = len(ix["provas"])
    n_lista = len(ix["p"])
    assert n_provas == len(provas_atuais), "Quantidade de provas em meta.indice diverge da tabela prova"
    assert len(ix["n"]) == n_lista and len(ix["m"]) == n_lista, "Vetores p, n, m tem tamanhos diferentes"
    assert con.execute("SELECT count(*) FROM questao WHERE id<=? AND gabarito='X'", (n_lista,)).fetchone()[0] == 0, (
        "Ha questao anulada dentro da faixa da lista (1..len(p))!"
    )
    assert con.execute("SELECT count(*) FROM item i LEFT JOIN questao q ON q.id=i.questao WHERE q.id IS NULL").fetchone()[0] == 0, (
        "Ha item apontando para questao inexistente!"
    )
    assert con.execute("SELECT count(*) FROM figura f LEFT JOIN questao q ON q.id=f.questao WHERE q.id IS NULL").fetchone()[0] == 0, (
        "Ha figura apontando para questao inexistente!"
    )
    n_mats = len(ix["materias"])
    assert all(0 <= pi < n_provas for pi in ix["p"]), "Indice de prova fora do intervalo em p"
    assert all(-1 <= mi < n_mats for mi in ix["m"]), "Indice de materia fora do intervalo em m"
    assert all(1 <= xk <= n_lista for xk in ix["x"]), "Indice x fora do intervalo de p"
    return {"provas_total": n_provas, "questoes_indice": n_lista, "ce_em_me": len(ix["x"])}


def _reconstruir_indice(con: sqlite3.Connection, colecoes_atuais: list[str], n_lista: int) -> dict:
    provas_rows = con.execute(
        "SELECT id, uid, nome, banca, orgao, ano, colecao, config FROM prova ORDER BY id"
    ).fetchall()
    mats_rows = con.execute("SELECT id, nome FROM materia ORDER BY id").fetchall()
    mat_pos = {mid: i for i, (mid, _) in enumerate(mats_rows)}
    materias = [nome for _, nome in mats_rows]

    bancas = sorted({r[3] for r in provas_rows if r[3]})
    bi = {b: i for i, b in enumerate(bancas)}
    orgaos = sorted({r[4] for r in provas_rows if r[4]})
    oi = {o: i for i, o in enumerate(orgaos)}

    pid_to_idx = {r[0]: i for i, r in enumerate(provas_rows)}
    provas_ix = []
    prova_alt = {}
    for pid, uid, nome, banca, orgao, ano, col, cfg_str in provas_rows:
        cfg = json.loads(cfg_str)
        provas_ix.append(
            [uid, nome, bi.get(banca, -1), oi.get(orgao, -1), ano, col, cfg["quantidade"], cfg["alternativas"], cfg.get("primeira", 1)]
        )
        prova_alt[pid] = cfg["alternativas"]

    onde: dict[int, tuple[int, int]] = {}
    for pid, num, qid in con.execute("SELECT prova, numero, questao FROM item ORDER BY prova, numero"):
        onde.setdefault(qid, (pid, num))

    q_info = {
        qid: (mid, ce)
        for qid, mid, ce in con.execute("SELECT id, materia, ce FROM questao WHERE id<=?", (n_lista,))
    }

    p_vec, n_vec, m_vec, x_vec = [], [], [], []
    for qid in range(1, n_lista + 1):
        pid, num = onde[qid]
        p_idx = pid_to_idx[pid]
        mid, ce = q_info[qid]
        p_vec.append(p_idx)
        n_vec.append(num)
        m_vec.append(mat_pos[mid] if mid in mat_pos else -1)
        if ce and prova_alt[pid] != "CE":
            x_vec.append(qid)

    return dict(
        colecoes=colecoes_atuais,
        materias=materias,
        bancas=bancas,
        orgaos=orgaos,
        provas=provas_ix,
        p=p_vec,
        n=n_vec,
        m=m_vec,
        x=x_vec,
    )


def _fts_texto(con: sqlite3.Connection, qid: int) -> str:
    row = con.execute(
        "SELECT q.enunciado, a.texto, q.alternativas, m.nome "
        "FROM questao q LEFT JOIN apoio a ON a.id=q.apoio LEFT JOIN materia m ON m.id=q.materia WHERE q.id=?",
        (qid,),
    ).fetchone()
    if not row:
        return ""
    en, ap, alts_s, mat = row
    alts = json.loads(alts_s) if alts_s else []
    extras = con.execute(
        "SELECT p.nome, i.codigo, p.banca, p.orgao FROM item i JOIN prova p ON p.id=i.prova WHERE i.questao=? ORDER BY p.id",
        (qid,),
    ).fetchall()
    nomes = []
    bancas, orgaos = set(), set()
    for pn, cod, b, o in extras:
        nomes.extend([pn, cod])
        if b:
            bancas.add(b)
        if o:
            orgaos.add(o)
    return " ".join(filter(None, (ap, en, *alts, *dict.fromkeys(nomes), *sorted(bancas), *sorted(orgaos), mat)))


def aplicar(db_path: str | Path, jsonl_paths: list[str | Path], imgs_paths: list[str | Path] | None = None) -> dict:
    """Aplica arquivos .jsonl incrementalmente ao acervo SQLite preservando IDs de provas e questoes validas."""
    imgs_map = _carregar_imgs_db(imgs_paths or [])
    con = sqlite3.connect(str(db_path))
    try:
        ids_antigos_prova = con.execute("SELECT id, uid FROM prova ORDER BY id").fetchall()
        max_old_pid = ids_antigos_prova[-1][0] if ids_antigos_prova else 0
        row_ix = con.execute("SELECT valor FROM meta WHERE nome='indice'").fetchone()
        old_ix = json.loads(row_ix[0]) if row_ix else {"colecoes": COLECOES_PADRAO, "p": []}
        colecoes_atuais = old_ix.get("colecoes") or COLECOES_PADRAO
        old_p_len = len(old_ix.get("p") or [])
        contagem_itens_antigos = (
            con.execute("SELECT count(*) FROM item WHERE prova<=?", (max_old_pid,)).fetchone()[0] if max_old_pid else 0
        )
        itens_validos_antigos = (
            con.execute(
                "SELECT prova, numero, questao FROM item WHERE prova<=? AND questao<=? ORDER BY prova, numero",
                (max_old_pid, old_p_len),
            ).fetchall()
            if max_old_pid and old_p_len
            else []
        )

        existing_uids = {uid for _, uid in ids_antigos_prova}
        existing_nomes = collections.Counter(r[0] for r in con.execute("SELECT nome FROM prova"))
        existing_h = {h: qid for qid, h in con.execute("SELECT id, h FROM questao WHERE h IS NOT NULL")}
        existing_mat = {nome: mid for mid, nome in con.execute("SELECT id, nome FROM materia")}
        permitidas = {simples(m): m for m in (set(existing_mat) | CANONICAS)}
        existing_apoio = {txt: aid for aid, txt in con.execute("SELECT id, texto FROM apoio")}
        existing_img_sha = {hashlib.sha256(b).digest(): iid for iid, b in con.execute("SELECT id, b FROM imagem")}

        # Carrega e pre-classifica todas as novas provas antes de mutar o banco
        stats = collections.Counter()
        provas_novas = []
        for jp in jsonl_paths:
            for linha in Path(jp).read_text(encoding="utf-8").splitlines():
                if not linha.strip():
                    continue
                p = _normalizar_registro(json.loads(linha))
                if not p:
                    stats["registros_invalidos"] += 1
                    continue
                if p["uid"] in existing_uids:
                    stats["provas_ignoradas_uid"] += 1
                    continue
                existing_uids.add(p["uid"])
                base_nome = p["nome"]
                existing_nomes[base_nome] += 1
                if existing_nomes[base_nome] > 1:
                    p["nome"] = f"{base_nome} ({existing_nomes[base_nome]})"
                provas_novas.append(p)

        # Separa novas questoes unicas em validas (entram em old_p_len+1..new_p_len) e fora da lista (anuladas/soltas)
        novas_validas: list[dict] = []
        novas_fora: list[dict] = []
        h_novos: dict[str, tuple[str, int]] = {}  # h -> ('v'|'f', idx)

        for p in provas_novas:
            for q in p["q"]:
                q["materia_norm"] = normalizar_materia(q.get("materia"), permitidas)
                if q.get("materia") and not q["materia_norm"]:
                    stats["materias_ruido_descartadas"] += 1
                # Anexa blobs de imagem do imgs_db se houver
                q["img_blobs"] = []
                if q["figura"] > 0 and q.get("arq_pdf") and q.get("areas"):
                    for a in q["areas"]:
                        key = (q["arq_pdf"], int(a[0]), round(float(a[1]), 1), round(float(a[2]), 1), round(float(a[3]), 1), round(float(a[4]), 1))
                        if key in imgs_map:
                            q["img_blobs"].append(imgs_map[key])
                if q["figura"] > 0 and not q["img_blobs"] and q["alternativas"] and len(q["enunciado"]) >= 20:
                    q["figura"] = 0

                higienizar(q)
                h = h_de(q["apoio"], q["enunciado"], q["alternativas"])
                q["h"] = h
                if h and q["figura"] == 0 and h in existing_h:
                    q["dest"] = ("old", existing_h[h])
                    stats["questoes_reaproveitadas_h"] += 1
                elif h and q["figura"] == 0 and h in h_novos:
                    q["dest"] = h_novos[h]
                    stats["questoes_reaproveitadas_h"] += 1
                else:
                    eh_fora = q["gabarito"] == "X" or solta(q)
                    bucket = novas_fora if eh_fora else novas_validas
                    tag = "f" if eh_fora else "v"
                    idx = len(bucket)
                    bucket.append(dict(q, prova_ref=p))
                    q["dest"] = (tag, idx)
                    if h and q["figura"] == 0:
                        h_novos[h] = (tag, idx)

        n_new_valid = len(novas_validas)
        new_p_len = old_p_len + n_new_valid

        with con:
            if any(q.get("topico") for q in novas_validas + novas_fora):
                if not any(r[1] == "topico" for r in con.execute("PRAGMA table_info(questao)")):
                    con.execute("ALTER TABLE questao ADD COLUMN topico TEXT")
            # Migra somente os IDs antigos baixos, uma vez. Nunca reutiliza lacunas.
            piso = 10_000_000
            if new_p_len >= piso:
                raise ValueError("Faixa de questões válidas esgotada")
            ultimo = max(piso - 1, con.execute("SELECT coalesce(max(id),0) FROM questao").fetchone()[0])
            antigos = con.execute("SELECT id FROM questao WHERE id>? AND id<? ORDER BY id", (old_p_len, piso))
            migrados = {qid: ultimo + j for j, (qid,) in enumerate(antigos, 1)}
            if migrados:
                con.create_function("id_novo", 1, migrados.get)
                for tabela, campo in (("questao", "id"), ("item", "questao"), ("figura", "questao")):
                    con.execute(f"UPDATE {tabela} SET {campo}=id_novo({campo}) WHERE {campo}>? AND {campo}<?",
                                (old_p_len, piso))
                existing_h = {h: migrados.get(k, k) for h, k in existing_h.items()}

            next_mid = (max(existing_mat.values()) + 1) if existing_mat else 1
            next_aid = (max(existing_apoio.values()) + 1) if existing_apoio else 1
            next_iid = (con.execute("SELECT COALESCE(MAX(id), 0) FROM imagem").fetchone()[0]) + 1
            next_pid = max_old_pid + 1

            def ensure_mat(nome_norm: str | None) -> int | None:
                nonlocal next_mid
                if not nome_norm:
                    return None
                if nome_norm not in existing_mat:
                    existing_mat[nome_norm] = next_mid
                    con.execute("INSERT INTO materia VALUES(?,?)", (next_mid, nome_norm))
                    next_mid += 1
                return existing_mat[nome_norm]

            def ensure_apoio(txt: str | None) -> int | None:
                nonlocal next_aid
                if not txt:
                    return None
                if txt not in existing_apoio:
                    existing_apoio[txt] = next_aid
                    con.execute("INSERT INTO apoio VALUES(?,?)", (next_aid, txt))
                    next_aid += 1
                return existing_apoio[txt]

            def insert_questao(qid: int, q: dict) -> None:
                nonlocal next_iid
                mid = ensure_mat(q["materia_norm"])
                aid = ensure_apoio(q["apoio"])
                h_store = q["h"] if (q["h"] and q["figura"] == 0 and q["h"] not in existing_h) else None
                if h_store:
                    existing_h[h_store] = qid
                con.execute(
                    "INSERT INTO questao(id,materia,apoio,enunciado,alternativas,gabarito,ce,figura,comentario,h) VALUES(?,?,?,?,?,?,?,?,?,?)",
                    (
                        qid,
                        mid,
                        aid,
                        q["enunciado"],
                        json.dumps(q["alternativas"], ensure_ascii=False),
                        q["gabarito"],
                        int(q["ce"]),
                        int(q["figura"]),
                        q.get("comentario"),
                        h_store,
                    ),
                )
                if q.get("topico"):
                    con.execute("UPDATE questao SET topico=? WHERE id=?", (q["topico"], qid))
                for ordem, blob in enumerate(q.get("img_blobs") or []):
                    sha = hashlib.sha256(blob).digest()
                    if sha not in existing_img_sha:
                        existing_img_sha[sha] = next_iid
                        con.execute("INSERT INTO imagem VALUES(?,?)", (next_iid, blob))
                        next_iid += 1
                        stats["imagens_inseridas"] += 1
                    con.execute("INSERT INTO figura VALUES(?,?,?)", (qid, ordem, existing_img_sha[sha]))
                    stats["figuras_vinculadas"] += 1

            # 2. Insere novas questoes validas em old_p_len + 1 .. new_p_len
            qid_valid = {}
            for idx, q in enumerate(novas_validas):
                qid = old_p_len + 1 + idx
                insert_questao(qid, q)
                qid_valid[idx] = qid
                stats["questoes_inseridas"] += 1
                stats["questoes_validas_inseridas"] += 1

            # 3. Insere novas questoes anuladas/soltas apos todas as antigas fora da lista
            base_novas_fora = ultimo + len(migrados)
            qid_fora = {}
            for idx, q in enumerate(novas_fora):
                qid = base_novas_fora + 1 + idx
                insert_questao(qid, q)
                qid_fora[idx] = qid
                stats["questoes_inseridas"] += 1
                stats["questoes_fora_lista_inseridas"] += 1

            # 4. Insere novas provas e seus itens
            for p in provas_novas:
                pid = next_pid
                next_pid += 1
                cfg = dict(
                    nome=p["nome"],
                    primeira=p["primeira"],
                    quantidade=len(p["q"]),
                    alternativas=p["alt"],
                    descontoErro=1 if p["alt"] == "CE" else 0,
                    anuladaPontua=True,
                )
                con.execute(
                    "INSERT INTO prova VALUES(?,?,?,?,?,?,?,?,?)",
                    (pid, p["uid"], p["nome"], p["banca"], p["orgao"], p["ano"], p["col"], json.dumps(cfg, ensure_ascii=False), None),
                )
                stats["provas_inseridas"] += 1
                for j, q in enumerate(p["q"]):
                    num = p["primeira"] + j
                    codigo = q.get("codigo") or f"{p['abr']} nº {q['n']}"
                    tag, ref = q["dest"]
                    if tag == "old":
                        qid = migrados.get(ref, ref)
                    elif tag == "v":
                        qid = qid_valid[ref]
                    else:
                        qid = qid_fora[ref]
                    con.execute("INSERT INTO item VALUES(?,?,?,?)", (pid, num, qid, codigo))

            # 5. Reconstroi FTS5 busca se houve deslocamento de IDs antigos fora da lista, senao apenas insere novos
            if migrados:
                con.execute("DROP TABLE IF EXISTS busca")
                con.execute('CREATE VIRTUAL TABLE busca USING fts5(texto, content="", tokenize="unicode61 remove_diacritics 2")')
                # Reindexa de forma eficiente em uma passada
                nomes_q: dict[int, list[str]] = collections.defaultdict(list)
                bancas_q: dict[int, set[str]] = collections.defaultdict(set)
                orgaos_q: dict[int, set[str]] = collections.defaultdict(set)
                for qid, pn, cod, b, o in con.execute(
                    "SELECT i.questao, p.nome, i.codigo, p.banca, p.orgao FROM item i JOIN prova p ON p.id=i.prova ORDER BY p.id"
                ):
                    nomes_q[qid].extend([pn, cod])
                    if b:
                        bancas_q[qid].add(b)
                    if o:
                        orgaos_q[qid].add(o)
                rows_fts = []
                for qid, en, ap, alts_s, mat in con.execute(
                    "SELECT q.id, q.enunciado, a.texto, q.alternativas, m.nome "
                    "FROM questao q LEFT JOIN apoio a ON a.id=q.apoio LEFT JOIN materia m ON m.id=q.materia ORDER BY q.id"
                ):
                    alts = json.loads(alts_s) if alts_s else []
                    txt = " ".join(
                        filter(
                            None,
                            (ap, en, *alts, *dict.fromkeys(nomes_q.get(qid, [])), *sorted(bancas_q.get(qid, ())), *sorted(orgaos_q.get(qid, ())), mat),
                        )
                    )
                    rows_fts.append((qid, txt))
                con.executemany("INSERT INTO busca(rowid, texto) VALUES(?,?)", rows_fts)
            else:
                for qid in list(qid_valid.values()) + list(qid_fora.values()):
                    con.execute("INSERT INTO busca(rowid, texto) VALUES(?,?)", (qid, _fts_texto(con, qid)))

            novo_ix = _reconstruir_indice(con, colecoes_atuais, new_p_len)
            con.execute(
                "INSERT OR REPLACE INTO meta VALUES('indice', ?)",
                (json.dumps(novo_ix, ensure_ascii=False, separators=(",", ":")),),
            )
            con.execute("INSERT INTO busca(busca) VALUES('optimize')")

            inv = validar_invariantes(con, ids_antigos_prova, itens_validos_antigos, contagem_itens_antigos)
        return dict(stats) | inv
    finally:
        con.close()


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    imgs = []
    pos = []
    i = 0
    while i < len(args):
        if args[i] == "--imgs" and i + 1 < len(args):
            imgs.append(args[i + 1])
            i += 2
        else:
            pos.append(args[i])
            i += 1
    if len(pos) < 2:
        print("Uso: python -X utf8 incremental.py <acervo.db> <novas1.jsonl> [novas2.jsonl ...] [--imgs <imgs.db>]", file=sys.stderr)
        return 2
    res = aplicar(pos[0], pos[1:], imgs)
    print(json.dumps(res, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
