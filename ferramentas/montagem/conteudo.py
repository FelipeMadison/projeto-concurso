"""Poe no acervo o material de estudo: fichas por materia, leis, guias de redacao, exemplos, repertorio e provas discursivas.
Uso: python -X utf8 -I conteudo.py <pasta do conteudo> <acervo.db>   (rode depois de acervo.py; apaga e refaz so as tabelas de material)
Pasta: fichas.json, guias.json, temas_enem.json, redacao.json (exemplos, eixos, regras), leis.json (leis.py) e discursivas.json (discursivas.py)."""
import hashlib, json, pathlib, re, sqlite3, sys, unicodedata
AREAS = {
    'Básicas': ['Língua Portuguesa', 'Matemática', 'Raciocínio Lógico', 'Matemática Financeira', 'Estatística', 'Informática', 'Atualidades', 'Redação Oficial', 'Ética no Serviço Público', 'Língua Inglesa', 'Língua Espanhola', 'Legislação do Órgão'],
    'Direito': ['Direito Constitucional', 'Direito Administrativo', 'Direito Penal', 'Direito Processual Penal', 'Direito Civil', 'Direito Processual Civil', 'Direito Tributário', 'Direito do Trabalho', 'Direito Processual do Trabalho', 'Direito Previdenciário', 'Direito Eleitoral', 'Direito Empresarial', 'Direito do Consumidor', 'Direito Ambiental', 'Direito da Criança e do Adolescente', 'Direitos Humanos', 'Direito Internacional', 'Direito Militar', 'Legislação Penal Especial', 'Legislação de Trânsito', 'Filosofia do Direito', 'Ética Profissional'],
    'Gestão, contas e economia': ['Administração Geral', 'Administração Pública', 'Administração Financeira e Orçamentária', 'Contabilidade Geral', 'Contabilidade Pública', 'Auditoria', 'Controle Externo', 'Economia', 'Gestão de Pessoas', 'Gestão de Projetos e Processos', 'Materiais e Logística', 'Mercado Financeiro e Bancário', 'Regulação', 'Arquivologia', 'Biblioteconomia', 'Comunicação Social', 'Museologia e Patrimônio', 'Política Internacional'],
    'Segurança': ['Criminologia', 'Criminalística', 'Medicina Legal', 'Segurança Pública e Inteligência', 'Segurança do Trabalho'],
    'Tecnologia': ['Desenvolvimento de Software', 'Banco de Dados', 'Redes de Computadores', 'Segurança da Informação', 'Infraestrutura de TI', 'Governança de TI', 'Ciência de Dados', 'Telecomunicações'],
    'Vestibular e Enem': ['Biologia', 'Física', 'Química', 'História', 'Geografia', 'Filosofia', 'Sociologia', 'Literatura', 'Artes'],
    'Educação': ['Pedagogia', 'Legislação Educacional', 'Educação Especial e Libras', 'Educação Física'],
    'Saúde': ['Saúde Pública e SUS', 'Medicina', 'Enfermagem', 'Farmácia', 'Odontologia', 'Fisioterapia', 'Nutrição', 'Psicologia', 'Serviço Social', 'Terapia Ocupacional', 'Fonoaudiologia', 'Análises Clínicas', 'Radiologia', 'Vigilância Sanitária', 'Medicina Veterinária'],
    'Engenharia e ambiente': ['Engenharia Civil', 'Engenharia Elétrica e Eletrônica', 'Engenharia Mecânica', 'Engenharia Florestal', 'Arquitetura e Urbanismo', 'Agronomia', 'Geologia e Mineração', 'Geoprocessamento e Cartografia', 'Meio Ambiente e Saneamento']}
J = lambda f: json.loads(pathlib.Path(f).read_text('utf-8')); T = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
simples = lambda t: ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if not unicodedata.combining(c))
VAZIAS = set('a o as os e de da do das dos em no na nos nas por para com sem um uma ao aos à às ou que se'.split())
palavras = lambda t: [p for p in re.split(r'[^0-9a-z]+', simples(t)) if p]
def limpar(t):
    """Junta o paragrafo que a quebra de pagina partiu e tira rodape."""
    t = re.sub(r'(?im)^\W*(cargo|especialidade)?\s*\d*\s*:?\s*[–-]\s*\d+\s*[–-]\s*$', '', t or ''); t = re.sub(r'(?<![.:;?!”"\n])\n{2,}(?=[a-zà-ú(])', ' ', t)
    t = re.sub(r'(pontos?\][;.,]?(?: e)?)\s+(?=\d+(?:\.\d+)?\s+\S)', r'\1\n\n', t)  # cada aspecto na sua linha
    t = re.sub(r'(?i)^\s*(?:quest[ãa]o discursiva|estudo de caso|discursiva)\s*(?:\d+\s*)?\n+', '', t)
    return re.sub(r'\n{3,}', '\n\n', t).strip()

