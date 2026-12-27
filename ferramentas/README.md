# Ferramentas

Scripts em Python que preparam o conteúdo e as versões. O uso de cada um está no começo do arquivo.

| Pasta | O que faz |
|---|---|
| `coleta/` | Lê provas em PDF, gabaritos, leis e documentos |
| `montagem/` | Monta o acervo e os materiais, separa os pacotes e lança versões |
| `testes/` | Testes das ferramentas e do conteúdo |

```powershell
pip install -r ferramentas/requirements.txt
python -m pytest ferramentas
```
