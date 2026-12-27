"""Nome de prova legivel a partir do nome de arquivo da fonte. So muda o que se le: a identidade da prova vem de outro campo."""
import re
PALAVRA = {'portugues': 'português', 'ingles': 'inglês', 'ingl': 'inglês', 'ing': 'inglês', 'port': 'português', 'matematica': 'matemática', 'fisica': 'física', 'quimica': 'química', 'historia': 'história', 'ciencias': 'ciências', 'lingua': 'língua', 'linguas': 'línguas', 'indigena': 'indígena', 'redacao': 'redação', 'ppl': 'PPL', 'exterior': 'no exterior', 'ledor': 'para ledor', 'obejtiva': 'objetiva', 'provaobj': 'prova objetiva', 'cfg': '', 'cfrm': '', 'none': '', 'ano': '', '9o': '9º ano', '3o': '3ª série', '2o': '2ª série', 'njr': 'nível júnior', 'nivela': 'nível A', 'gera': 'gerais', 'idioma': 'idioma'}
ROMANO = re.compile(r'^(?=[IVX])(X{0,3})(IX|IV|V?I{0,3})$')
def arquivo(r):
    """Trecho final do nome de arquivo das provas de vestibular, militares, tecnicas e olimpiadas."""
    r = ' '.join(r.split()).strip(' :')
    if m := re.fullmatch(r'cfg1fase\d+', r): return '1ª fase'
    if m := re.fullmatch(r'f1(?:20\d\d)? ?([a-z]) ?([a-z])', r): return f'1ª fase, versões {m[1].upper()} e {m[2].upper()}'
    if m := re.fullmatch(r'provanivel?(\d)fase(\d)final\w+', r.replace('provaniel', 'provanivel')): return f'fase {m[2]}, nível {m[1]}'
    if re.fullmatch(r'vi20\d\d', r): return ''
    r = re.sub(r'^OBQ None:', '', r); r = re.sub(r'\b(e[fm]) ', lambda m: {'ef': 'ensino fundamental, ', 'em': 'ensino médio, '}[m[1]], r) if re.match(r'e[fm] ', r) else r
    r = re.sub(r'\bprimeira fase\b', '1ª fase', r); r = re.sub(r'\b(\d)fase\b', r'\1ª fase', r); r = re.sub(r'^objetiva 1 fase$', '1ª fase', r); r = re.sub(r'\b(\d)serie\b', r'\1ª série', r); r = re.sub(r'\b(\d)dia\b', r'\1º dia', r); r = re.sub(r'\b(\d)s$', r'\1º semestre', r); r = re.sub(r'\bf(\d)\b', r'\1ª fase', r)
    r = re.sub(r'\b(parte|conhecimentos|prova)(\d)e(\d)\b', r'\1 \2 e \3', r); r = re.sub(r'\b(parte|conhecimentos|prova)(\d)\b', r'\1 \2', r); r = re.sub(r'\bn(\d)( p)?\b', r'nível \1', r); r = re.sub(r'\bnjr p\b', 'njr', r); r = re.sub(r'\bv(\d)\b', r'versão \1', r)
    r = re.sub(r'(1ª fase) (?:tipo )?([a-z])$', lambda m: f'{m[1]}, versão {m[2].upper()}', r); r = re.sub(r'\bmodalidade ([ab])\b', lambda m: 'modalidade ' + m[1].upper(), r); r = re.sub(r'\b(simulado .*) s(\d)$', r'\1, simulado \2', r)
    l = [PALAVRA.get(w, w) for w in r.split() if not re.fullmatch(r'20\d\d|(?=.*\d)(?=.*[a-f])[0-9a-f]{4}|20', w)]; r = ' '.join(filter(None, l))
    if re.fullmatch(r'\d', r): return f'prova {r}'
    r = re.sub(r'(?<=[a-zºª0-9A-Z]) (?=(?:dia|nível|versão|parte|prova|gabarito) |\dª série)(?!prova objetiva)', ', ', r); m = r.split(' ')
    mats = {'português', 'inglês', 'matemática', 'física', 'química', 'história', 'geografia', 'redação'}
    if len(m) > 1 and all(w in mats for w in m): r = ', '.join(m[:-1]) + ' e ' + m[-1]
    return r.replace('SSA 1, dia', 'SSA 1, dia').strip(' ,')
def frase(d):
    """'Conhecimentos ESPECÍFICOS - CARGO 3' vira 'Conhecimentos específicos, cargo 3'."""
    l = [PALAVRA['obejtiva'] if w == 'OBEJTIVA' else 'gerais' if w == 'GERA' else w.lower() if w.isupper() and len(re.sub(r'\W', '', w)) >= 4 and not ROMANO.match(w) or w in {'PARA', 'DE', 'DO', 'DA', 'DOS', 'DAS', 'E', 'O', 'A', 'OS', 'AS', 'EM', 'COM'} else w for w in d.split()]
    d = re.sub(r'\bPré - (?=\w)', 'Pré-', ' '.join(l)); d = re.sub(r'\s+-\s+', ', ', d); d = re.sub(r'\b(Cargos?|Emprego|Específicos|Básicos|Gerais|Complementares|Específica|Básica|Bloco|Área|Especialidade|Perfil|Ênfase|Opção|Disciplina|Grupo)\b(?!:)', lambda m: m[0].lower(), d); return d.strip(' :,-')
def nomear(cabeca, resto, de_arquivo):
    r = arquivo(resto) if de_arquivo else frase(resto); r = r[:1].upper() + r[1:]; n = f'{cabeca}: {r}' if r else cabeca
    return n if len(n) <= 118 else n[:117].rsplit(' ', 1)[0].rstrip(' ,:-') + '…'
