"""Lanca uma versao do aplicativo. Rode na pasta app.

  python ferramentas/montagem/publicar.py versao 0.13.0              troca o numero nos arquivos
  python ferramentas/montagem/publicar.py montar "O que mudou"       testa, compila assinado e monta saida em instalador/<versao>/
  python ferramentas/montagem/publicar.py acervo [base-aberta.db ...]   gera manifest-acervo.json e deltas a partir de instalador/<versao>/acervo-aberto.db
  python ferramentas/montagem/publicar.py publicar                   envia instalador e latest.json para a pagina de versoes

`montar` nao usa a internet. So `publicar` envia algo, e so o que esta em instalador/<versao>/.
A chave de assinatura fica fora do projeto, em ~/.tauri/projeto-concurso.key. Sem ela, os aplicativos instalados recusam a atualizacao."""
import datetime, hashlib, json, os, pathlib, re, shutil, sqlite3, subprocess, sys
APP = pathlib.Path(__file__).resolve().parents[2] / 'app'; TAURI = APP / 'src-tauri'; VERSOES = 'FelipeMadison/projeto-concurso'
CHAVE = pathlib.Path.home() / '.tauri' / 'projeto-concurso.key'; MARCADOR = 'COLOQUE_AQUI_A_CHAVE_PUBLICA'
ler = lambda p: p.read_text(encoding='utf8')

def rodar(*c, pasta=APP, **k):
    print('>', ' '.join(map(str, c)), flush=True); c = [shutil.which(c[0]) or c[0], *map(str, c[1:])]; subprocess.run(c, cwd=pasta, check=True, **k)
def versao(): return json.loads(ler(APP / 'package.json'))['version']

def trocar(nova, app=APP):
    """Um numero so nos quatro arquivos. Cada troca precisa acontecer exatamente uma vez."""
    if not re.fullmatch(r'\d+\.\d+\.\d+', nova): raise SystemExit('Use o formato 0.13.0.')
    velha = json.loads(ler(app / 'package.json'))['version']; feitas = []
    for arq, de, para in (('package.json', f'"version": "{velha}"', f'"version": "{nova}"'), ('src-tauri/tauri.conf.json', f'"version": "{velha}"', f'"version": "{nova}"'),
                          ('src-tauri/Cargo.toml', f'name = "projeto-concurso"\nversion = "{velha}"', f'name = "projeto-concurso"\nversion = "{nova}"'),
                          ('src-tauri/Cargo.lock', f'name = "projeto-concurso"\nversion = "{velha}"', f'name = "projeto-concurso"\nversion = "{nova}"')):
        t = ler(app / arq)
        if t.count(de) != 1: raise SystemExit(f'{arq}: esperava uma vez "{velha}", achei {t.count(de)}. Nada foi trocado.')
        feitas.append((app / arq, t.replace(de, para)))
    lock = app / 'package-lock.json'; d = json.loads(ler(lock)); d['version'] = d['packages']['']['version'] = nova; feitas.append((lock, json.dumps(d, indent=2, ensure_ascii=False) + '\n'))
    for p, t in feitas: p.write_text(t, encoding='utf8', newline='\n')
    print(velha, '->', nova)

def manifesto(v, notas, assinatura, arquivo, agora=None):
    agora = agora or datetime.datetime.now(datetime.timezone.utc)
    return dict(version=v, notes=notas, pub_date=agora.strftime('%Y-%m-%dT%H:%M:%SZ'), platforms={'windows-x86_64': dict(signature=assinatura.strip(), url=f'https://github.com/{VERSOES}/releases/download/v{v}/{arquivo}')})

def conferir_material(arq):
    """O material precisa ter saido do conteudo atual: 102 fichas, todas com cartoes em cada assunto."""
    if not arq.is_file(): raise SystemExit('Falta src-tauri/acervo/material.db: gere com ferramentas/pacotes.py material.')
    d = sqlite3.connect(f'file:{arq.as_posix()}?mode=ro', uri=True); f = [json.loads(x) for x, in d.execute("SELECT valor FROM material WHERE chave LIKE 'ficha:%'")]; d.close()
    if len(f) < 102 or any(not t.get('cartoes') for x in f for t in x['topicos']): raise SystemExit('material.db esta desatualizado: rode conteudo.py e depois pacotes.py material.')