CAMPOS = [('linhas_min/linhas_max', 'número de linhas'), ('linhas_min', 'mínimo de linhas'), ('linhas_max', 'máximo de linhas'), ('linhas', 'número de linhas'), ('pontos por', 'pontos de cada critério'), ('pontos exatos', 'pontos de cada critério'), ('criterios', 'critérios'), ('modelo', 'regra sobre modelo pronto'), ('total', 'total de pontos'), ('nota_minima', 'nota mínima'), ('minima', 'nota mínima'), ('zera', 'o que zera'), ('formula', 'fórmula da nota'), ('gênero', 'gênero do texto'), ('genero', 'gênero do texto'), ('tipo', 'tipo de texto'), ('módulos de desconto', 'desconto por erro'), ('outras hipóteses de zero', 'outras hipóteses de zero')]
def faltas(l):
    """So o que o estudante precisa conferir no edital; recado de quem coletou (HTTP, URL, copia) fica fora da tela."""
    s = []
    for x in l:
        n = next((v for k, v in CAMPOS if x.lower().startswith(k)), 'retificações do edital' if re.match(r'(?i)retifica|aditivo', x) else None)
        if n and n not in s: s.append(n)
    return s
def dar_cartoes(t):
    """Os cartoes do topico, mais o do exemplo, sem frente repetida. O id segue o topico e a frente: reescrever o verso nao zera a agenda."""
    ex = t.get('exemplo'); vistas = set(); s = []
    for c in (t.get('cartoes') or []) + ([{'frente': ex['pergunta'], 'verso': ex['resposta']}] if ex else []):
        frente, verso = c['frente'].strip(), c['verso'].strip(); k = ' '.join(simples(frente).split())
        if frente and verso and k not in vistas: vistas.add(k); s.append({'id': 'c' + hashlib.sha1(f"{t['id']}|{frente}".encode()).hexdigest()[:10], 'frente': frente, 'verso': verso})
    return s
def conferir_ficha(materia, f):
    """O banco recusa a resposta de um cartao fora desta forma, e a sessao de estudo pararia nele."""
    assert 1 <= len(materia) <= 120 and materia.isprintable(), f'materia da ficha: de 1 a 120 caracteres ({materia[:40]!r})'
    ids = [c['id'] for t in f['topicos'] for c in t['cartoes']]
    assert all(re.fullmatch(r'c[0-9a-f]{10}', i) for i in ids) and len(set(ids)) == len(ids), f'id de cartao invalido ou repetido em {materia}'
def conferir_quesitos(uid, quesitos):
    """O banco guarda ate 20 quesitos, com notas de 0 a 1000."""
    assert len(quesitos) <= 20 and all(0 <= c <= 1000 for _, b in quesitos for c, _t in b), f'quesitos que o aplicativo nao guarda na proposta {uid}'
def guia_de(x):
    """Guia pelo tipo e pela banca. Quando a banca nao e conhecida, o guia geral."""
    ev, tipo = x['evento'], x['tipo']; fgv = bool(re.search(r'(?i)^(TRF1|CPNU ?2)', ev))
    if re.search(r'(?i)exame de ordem', ev): return 'oab'
    if tipo in ('Sentença', 'Parecer', 'Estudo de caso'): return {'Sentença': 'sentenca', 'Parecer': 'parecer', 'Estudo de caso': 'estudo'}[tipo]
    if tipo.startswith('Peça'): return 'juridicas'
    return 'fgv' if fgv else 'cebraspe'
def resolucoes(d, f, por):
    """Resolucoes comentadas (arquivo opcional). A questao e achada pelo h; a lista [id, h] serve ao filtro da tela."""
    if not f.exists(): return 0
    lista, vistos = [], set()
    for r in J(f):
        h = r['h']; assert h not in vistos, f'resolução {h}: h repetido'; vistos.add(h)
        q = d.execute('SELECT id,alternativas,gabarito,ce FROM questao WHERE h=?', (h,)).fetchone(); assert q, f'resolução {h}: não há questão com esse h no acervo'
        k, alternativas, gabarito, ce = q; letras = ['C', 'E'] if ce else list('ABCDE'[:len(json.loads(alternativas))])
        assert r['gabarito'] == gabarito, f"resolução {h}: gabarito {r['gabarito']} diferente do acervo ({gabarito})"
        assert [a['letra'] for a in r['alternativas']] == letras, f'resolução {h}: as alternativas precisam ser {letras}, nesta ordem'
        assert [a['letra'] for a in r['alternativas'] if a['certa'] is True] == [gabarito] and all(isinstance(a['certa'], bool) for a in r['alternativas']), f'resolução {h}: "certa" só pode ser verdadeiro na letra {gabarito}'
        por('resolucao:' + h, {c: v for c, v in r.items() if c != 'h'}); lista.append([k, h])
    por('resolucoes', sorted(lista)); return len(lista)
