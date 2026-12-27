"""Baixa do Normas.leg.br (Senado Federal) o texto atual das leis que mais caem e separa por artigo.
  python -I leis.py <pasta dos HTML> <saida.json>"""
import sys, os, re, json, html, time, datetime, urllib.request as R, concurrent.futures as X
L = [l.split('|') for l in '''CF|Constituição Federal|constituicao:1988-10-05;1988|Direito Constitucional
LINDB|Lei de Introdução às Normas do Direito Brasileiro|decreto.lei:1942-09-04;4657|Direito Civil
CC|Código Civil|lei:2002-01-10;10406|Direito Civil
CPC|Código de Processo Civil|lei:2015-03-16;13105|Direito Processual Civil
CP|Código Penal|decreto.lei:1940-12-07;2848|Direito Penal
CPP|Código de Processo Penal|decreto.lei:1941-10-03;3689|Direito Processual Penal
CLT|Consolidação das Leis do Trabalho|decreto.lei:1943-05-01;5452|Direito do Trabalho
CTN|Código Tributário Nacional|lei:1966-10-25;5172|Direito Tributário
CDC|Código de Defesa do Consumidor|lei:1990-09-11;8078|Direito do Consumidor
CTB|Código de Trânsito Brasileiro|lei:1997-09-23;9503|Legislação de Trânsito
CE|Código Eleitoral|lei:1965-07-15;4737|Direito Eleitoral
Florestal|Código Florestal (Lei 12.651/2012)|lei:2012-05-25;12651|Direito Ambiental
8112|Servidores públicos federais (Lei 8.112/1990)|lei:1990-12-11;8112|Direito Administrativo
9784|Processo administrativo federal (Lei 9.784/1999)|lei:1999-01-29;9784|Direito Administrativo
14133|Licitações e contratos (Lei 14.133/2021)|lei:2021-04-01;14133|Direito Administrativo
8429|Improbidade administrativa (Lei 8.429/1992)|lei:1992-06-02;8429|Direito Administrativo
12846|Lei Anticorrupção (Lei 12.846/2013)|lei:2013-08-01;12846|Direito Administrativo
8987|Concessões (Lei 8.987/1995)|lei:1995-02-13;8987|Direito Administrativo
11079|Parcerias público-privadas (Lei 11.079/2004)|lei:2004-12-30;11079|Direito Administrativo
13303|Estatais (Lei 13.303/2016)|lei:2016-06-30;13303|Direito Administrativo
12527|Acesso à informação (Lei 12.527/2011)|lei:2011-11-18;12527|Ética no Serviço Público
13709|Proteção de dados pessoais, LGPD (Lei 13.709/2018)|lei:2018-08-14;13709|Segurança da Informação
12965|Marco Civil da Internet (Lei 12.965/2014)|lei:2014-04-23;12965|Segurança da Informação
LRF|Responsabilidade Fiscal (LC 101/2000)|lei.complementar:2000-05-04;101|Administração Financeira e Orçamentária
4320|Normas de orçamento (Lei 4.320/1964)|lei:1964-03-17;4320|Administração Financeira e Orçamentária
8213|Benefícios da Previdência (Lei 8.213/1991)|lei:1991-07-24;8213|Direito Previdenciário
8212|Custeio da seguridade (Lei 8.212/1991)|lei:1991-07-24;8212|Direito Previdenciário
LC123|Simples Nacional (LC 123/2006)|lei.complementar:2006-12-14;123|Direito Tributário
LC214|IBS, CBS e Imposto Seletivo (LC 214/2025)|lei.complementar:2025-01-16;214|Direito Tributário
11340|Lei Maria da Penha (Lei 11.340/2006)|lei:2006-08-07;11340|Legislação Penal Especial
11343|Lei de Drogas (Lei 11.343/2006)|lei:2006-08-23;11343|Legislação Penal Especial
7210|Execução Penal (Lei 7.210/1984)|lei:1984-07-11;7210|Legislação Penal Especial
8072|Crimes hediondos (Lei 8.072/1990)|lei:1990-07-25;8072|Legislação Penal Especial
9455|Tortura (Lei 9.455/1997)|lei:1997-04-07;9455|Legislação Penal Especial
13869|Abuso de autoridade (Lei 13.869/2019)|lei:2019-09-05;13869|Legislação Penal Especial
12850|Organizações criminosas (Lei 12.850/2013)|lei:2013-08-02;12850|Legislação Penal Especial
9296|Interceptação telefônica (Lei 9.296/1996)|lei:1996-07-24;9296|Legislação Penal Especial
10826|Estatuto do Desarmamento (Lei 10.826/2003)|lei:2003-12-22;10826|Legislação Penal Especial
9613|Lavagem de dinheiro (Lei 9.613/1998)|lei:1998-03-03;9613|Legislação Penal Especial
7716|Crimes de racismo (Lei 7.716/1989)|lei:1989-01-05;7716|Legislação Penal Especial
9099|Juizados Especiais (Lei 9.099/1995)|lei:1995-09-26;9099|Direito Processual Civil
10259|Juizados Especiais Federais (Lei 10.259/2001)|lei:2001-07-12;10259|Direito Processual Civil
12016|Mandado de segurança (Lei 12.016/2009)|lei:2009-08-07;12016|Direito Constitucional
7347|Ação civil pública (Lei 7.347/1985)|lei:1985-07-24;7347|Direito Processual Civil
9868|Controle de constitucionalidade (Lei 9.868/1999)|lei:1999-11-10;9868|Direito Constitucional
8069|Estatuto da Criança e do Adolescente (Lei 8.069/1990)|lei:1990-07-13;8069|Direito da Criança e do Adolescente
10741|Estatuto da Pessoa Idosa (Lei 10.741/2003)|lei:2003-10-01;10741|Direitos Humanos
13146|Estatuto da Pessoa com Deficiência (Lei 13.146/2015)|lei:2015-07-06;13146|Direitos Humanos
12288|Estatuto da Igualdade Racial (Lei 12.288/2010)|lei:2010-07-20;12288|Direitos Humanos
8080|Lei Orgânica da Saúde, SUS (Lei 8.080/1990)|lei:1990-09-19;8080|Saúde Pública e SUS
8142|Participação e recursos no SUS (Lei 8.142/1990)|lei:1990-12-28;8142|Saúde Pública e SUS
8742|Assistência social, LOAS (Lei 8.742/1993)|lei:1993-12-07;8742|Serviço Social
9394|Diretrizes e Bases da Educação, LDB (Lei 9.394/1996)|lei:1996-12-20;9394|Legislação Educacional
14113|Fundeb (Lei 14.113/2020)|lei:2020-12-25;14113|Legislação Educacional
6938|Política Nacional do Meio Ambiente (Lei 6.938/1981)|lei:1981-08-31;6938|Direito Ambiental
9605|Crimes ambientais (Lei 9.605/1998)|lei:1998-02-12;9605|Direito Ambiental
9985|Unidades de conservação (Lei 9.985/2000)|lei:2000-07-18;9985|Direito Ambiental
12305|Resíduos sólidos (Lei 12.305/2010)|lei:2010-08-02;12305|Meio Ambiente e Saneamento
11445|Saneamento básico (Lei 11.445/2007)|lei:2007-01-05;11445|Meio Ambiente e Saneamento
6404|Sociedades por ações (Lei 6.404/1976)|lei:1976-12-15;6404|Direito Empresarial
11101|Recuperação e falência (Lei 11.101/2005)|lei:2005-02-09;11101|Direito Empresarial
9504|Lei das Eleições (Lei 9.504/1997)|lei:1997-09-30;9504|Direito Eleitoral
LC64|Inelegibilidade (LC 64/1990)|lei.complementar:1990-05-18;64|Direito Eleitoral
8906|Estatuto da Advocacia (Lei 8.906/1994)|lei:1994-07-04;8906|Ética Profissional'''.split('\n')]
TIT = re.compile(r'^(PARTE|LIVRO|T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O|Se[çc][ãa]o|Subse[çc][ãa]o|ATO DAS DISPOSI|DISPOSI[ÇC][ÕO]ES)\b')
def g(u):
    for k in range(4):
        try: return R.urlopen(R.Request(u, headers={'User-Agent': 'estudo'}), timeout=60).read()
        except Exception as e: z = e; time.sleep(2 + 3 * k)
    raise z
