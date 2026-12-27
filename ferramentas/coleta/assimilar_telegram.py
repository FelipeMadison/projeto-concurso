"""Assimila materiais de estudo exportados do Telegram Desktop (result.json + files/documents) ou via Telethon opcional.

Converte PDFs/DOCX/HTML/TXT via pdf_para_md.py, classifica em prova/discursiva/lei_resumo,
deduplica por SHA-256 e gera pacote JSON pronto para integracao com montagem/incremental.py e montagem/conteudo.py.

Uso CLI:
  python -X utf8 assimilar_telegram.py <pasta_export_telegram> <pasta_saida> [--max-mb 25]
"""
import collections
import hashlib
import json
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pdf_para_md

EXTENSOES_PERMITIDAS = {".pdf", ".docx", ".html", ".htm", ".txt", ".md"}

RE_PROVA = re.compile(
    r"(?i)\b(?:quest[ãa]o\s+\d+|gabarito\b|alternativa\s+correta|julgue\s+os\s+itens)\b|\([A-E]\)\s+\S"
)
RE_DISCURSIVA = re.compile(
    r"(?i)\b(?:prova\s+discursiva|redija\s+um\s+texto|texto\s+dissertativo|padr[ãa]o\s+de\s+resposta|quesitos\s+avaliados|estudo\s+de\s+caso)\b"
)
RE_LEI = re.compile(r"(?i)\b(?:art\.\s*\d+|lei\s+n[ºo°.]*\s*[\d.]+|constitui[çc][ãa]o\s+federal|resumo|s[úu]mula)\b")


def arquivo_permitido(nome: str, tamanho_bytes: int, max_mb: float = 25.0, extensoes: set[str] | None = None) -> bool:
    """Protege o disco filtrando por extensao permitida e tamanho maximo em MB."""
    exts = extensoes if extensoes is not None else EXTENSOES_PERMITIDAS
    ext = Path(nome).suffix.lower()
    return ext in exts and 0 <= tamanho_bytes <= int(max_mb * 1024 * 1024)


def sha256_arquivo(caminho: Path) -> str:
    h = hashlib.sha256()
    with caminho.open("rb") as f:
        for bloco in iter(lambda: f.read(65536), b""):
            h.update(bloco)
    return h.hexdigest()


def classificar_conteudo(nome: str, texto_md: str) -> str:
    """Classifica material em 'prova', 'discursiva' ou 'lei_resumo'."""
    amostra = f"{nome}\n{texto_md[:6000]}"
    pts_disc = len(RE_DISCURSIVA.findall(amostra))
    pts_prova = len(RE_PROVA.findall(amostra))
    pts_lei = len(RE_LEI.findall(amostra))
    if pts_disc >= 2 or (pts_disc >= 1 and "discursiv" in amostra.lower() and pts_prova < 3):
        return "discursiva"
    if pts_prova >= 2:
        return "prova"
    if pts_lei >= 1:
        return "lei_resumo"
    return "lei_resumo"


def _texto_msg(campo) -> str:
    if isinstance(campo, str):
        return campo
    if isinstance(campo, list):
        return "".join(x if isinstance(x, str) else str(x.get("text", "")) for x in campo)
    return ""


