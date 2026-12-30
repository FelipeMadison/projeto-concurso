"""Converte PDF (uma ou duas colunas, tabelas e aviso de pagina escaneada), DOCX, HTML e TXT para Markdown limpo.

Uso CLI:
  python -X utf8 pdf_para_md.py <entrada_arquivo_ou_pasta> <saida_dir> [--markitdown]
"""
from html.parser import HTMLParser
import os
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "montagem"))
from higienizar import limpar_texto

import pymupdf

pymupdf.TOOLS.mupdf_display_errors(False)

EXTENSOES = {".pdf", ".docx", ".html", ".htm", ".txt", ".md"}


def _tabela_md(linhas: list[list[str | None]]) -> str:
    limpas = [[re.sub(r"\s+", " ", (c or "")).strip().replace("|", "\\|") for c in row] for row in linhas]
    limpas = [r for r in limpas if any(r)]
    if not limpas:
        return ""
    ncols = max(len(r) for r in limpas)
    limpas = [r + [""] * (ncols - len(r)) for r in limpas]
    cab = "| " + " | ".join(limpas[0]) + " |"
    sep = "| " + " | ".join(["---"] * ncols) + " |"
    corpo = ["| " + " | ".join(r) + " |" for r in limpas[1:]]
    return "\n".join([cab, sep, *corpo])


def _bloco_em_retangulo(bbox: tuple[float, float, float, float], rects: list[tuple[float, float, float, float]]) -> bool:
    cx = (bbox[0] + bbox[2]) / 2
    cy = (bbox[1] + bbox[3]) / 2
    return any(r[0] - 2 <= cx <= r[2] + 2 and r[1] - 2 <= cy <= r[3] + 2 for r in rects)


def _ordenar_blocos_colunas(blocos: list[dict], largura: float) -> list[dict]:
    """Detecta pagina em duas colunas e ordena coluna esquerda antes da direita."""
    meio = largura / 2
    if not blocos:
        return []
    cruza = sum(1 for b in blocos if b["bbox"][0] < meio - 18 and b["bbox"][2] > meio + 18)
    esq = [b for b in blocos if b["bbox"][2] <= meio + 18]
    dir_ = [b for b in blocos if b["bbox"][0] >= meio - 18 and b not in esq]
    if len(esq) >= 2 and len(dir_) >= 2 and cruza <= 0.35 * len(blocos):
        return sorted(esq, key=lambda b: (b["bbox"][1], b["bbox"][0])) + sorted(
            dir_, key=lambda b: (b["bbox"][1], b["bbox"][0])
        )
    return sorted(blocos, key=lambda b: (round(b["bbox"][1] / 4), b["bbox"][0]))