def senha_assinatura(permitir_vazia=False):
    senha = os.environ.get("TAURI_SIGNING_PRIVATE_KEY_PASSWORD", "")
    if not senha.strip() and not permitir_vazia:
        raise SystemExit("Defina TAURI_SIGNING_PRIVATE_KEY_PASSWORD ou use --permitir-senha-vazia explicitamente.")
    return senha


def conferir_icone(icone):
    if not icone.is_file() or icone.stat().st_size <= 10 * 1024:
        raise SystemExit('Falta icons/icon.ico ou o arquivo e pequeno demais. Gere novamente os icones.')
    dados = icone.read_bytes()
    if dados[:4] != bytes((0, 0, 1, 0)):
        raise SystemExit('Cabecalho ICO invalido.')
    quantidade = int.from_bytes(dados[4:6], 'little')
    fim = 6 + quantidade * 16
    tamanhos = set()
    for pos in range(6, fim, 16):
        entrada = dados[pos:pos + 16]
        tamanho = int.from_bytes(entrada[8:12], 'little')
        inicio = int.from_bytes(entrada[12:16], 'little')
        if not tamanho or inicio < fim or inicio + tamanho > len(dados):
            raise SystemExit('Imagem ICO truncada ou invalida.')
        if entrada[0] == entrada[1]:
            tamanhos.add(entrada[0] or 256)
    if not {16, 32, 48, 256}.issubset(tamanhos):
        raise SystemExit('O ICO precisa incluir 16, 32, 48 e 256 px.')