def main(pasta, arq):
    pasta = pathlib.Path(pasta); d = sqlite3.connect(arq); nomes = dict(d.execute('SELECT nome,id FROM materia')); na_lista = {}
    d.executescript("""DROP TABLE IF EXISTS material; DROP TABLE IF EXISTS artigo; DROP TABLE IF EXISTS busca_lei;
      CREATE TABLE material(chave TEXT PRIMARY KEY, valor TEXT NOT NULL) WITHOUT ROWID; CREATE TABLE artigo(id INTEGER PRIMARY KEY, lei TEXT NOT NULL, ordem INTEGER NOT NULL, texto TEXT NOT NULL);
      CREATE VIRTUAL TABLE busca_lei USING fts5(texto, content='', tokenize="unicode61 remove_diacritics 2");""")
    por = lambda k, v: d.execute('INSERT INTO material VALUES(?,?)', (k, T(v)))
    ultimo = len(json.loads(d.execute("SELECT valor FROM meta WHERE nome='indice'").fetchone()[0])['p'])  # as da lista ocupam 1..N; anuladas vem depois
    def conta(m, busca):
        p = palavras(busca); return d.execute('SELECT count(*) FROM busca b JOIN questao q ON q.id=b.rowid WHERE busca MATCH ? AND q.materia=? AND q.id<=?', (' '.join(f'"{x}"*' for x in p), nomes.get(m), ultimo)).fetchone()[0] if p else 0
    # fichas: a busca de cada topico precisa achar questoes; senao, tenta uma mais curta
    F = {f['materia']: f for f in J(pasta / 'fichas.json')}; area = {m: a for a, l in AREAS.items() for m in l}; falta = sorted(set(F) ^ set(area)); assert not falta, falta; sem = trocadas = 0; indice = []
    for m, f in F.items():
        for t in f['topicos']:
            b, n = t['busca'], conta(m, t['busca'])
            if n < 5:
                p = [x for x in re.findall(r'[\wÀ-ú-]+', t['busca'] + ' ' + t['nome']) if x.lower() not in VAZIAS and len(x) > 3]; op = [' '.join(p[i:i + 2]) for i in range(len(p) - 1)] + p
                n, b = max(((conta(m, x), x) for x in op[:12]), default=(0, ''), key=lambda x: (min(x[0], 5), len(x[1].split()), -x[0])); trocadas += 1
            if n < 5: b, n = '', 0; sem += 1
            t['busca'], t['questoes'] = b, n; t['cartoes'] = dar_cartoes(t)
        # a contagem vem de busca por palavras, nao de quanto a banca cobra: a tela diz "questoes encontradas"
        f['topicos'].sort(key=lambda t: -t['questoes']); conferir_ficha(m, f); por('ficha:' + m, f)
    total = dict(d.execute('SELECT m.nome,count(*) FROM questao q JOIN materia m ON m.id=q.materia WHERE q.id<=? GROUP BY 1', (ultimo,)))
    # leis
    leis = []; k = 0
    for l in J(pasta / 'leis.json'):
        por('lei:' + l['sigla'], l); leis.append({c: l[c] for c in ('sigla', 'nome', 'materia', 'versao', 'fonte', 'baixada', 'ate') if c in l} | {'artigos': len(l['artigos'])})
        for i, (t, x) in enumerate(l['artigos']): k += 1; d.execute('INSERT INTO artigo VALUES(?,?,?,?)', (k, l['sigla'], i, x)); d.execute('INSERT INTO busca_lei(rowid,texto) VALUES(?,?)', (k, f"{l['nome']} {t} {x}"))
    for a, l in AREAS.items():
        for m in l: indice.append(dict(nome=m, area=a, topicos=[t['nome'] for t in F[m]['topicos']], questoes=total.get(m, 0), leis=[x['sigla'] for x in leis if x['materia'] == m]))
    por('materiais', sorted(J(pasta / 'materiais.json'), key=lambda x: x['titulo'].lower()))
    por('indice', dict(materias=indice, leis=leis))
    # redacao
    R = J(pasta / 'redacao.json'); G = J(pasta / 'guias.json'); ex = {e['id']: e for e in R['exemplos']}
    for g in G:
        g['regras'] = [R['regras'][x] | {'falta': faltas(R['regras'][x]['falta'])} for x in g['regras']]; assert all(e in ex for e in g['exemplos']), g['id']; g['exemplos'] = [{c: ex[e][c] for c in ('id', 'prova', 'genero', 'tema')} for e in g['exemplos']]; por('guia:' + g['id'], g)
    for e in ex.values():
        achar = lambda x: re.search(r'\s+'.join(map(re.escape, x.split())), e['texto']); novas = []
        for a in e['anotacoes']:
            m = achar(a['trecho']) or achar(' '.join(a['trecho'].split()[:5]))
            if m: novas.append(a | {'trecho': m[0]})
            else: print('trecho nao achado', e['id'], a['trecho'][:50])
        e['anotacoes'] = novas
        por('exemplo:' + e['id'], e)
    for i, e in enumerate(R['eixos']): por(f'eixo:{i}', e)
    enem = J(pasta / 'temas_enem.json'); P = []
    for i, x in enumerate(J(pasta / 'discursivas.json')):
        en = limpar(x['enunciado'])
        if x['ruim'] or len(en) < 80 or re.search(r'(?i)no caderno de rascunho|folha de texto definitivo', en): continue
        n = len(P) + 1; pad = limpar(x['padrao']); uid = int(hashlib.sha1((x['uid'] + x['prova'] + str(x['rotulo']) + en[:200]).encode()).hexdigest()[:11], 16)
        ev = re.sub(r'\s+', ' ', x['evento'].replace('_', ' ')).strip(); ev = re.sub(rf'\s{(x["ano"] or 0) % 100:02d}\b', '', ev); org = (x['orgao'] or '').replace('_', ' '); org = re.sub(rf'\s{(x["ano"] or 0) % 100:02d}\b', '', org).strip(); org = '' if org.lower() in ev.lower() else org
        conferir_quesitos(uid, x['quesitos'])
        p = dict(id=uid, evento=ev, orgao=org, ano=x['ano'], prova=x['prova'], rotulo=x['rotulo'], tipo=x['tipo'], linhas=x['linhas'])
        P.append([uid, ev, org, x['ano'], x['prova'], x['tipo'], x['linhas'], bool(pad), re.sub(r'\s+', ' ', en)[:420], guia_de(x)]); d.execute('INSERT OR IGNORE INTO material VALUES(?,?)', (f'proposta:{uid}', T(p | dict(enunciado=en, padrao=pad, definitivo=x['definitivo'], quesitos=[[limpar(a), [[c, limpar(t)] for c, t in b]] for a, b in x['quesitos']]))))
    vistos = set(); P = [p for p in P if not (p[0] in vistos or vistos.add(p[0]))]; P.sort(key=lambda p: (-(p[3] or 0), p[1]))
    por('propostas', P)
    vistos = {}
    for g in G:
        for x in g['regras']: vistos.setdefault((x['nome'], x['tipo']), x | {'guia': g['id']})
    por('editais', sorted(vistos.values(), key=lambda x: x['nome'].lower()))
    # analises de redacoes reais (sem o texto do candidato) e estruturas coringa
    ids = {g['id'] for g in G}; A = J(pasta / 'analises.json'); C = J(pasta / 'coringas.json')
    for a in A:
        assert a['guia'] in ids and a['fonte']['url'].startswith('http') and 'texto' not in a, a['id']; por('analise:' + a['id'], a)
    A.sort(key=lambda a: (-a['ano'], a['exame'], a['id'])); por('analises', [{c: a[c] for c in ('id', 'guia', 'exame', 'ano', 'tema', 'genero', 'classe')} for a in A])
    for c in C: assert set(c['guias']) <= ids and all(len(x['partes']) == len(c['blocos']) for x in c['exemplos']), c['id']
    por('coringas', C)
    porid = {a['id']: a for a in A}; Z = J(pasta / 'sinteses.json')
    for z in Z:
        z['guia'] = next(a['guia'] for a in A if a['exame'] == z['exame'])
        for c in z['comuns']: c['exemplos'] = [dict(id=i, ano=porid[i]['ano']) for i in c['exemplos']]
    por('sinteses', Z)
    por('redacao', dict(guias=[{c: g[c] for c in ('id', 'nome', 'grupo', 'genero', 'linhas', 'tempo', 'resumo')} for g in G], eixos=[dict(eixo=e['eixo'], perguntas=e['perguntas']) for e in R['eixos']], enem=enem, propostas=len(P)))
    resolvidas = resolucoes(d, pasta / 'resolucoes.json', por)
    d.commit(); d.execute("INSERT INTO busca_lei(busca_lei) VALUES('optimize')"); d.commit(); d.execute('VACUUM'); d.close()
    print(dict(resolucoes=resolvidas, fichas=len(F), topicos=sum(len(f['topicos']) for f in F.values()), buscas_trocadas=trocadas, topicos_sem_questao=sem, cartoes=sum(len(t['cartoes']) for f in F.values() for t in f['topicos']), topicos_sem_cartao=sum(not t['cartoes'] for f in F.values() for t in f['topicos']), leis=len(leis), artigos=k, guias=len(G), exemplos=len(ex), eixos=len(R['eixos']), propostas=len(P), com_padrao=sum(p[7] for p in P)))
if __name__ == '__main__': main(*sys.argv[1:3])
