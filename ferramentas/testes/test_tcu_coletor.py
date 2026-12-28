import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'coleta'))
import tcu_coletor as T  # noqa: E402


def test_so_vigentes_e_recentes_sem_html():
    sumulas = ('"NUMERO"|"ENUNCIADO"|"AREA"|"TEMA"|"VIGENTE"|"DATASESSAOFORMATADA"\n'
               '"1"|"</p><p><b>SÚMULA TCU 1:</b> Vale a ""regra"".</p>"|"Pessoal"|"Quintos"|"true"|"01/01/2020"\n'
               '"2"|"Revogada."|"Pessoal"|"Quintos"|"false"|"01/01/2020"\n')
    selecionada = ('"NUMACORDAO"|"ANOACORDAO"|"COLEGIADO"|"ENUNCIADO"|"AREA"|"TEMA"|"DATASESSAOFORMATADA"\n'
                   '"10"|"2025"|"Plenário"|"Recente."|"Licitação"|"Edital"|"02/02/2025"\n'
                   '"11"|"2001"|"Plenário"|"Antiga."|"Licitação"|"Edital"|"02/02/2001"\n')
    regs = T.estruturar(sumulas, selecionada, 2023, '2026-12-28')
    assert [(r['numero'], r['enunciado']) for r in regs] == [
        ('1', 'Vale a "regra".'), ('Acórdão 10/2025-Plenário', 'Recente.')]
    assert regs[0]['orgao'] == 'TCU' and regs[0]['fonte_url'] == T.SUMULAS
