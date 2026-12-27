"""Deixa os testes importarem as ferramentas de coleta e de montagem."""
import sys
from pathlib import Path

for pasta in ('coleta', 'montagem'):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / pasta))