def _converter_pdf(caminho: Path) -> str:
    doc = pymupdf.open(caminho)
    partes = []
    try:
        for idx, pg in enumerate(doc, 1):
            W, H = pg.rect.width, pg.rect.height
            # 1. Tabelas via PyMuPDF find_tables
            tab_rects: list[tuple[float, float, float, float]] = []
            tabelas_md: list[tuple[float, str]] = []
            try:
                tabs = pg.find_tables()
                for t in tabs.tables:
                    md_t = _tabela_md(t.extract())
                    if md_t:
                        tab_rects.append(tuple(t.bbox))
                        tabelas_md.append((t.bbox[1], md_t))
            except Exception:
                pass

            # 2. Blocos de texto fora das tabelas
            raw = pg.get_text("dict", flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_PRESERVE_LIGATURES)
            blocos_txt = []
            tamanhos = []
            for b in raw.get("blocks", []):
                if b.get("type") != 0:
                    continue
                if _bloco_em_retangulo(b["bbox"], tab_rects):
                    continue
                linhas_txt = []
                max_sz = 0.0
                for l in b.get("lines", []):
                    t = limpar_texto("".join(s.get("text", "") for s in l.get("spans", [])))
                    if t:
                        linhas_txt.append(t)
                        for s in l.get("spans", []):
                            if s.get("text", "").strip():
                                max_sz = max(max_sz, s.get("size", 10.0))
                                tamanhos.append(s.get("size", 10.0))
                if linhas_txt:
                    blocos_txt.append({"bbox": b["bbox"], "texto": " ".join(linhas_txt), "sz": max_sz})

            # 3. Aviso de pagina escaneada (pouco/nenhum texto e imagem presente)
            texto_total = sum(len(b["texto"]) for b in blocos_txt) + sum(len(m) for _, m in tabelas_md)
            imgs = pg.get_images()
            if texto_total < 25 and imgs:
                partes.append(f"<!-- pagina {idx} -->\n> [AVISO] Página {idx} parece escaneada (sem texto selecionável; recomenda-se OCR).")
                continue

            sz_base = sorted(tamanhos)[len(tamanhos) // 2] if tamanhos else 11.0
            ordenados = _ordenar_blocos_colunas(blocos_txt, W)

            itens_pg: list[str] = []
            tab_idx = 0
            tabelas_md.sort(key=lambda x: x[0])
            for b in ordenados:
                while tab_idx < len(tabelas_md) and tabelas_md[tab_idx][0] < b["bbox"][1]:
                    itens_pg.append(tabelas_md[tab_idx][1])
                    tab_idx += 1
                txt = re.sub(r"[ \t]+", " ", b["texto"]).strip()
                if b["sz"] >= sz_base * 1.28 and len(txt) <= 120:
                    itens_pg.append(f"## {txt}")
                else:
                    itens_pg.append(txt)
            while tab_idx < len(tabelas_md):
                itens_pg.append(tabelas_md[tab_idx][1])
                tab_idx += 1

            if itens_pg:
                partes.append("\n\n".join(itens_pg))
    finally:
        doc.close()
    return "\n\n---\n\n".join(partes).strip() + "\n"


def _converter_docx(caminho: Path) -> str:
    from docx import Document

    doc = Document(caminho)
    partes = []
    for p in doc.paragraphs:
        t = p.text.strip()
        if not t:
            continue
        estilo = (p.style.name or "").lower() if p.style else ""
        if estilo.startswith("heading"):
            m = re.search(r"(\d)", estilo)
            nivel = min(6, int(m.group(1))) if m else 2
            partes.append(f"{'#' * nivel} {t}")
        else:
            partes.append(t)
    for tab in doc.tables:
        linhas = [[c.text for c in r.cells] for r in tab.rows]
        md_t = _tabela_md(linhas)
        if md_t:
            partes.append(md_t)
    return "\n\n".join(partes).strip() + "\n"


class _HTMLParaMD(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.out: list[str] = []
        self._skip = False
        self._tag = ""

    def handle_starttag(self, tag: str, attrs) -> None:
        tag = tag.lower()
        if tag in ("script", "style"):
            self._skip = True
        elif tag in ("h1", "h2", "h3", "h4"):
            self.out.append(f"\n\n{'#' * int(tag[1])} ")
        elif tag in ("p", "div", "li", "br"):
            self.out.append("\n- " if tag == "li" else "\n\n")
        self._tag = tag

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in ("script", "style"):
            self._skip = False

    def handle_data(self, data: str) -> None:
        if not self._skip:
            t = re.sub(r"\s+", " ", data)
            if t.strip():
                self.out.append(t)


def _converter_html(caminho: Path) -> str:
    p = _HTMLParaMD()
    p.feed(caminho.read_text(encoding="utf-8", errors="replace"))
    texto = "".join(p.out)
    texto = re.sub(r"\n{3,}", "\n\n", texto)
    return texto.strip() + "\n"


def _converter_txt(caminho: Path) -> str:
    txt = caminho.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
    return re.sub(r"\n{3,}", "\n\n", txt).strip() + "\n"


def converter_arquivo(caminho: str | Path, usar_markitdown: bool = False) -> str:
    """Converte PDF, DOCX, HTML ou TXT/MD para Markdown limpo."""
    p = Path(caminho)
    if not p.is_file():
        raise FileNotFoundError(f"Arquivo nao encontrado: {p}")
    ext = p.suffix.lower()
    if usar_markitdown:
        try:
            from markitdown import MarkItDown

            res = MarkItDown().convert(str(p))
            if getattr(res, "text_content", None):
                return res.text_content.strip() + "\n"
        except ImportError:
            pass
    if ext == ".pdf":
        return _converter_pdf(p)
    if ext == ".docx":
        return _converter_docx(p)
    if ext in (".html", ".htm"):
        return _converter_html(p)
    if ext in (".txt", ".md"):
        return _converter_txt(p)
    raise ValueError(f"Extensao nao suportada: {ext}")


def converter_lote(entrada: str | Path, saida_dir: str | Path, usar_markitdown: bool = False) -> list[Path]:
    ent = Path(entrada)
    sai = Path(saida_dir)
    sai.mkdir(parents=True, exist_ok=True)
    arquivos = [ent] if ent.is_file() else [f for f in sorted(ent.rglob("*")) if f.is_file() and f.suffix.lower() in EXTENSOES]
    gerados: list[Path] = []
    for arq in arquivos:
        rel = arq.name if ent.is_file() else arq.relative_to(ent)
        dest = (sai / rel).with_suffix(".md")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(converter_arquivo(arq, usar_markitdown=usar_markitdown), encoding="utf-8")
        gerados.append(dest)
    return gerados


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    usar_md = "--markitdown" in args
    args = [a for a in args if a != "--markitdown"]
    if len(args) < 2:
        print("Uso: python -X utf8 pdf_para_md.py <entrada> <saida_dir> [--markitdown]", file=sys.stderr)
        return 2
    gerados = converter_lote(args[0], args[1], usar_markitdown=usar_md)
    print(f"Convertidos: {len(gerados)} arquivo(s) -> {args[1]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