def uma(l):
    s, nome, urn, mat = l; arq = os.path.join(sys.argv[1], s + '.html'); meta = arq + '.json'
    try:
        if not os.path.exists(meta):
            d = json.loads(g(f'https://normas.leg.br/api/public/normas?urn=urn:lex:br:federal:{urn}&tipo_documento=maior-detalhe'))
            H = [e for e in (d['encoding'] if isinstance(d['encoding'], list) else [d['encoding']]) if 'html' in e['encodingFormat'] and ';pt' in e['@id']]; e = next((x for x in H if 'versao.atualizada' in x['@id']), None) or max(H, key=lambda x: x['@id'].split('@')[-1])
            b = g(e['contentUrl'].replace('/api/binario/', '/api/public/binario/')); open(arq, 'wb').write(b)
            alt = sorted({m for m in re.findall(r'@(\d{4}-\d\d-\d\d)', json.dumps(d))}); json.dump(dict(versao=e['@id'].split('@')[-1].split('~')[0], datas=alt[-3:], fonte=e['contentUrl'], baixada=str(datetime.date.today())), open(meta, 'w'))
        t = re.sub(r'<(style|script|head)\b.*?</\1>', '', open(arq, encoding='utf-8', errors='replace').read(), flags=re.S); t = re.sub(r'<(strike|s|del)\b[^>]*>.*?</\1>', '', t, flags=re.S)
        t = html.unescape(re.sub('<[^>]+>', '', re.sub(r'</(p|div|li|h\d|tr)>|<br\s*/?>', '\n', t))); ls = [' '.join(x.split()) for x in t.split('\n')]; ls = [x for x in ls if x]
        return s, nome, mat, json.load(open(meta)), ls, None
    except Exception as e: return s, nome, mat, None, None, str(e)[:120]