def assimilar_export(pasta_export: str | Path, pasta_saida: str | Path, max_mb: float = 25.0) -> dict:
    """Varre pasta exportada pelo Telegram Desktop (result.json + files/documents), deduplica e gera pacote."""
    origem = Path(pasta_export)
    saida = Path(pasta_saida)
    md_dir = saida / "md"
    md_dir.mkdir(parents=True, exist_ok=True)

    result_path = origem / "result.json"
    mensagens = []
    canal = origem.name
    if result_path.is_file():
        dados = json.loads(result_path.read_text(encoding="utf-8"))
        canal = dados.get("name") or canal
        mensagens = dados.get("messages") or []

    # Mapeia arquivos referenciados em result.json + arquivos soltos em files/ e documents/
    candidatos: list[tuple[Path, dict]] = []
    vistos_path: set[Path] = set()
    for msg in mensagens:
        rel = msg.get("file") or msg.get("photo")
        if not rel or isinstance(rel, dict):
            continue
        p = (origem / rel).resolve()
        if p.is_file() and p not in vistos_path:
            vistos_path.add(p)
            candidatos.append((p, {"msg_id": msg.get("id"), "data": msg.get("date"), "legenda": _texto_msg(msg.get("text"))}))

    for sub in ("files", "documents"):
        d = origem / sub
        if d.is_dir():
            for p in sorted(d.rglob("*")):
                rp = p.resolve()
                if p.is_file() and rp not in vistos_path:
                    vistos_path.add(rp)
                    candidatos.append((rp, {"msg_id": None, "data": None, "legenda": ""}))

    vistos_sha: set[str] = set()
    itens: list[dict] = []
    por_classe: collections.Counter = collections.Counter()
    ignorados_filtro = 0
    duplicados = 0
    erros: list[dict] = []

    for arq, meta in candidatos:
        tam = arq.stat().st_size
        if not arquivo_permitido(arq.name, tam, max_mb=max_mb):
            ignorados_filtro += 1
            continue
        sha = sha256_arquivo(arq)
        if sha in vistos_sha:
            duplicados += 1
            continue
        vistos_sha.add(sha)
        try:
            md = pdf_para_md.converter_arquivo(arq)
        except Exception as e:
            erros.append({"arquivo": arq.name, "erro": str(e)[:120]})
            continue
        classe = classificar_conteudo(f"{arq.name} {meta['legenda']}", md)
        por_classe[classe] += 1
        md_nome = f"{classe}_{sha[:10]}_{arq.stem}.md"
        md_path = md_dir / md_nome
        md_path.write_text(md, encoding="utf-8")
        itens.append(
            {
                "sha256": sha,
                "arquivo": arq.name,
                "classe": classe,
                "md_relativo": f"md/{md_nome}",
                "tamanho_bytes": tam,
                "canal": canal,
                "msg_id": meta["msg_id"],
                "data": meta["data"],
                "legenda": meta["legenda"][:300],
                "resumo_texto": re.sub(r"\s+", " ", md)[:400],
            }
        )

    pacote = {
        "fonte": "telegram_export",
        "canal": canal,
        "total_arquivos": len(candidatos),
        "unicos": len(itens),
        "duplicados_ignorados": duplicados,
        "filtrados_ignorados": ignorados_filtro,
        "por_classe": dict(por_classe),
        "erros": erros,
        "itens": itens,
    }
    (saida / "pacote_telegram.json").write_text(json.dumps(pacote, ensure_ascii=False, indent=2), encoding="utf-8")
    return pacote


async def coletar_telethon(
    api_id: int,
    api_hash: str,
    canal: str,
    pasta_saida: str | Path,
    limite: int = 100,
    max_mb: float = 25.0,
    session_name: str = "projeto_concurso_tg",
) -> dict:
    """Coleta opcional em lotes via Telethon (exige pacote telethon + credenciais do usuario)."""
    try:
        from telethon import TelegramClient
    except ImportError as exc:
        raise RuntimeError("Pacote 'telethon' nao instalado. Instale com: pip install telethon") from exc

    destino = Path(pasta_saida)
    files_dir = destino / "files"
    files_dir.mkdir(parents=True, exist_ok=True)
    msgs_json = []

    async with TelegramClient(session_name, api_id, api_hash) as client:
        async for msg in client.iter_messages(canal, limit=limite):
            reg = {"id": msg.id, "date": msg.date.isoformat() if msg.date else None, "text": msg.message or ""}
            if msg.file and msg.file.name:
                if arquivo_permitido(msg.file.name, msg.file.size or 0, max_mb=max_mb):
                    salvo = await msg.download_media(file=str(files_dir / msg.file.name))
                    if salvo:
                        reg["file"] = f"files/{Path(salvo).name}"
            msgs_json.append(reg)

    (destino / "result.json").write_text(
        json.dumps({"name": str(canal), "messages": msgs_json}, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return assimilar_export(destino, destino / "pacote", max_mb=max_mb)


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    max_mb = 25.0
    limpos = []
    i = 0
    while i < len(args):
        if args[i] == "--max-mb" and i + 1 < len(args):
            max_mb = float(args[i + 1])
            i += 2
        else:
            limpos.append(args[i])
            i += 1
    if len(limpos) < 2:
        print("Uso: python -X utf8 assimilar_telegram.py <pasta_export> <pasta_saida> [--max-mb 25]", file=sys.stderr)
        return 2
    res = assimilar_export(limpos[0], limpos[1], max_mb=max_mb)
    print(json.dumps({k: v for k, v in res.items() if k != "itens"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
