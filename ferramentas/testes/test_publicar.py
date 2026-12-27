import datetime, json, shutil, sqlite3
import pytest
import publicar as p

@pytest.fixture
def copia(tmp_path):
    (tmp_path / 'src-tauri').mkdir()
    for a in ('package.json', 'package-lock.json', 'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock'): shutil.copy(p.APP / a, tmp_path / a)
    return tmp_path

def test_troca_em_todos(copia):
    p.trocar('9.8.7', copia)
    for a in ('package.json', 'package-lock.json', 'src-tauri/tauri.conf.json'): assert json.loads((copia / a).read_text(encoding='utf8'))['version'] == '9.8.7'
    for a in ('Cargo.toml', 'Cargo.lock'): assert 'name = "projeto-concurso"\nversion = "9.8.7"' in (copia / 'src-tauri' / a).read_text(encoding='utf8')

def test_arquivo_fora_de_passo_nao_troca_nada(copia):
    c = copia / 'src-tauri/tauri.conf.json'; c.write_text(c.read_text(encoding='utf8').replace(p.versao(), '0.0.1'), encoding='utf8'); antes = (copia / 'package.json').read_bytes()
    with pytest.raises(SystemExit): p.trocar('9.8.7', copia)
    assert (copia / 'package.json').read_bytes() == antes

def test_versao_invalida(copia):
    with pytest.raises(SystemExit): p.trocar('v1', copia)

def test_manifesto():
    m = p.manifesto('1.2.3', 'Notas', 'assinatura\n', 'Projeto-Concurso-1.2.3.exe', datetime.datetime(2027, 1, 2, tzinfo=datetime.timezone.utc)); w = m['platforms']['windows-x86_64']
    assert m['pub_date'] == '2027-01-02T00:00:00Z' and w['signature'] == 'assinatura' and w['url'].endswith('/projeto-concurso/releases/download/v1.2.3/Projeto-Concurso-1.2.3.exe')

def test_material_sem_cartoes_e_recusado(tmp_path):
    arq = tmp_path / 'material.db'
    for cartoes, passa in (([], False), ([{'id': 'c1'}], True)):
        d = sqlite3.connect(arq); d.execute('DROP TABLE IF EXISTS material'); d.execute('CREATE TABLE material(chave,valor)')
        d.executemany('INSERT INTO material VALUES(?,?)', [(f'ficha:{i}', json.dumps({'topicos': [{'cartoes': cartoes}]})) for i in range(102)]); d.commit(); d.close()
        if passa: p.conferir_material(arq)
        else:
            with pytest.raises(SystemExit): p.conferir_material(arq)