def partes(ls):
    """[[titulo, [linhas de artigo]]]: cada artigo e um texto so, com paragrafos em linhas."""
    r = []; tit = []; dentro = False
    for x in ls:
        a = re.match(r'^Art\.? ?\d', x)
        if TIT.match(x) and len(x) < 200: tit = [x] if dentro or not tit else tit + [x]; dentro = False; continue
        if a: 
            r.append([' · '.join(tit) if not dentro else r[-1][0] if r else '', x]); dentro = True; continue
        if dentro: r[-1][1] += '\n' + x
        elif tit and len(x) < 200: tit.append(x)
    return r
def da_api(d):
    """Texto atual montado pela ultima versao de cada dispositivo. Usado nas leis sem HTML consolidado."""
    r = []; tira = lambda t: ' '.join(html.unescape(re.sub('<[^>]+>', '', t or '')).split())
    def ultima(p):
        w = p.get('workExample') or []; w = sorted(w if isinstance(w, list) else [w], key=lambda x: x.get('legislationDate') or '')
        b = [x for x in w if x.get('legislationType') != 'Vetoed_Text_Change_Version'] or w; return b[-1] if b else {}
    def anda(p, tit, art):
        if not isinstance(p, dict): return
        i = p.get('legislationIdentifier', '').split('!')[-1]; f = i.split('_')[-1]; v = ultima(p); nome = tira(v.get('name') or p.get('name')); t = tira(v.get('text')); tipo = v.get('legislationType') or ''
        if tipo.startswith('Suppression') or t == '(Suprimido)': return
        if re.match(r'(prt|liv|tit|cap|sec|sub)\d', f): tit = tit[:] + [' '.join(x for x in (nome, t) if x)]
        elif re.match(r'art\d', f) and '_' not in i: art = [' · '.join(tit[-2:]), nome]; r.append(art)
        elif art and t: art[1] += (' ' if f == 'cpt' else '\n' + nome + ' ') + t + (' (Ver decisão do STF sobre este dispositivo.)' if 'Court_Decision' in tipo else '')
        elif re.match(r'(anx|ane)', f): art = [nome or 'Anexo', t]; r.append(art)
        c = p.get('hasPart') or []
        for x in c if isinstance(c, list) else [c]: anda(x, tit, art)
    anda(d['hasPart'], [], None); datas = [x for x in re.findall(r'"legislationDate": "(\d{4}-\d\d-\d\d)"', json.dumps(d))]
    return [a for a in r if len(a[1]) > 12], max(datas)
if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True); S = []
    with X.ThreadPoolExecutor(4) as p:
        for s, nome, mat, meta, ls, erro in p.map(uma, L):
            if erro: print(s, 'ERRO', erro); continue
            a = partes(ls)
            if s in ('14133', 'LC214', 'CPC', '13303', '12527', '13869'):
                arq = os.path.join(sys.argv[1], s + '.api.json')
                if not os.path.exists(arq): open(arq, 'wb').write(g('https://normas.leg.br/api/public/normas?urn=urn:lex:br:federal:' + next(l[2] for l in L if l[0] == s) + '&tipo_documento=maior-detalhe'))
                b, v = da_api(json.load(open(arq, encoding='utf-8')))
                if len(b) >= len(a) * .97: a = b; meta['versao'] = v
            S.append(dict(sigla=s, nome=nome, materia=mat, versao=meta['versao'], fonte=meta['fonte'], baixada=meta['baixada'], artigos=a)); print(s, meta['versao'], meta['datas'], len(a), sum(len(x[1]) for x in a), a[-1][1][:50] if a else '')
    json.dump(S, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False)