def montar(notas, permitir_vazia=False):
    icone = TAURI / 'icons/icon.ico'
    conferir_icone(icone)
    senha = senha_assinatura(permitir_vazia)
    v = versao()
    if json.loads(ler(TAURI / 'tauri.conf.json'))['plugins']['updater']['pubkey'] == MARCADOR: raise SystemExit('Falta a chave publica em src-tauri/tauri.conf.json. Veja docs/manutencao.md, "Lancar uma versao".')
    if not CHAVE.is_file(): raise SystemExit(f'Falta a chave de assinatura em {CHAVE}.')
    conferir_material(TAURI / 'acervo/material.db')
    rodar('npm', 'run', 'teste'); rodar('cargo', 'test', pasta=TAURI)
    shutil.rmtree(APP / 'instalador' / v, ignore_errors=True)  # nada de uma montagem anterior interrompida
    # Invalida o recurso do Windows mesmo quando o checkout preservou datas antigas.
    icone.touch(exist_ok=True)
    rodar('npm', 'run', 'tauri', 'build', env=os.environ | {'TAURI_SIGNING_PRIVATE_KEY': str(CHAVE), 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD': senha})
    feito = TAURI / f'target/release/bundle/nsis/Projeto Concurso_{v}_x64-setup.exe'; saida = APP / 'instalador' / v; saida.mkdir(parents=True, exist_ok=True); nome = f'Projeto-Concurso-{v}.exe'
    shutil.copy2(feito, saida / nome); sig = ler(feito.with_name(feito.name + '.sig'))
    (saida / 'latest.json').write_text(json.dumps(manifesto(v, notas, sig, nome), ensure_ascii=False, indent=2), encoding='utf8')
    with open(saida / nome, 'rb') as f: h = hashlib.file_digest(f, 'sha256').hexdigest()
    (saida / 'SHA256.txt').write_text(f'{h}  {nome}\n', encoding='utf8'); print(f'{saida} | {(saida / nome).stat().st_size / 1e6:.1f} MB | {h}')

def metadados_acervo(arq):
    from contextlib import closing
    with closing(sqlite3.connect(arq.resolve().as_uri() + '?mode=ro', uri=True)) as db:
        meta = dict(db.execute("SELECT nome,valor FROM meta WHERE nome IN ('acervo_versao','acervo_ordem')"))
    ordem = int(meta['acervo_ordem'])
    if ordem <= 0 or not meta['acervo_versao'].endswith('-aberto'):
        raise ValueError('Somente acervos abertos com ordem positiva podem ser publicados.')
    return meta['acervo_versao'], ordem


def manifesto_acervo(saida, bases=()):
    from tempfile import TemporaryDirectory
    banco = saida / 'acervo-aberto.db'
    versao_db, ordem = metadados_acervo(banco)
    def item(arq):
        with arq.open('rb') as f:
            sha = hashlib.file_digest(f, 'sha256').hexdigest()
        return dict(url=f'https://github.com/{VERSOES}/releases/download/v{saida.name}/{arq.name}',
                    bytes=arq.stat().st_size, sha256=sha)
    m = dict(versao=versao_db, ordem=ordem, **item(banco), deltas=[])
    arquivos = [banco]
    for base in bases:
        if __package__:
            from .pacote import gerar
        else:
            from pacote import gerar
        _, de = metadados_acervo(base)
        if de >= ordem or any(d['de_ordem'] == de for d in m['deltas']):
            raise ValueError('Cada base precisa ter uma ordem distinta e anterior à atual.')
        destino = saida / f'acervo-{de}-{ordem}.pcq'
        with TemporaryDirectory(dir=saida) as tmp:
            pacote = pathlib.Path(tmp) / destino.name
            gerar(base, banco, pacote)
            pacote.replace(destino)
        m['deltas'].append(dict(de_ordem=de, **item(destino)))
        arquivos.append(destino)
    manifest = saida / 'manifest-acervo.json'
    manifest.write_text(json.dumps(m, indent=2), encoding='utf8')
    return [manifest, *arquivos]


def arquivos_acervo(saida):
    banco = saida / 'acervo-aberto.db'
    if not banco.exists():
        return []
    _, ordem = metadados_acervo(banco)
    anteriores = {}
    for base in sorted(saida.parent.glob('*/acervo-aberto.db'), key=lambda p: p.stat().st_mtime):
        _, de = metadados_acervo(base)
        if de < ordem:
            anteriores[de] = base
    return manifesto_acervo(saida, [anteriores[max(anteriores)]] if anteriores else [])


def publicar():
    v = versao(); saida = APP / 'instalador' / v; l = [saida / f'Projeto-Concurso-{v}.exe', saida / 'latest.json', saida / 'SHA256.txt']
    if any(not p.is_file() for p in l): raise SystemExit('Rode "montar" antes.')
    m = json.loads(ler(l[1])); assert m['version'] == v, 'latest.json de outra versao'
    with open(l[0], 'rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != ler(l[2]).split()[0]: raise SystemExit('O instalador nao bate com SHA256.txt. Rode "montar" de novo.')
    if l[0].stat().st_size > 300e6: raise SystemExit('Instalador grande demais: parece o completo, com o acervo. Ele nao vai para a pagina de versoes.')
    l.extend(arquivos_acervo(saida))
    # rascunho primeiro: quem procura versao so ve a publicacao quando os arquivos ja estao la; material.db serve a quem compila o codigo
    rodar('gh', 'release', 'create', f'v{v}', *l, TAURI / 'acervo/material.db', '-R', VERSOES, '--title', f'Projeto Concurso {v}', '--notes', m['notes'], '--draft')
    rodar('gh', 'release', 'edit', f'v{v}', '-R', VERSOES, '--draft=false', '--latest'); print('publicada', v)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['versao'] and len(a) == 2: trocar(a[1])
    elif a[:1] == ['montar'] and len(a) >= 2 and a[2:] in ([], ['--permitir-senha-vazia']): montar(a[1], len(a) == 3)
    elif a[:1] == ['acervo']:
        saida = APP / 'instalador' / versao()
        print(*(manifesto_acervo(saida, map(pathlib.Path, a[1:])) if a[1:] else arquivos_acervo(saida)))
    elif a == ['publicar']: publicar()
    else: raise SystemExit(__doc__)
