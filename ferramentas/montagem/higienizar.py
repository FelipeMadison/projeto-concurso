"""Higiene do texto extraído, sem renumerar alternativas ou inferir respostas."""
import re

# Delimitadores confirmados por pares e pelo contexto das fórmulas.
_GLIFOS = str.maketrans("ሺሻሼሽሾሿቀቁቂቃቄቅ", "(){}[]()[]{}")
_CONTROLES = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
_LISTA = re.compile(r"(?m)^\|-(?= [^\n]+\n2- )")
_CABECALHO = re.compile(
    r"Prova:\s*Bran[çc]a(?=\s*(?:$|[-–]|PS-EFOMM|Processo Seletivo))|"
    r"Exame de Conhecimentos(?:\.{3,}|(?=\s*[-–]\s*Prova:))", re.I,
)
_ANEXO = re.compile(
    r"\s+(?:(?:• \d+ • )?(?:QUÍMICA Constantes\b|FÍSICA Constantes Físicas\b)|"
    r"• \d+ • TABELA PERIÓDICA\b|"
    r"Os Textos \d+(?:, \d+)* e \d+ servem de base [àa]s? [Qq]uest(?:ão|ões) \d+|"
    r"(?:▬ )?RASCUNHO(?: RASCUNHO)*(?:\s*(?:\d+)?$| (?:▬|[A-F0-9]{32}|CONCURSO DE ADMISSÃO|MATEMÁTICA\b))|"
    r"Rascunho(?: CIÊNCIAS)?$|TIPO 1 – BRANCA Rascunho Realização|"
    r"Espaço livre (?:Historicamente, a química|Com base no documentário Histórias da fome no Brasil|Soluções de glutaraldeído)\b|"
    r"(?:\d{1,2} )?FÍSICA Nas questões (?:de Física|com respostas numéricas)|"
    r"Direction: Read (?:text [IVX]+ to|the text below and) answer questions \d+|"
    r"PARA AS QUESTÕES (?:DE )?\d+ [Aa] \d+ *, (?:RESPONDA DE ACORDO COM O TEXTO|ESCOLHA A ALTERNATIVA)|"
    r"(?:\d{1,2} )?SSA (?:UPE )?[–-] \dª FASE \dº DIA\b|"
    r"(?:(?:\d{1,2} )?(?:INGLÊS|ESPANHOL) )(?=Text[o]? \d+ (?:\(|for |para las ))|"
    r"Texto para (?:las cuestiones \d+|as duas próximas questões)|"
    r"(?:• \d+ • |\d{1,2} )?As questões (?:de )?(?:números )?\(?\d+\)? [ae] \(?\d+\)? "
    r"(?:referem-se (?:ao|à)|devem ser respondi-?das com base|avaliam o conhecimento de língua estrangeira)|"
    r"(?:(?:Atenção|Instruções): )?Para responder às questões (?:de números )?\d+ [ae] \d+|"
    r"(?:Língua Estrangeira \(Inglês\) |TEXT *[IVX]* )?Read the text below and answer "
    r"(?:questions? \d+|the (?:following three|five) questions)|"
    r"Leia atentamente o texto a seguir para responder às questões de \d+|"
    r"(?:\. COMUNICAÇÃO E EXPRESSÃO \. )?QUESTÕES \d+ [ae] \d+ Leia atentamente o texto|"
    r"(?:\d{1,2} )?Text \d+ \(?for questions? \d+|"
    r"(?:• )?Texto \d+ \(questões (?:de )?\d+|"
    r"Questões de \d+ a \d+ \(Opção (?:Inglês|Espanhol)\)|"
    r"ATENÇÃO: use o (?:enunciado|caso clínico) a seguir para responder|"
    r"PRÓ-REITORIA DE ENSINO DEPARTAMENTO DE INGRESSO\b|"
    r"\d{1,2} O texto e as imagens que se seguem referem-se às questões \d+)"
)

_ROTULO = re.compile(
    r"^(?:QUESTÃO\s*\d+\s+(?=(?-i:[A-ZÁÉÍÓÚ]))|[°ºª]\s*quest\s*[aã]o\b\s*|quest[aã]o\s*\d+(?:[ \t]*[:.°ºª–-]\s*|[ \t]*\n\s*))",
    re.I,
)
_EFOMM = re.compile(
    r"(?:\s+(?:s/14|n14|Sn Aa\.|P Focesso Sel|Prova: Brança|16º Questã|[\x22*])\s*)?"
    r"(?:\s*(?:MATEMÁTICA e )?FÍSICA)?(?:\s*PS-EFOMM/\s*\d{4}\.?(?:\s*27º Questãe)?)?"
    r"\s*Processo Seletivo EFOMM/\s*\d{4}\b", re.I,
)
_RODAPE = re.compile(
    r"\s+(?:p[áa]gina\s+\d+\s+de\s+\d+\s*$|espaço para rascunho\s*$|"
    r"(?:Tipo\s+[1-4][\s̶–-]+(?:Branca|Azul|Verde|Amarela)\s*){2,}|"
    r"PROVA COMENTADA\s*[∙•-]\s*\d+[ºª]?\s*FASE\b|"
    r"exame de conhecimentos\.{3,}|(?:\d+\s+)?(?:ENEM20\d\d){2,}|"
    r"(?:\.{5,}\s*)?[cesanr]{24,}\w*\s*$)", re.I,
)
_BLOCO = re.compile(
    r"\s+(?:textos? para as quest[õo]es\s+(?:de\s+)?\d+|"
    r"text\s+[ivx\d]+\s+read the text below\b|"
    r"leia o texto(?: e observe a figura)?(?: a seguir| abaixo)?[, ]+para responder [àa]s quest[õo]es\s+(?:de\s+)?\d+|"
    r"(?:RASCUNHO\s+|LÍNGUA INGLESA\s+)?Directions:\s*(?:Read (?:the text below|text [IVX]+) and )?answer questions \d+|"
    r"INSTRUÇÕES PARA A REDAÇÃO\s+1\b|"
    r"RASCUNHO PROVA DISCURSIVA\b|Direction:\s*Consider text [IVX]+ to answer)", re.I,
)
_NOTA = re.compile(r"\s+(?=(?i:Note e adote\s*:)|NOTE E ADOTE\b)")
# Cabeçalho corrente ou instrução do próximo bloco que vazou para uma alternativa.
_VAZAMENTO = re.compile(
    r"\s+(?:(?:\d{1,3}\s+)?(?:•\s*)?(?:(?:\d{4})?(?:ENEM20\d\d)+\s*)?"
    r"(?:LINGUAGENS, CÓDIGOS|CIÊNCIAS HUMANAS|CIÊNCIAS DA NATUREZA|MATEMÁTICA)[^•]{0,40}?TECNOLOGIAS(?: E REDAÇÃO)?"
    r"(?=\s*•\s*\d[ºª]\s*DIA|\s+Questões de \d)|"
    r"(?<=[.!?] )Questões de \d+ a \d+(?:\s*\((?i:opção \w+)\))?\s*$|"
    r"(?:(?:Instruç(?:ão|ões):|Sobre isso,|Nesse sentido,)\s*)?(?:"
    r"(?i:leia os? textos?\b[^?]{0,90}?\brespond(?:er|a)\b[^?]{0,20}?quest(?:ão|ões)(?:(?:\s+de)?\s*$|\s+(?:de\s+)?(?:(?:números?|nos|n[º°]s?\.?)\s+)?\d))|"
    r"(?i:textos? para as quest[õo]es\s+(?:de\s+)?(?:números?\s+)?\d)|"
    r"Para as quest[õo]es\s+(?:de\s+)?\d+[^?.]{0,12}?, leia o texto|"
    r"Para responder (?:[àa] )?quest[ãa]o \d+, leia o texto|"
    r"Directions:\s*Read|INSTRUÇÕES PARA A REDAÇÃO\s*(?:1\b|•)|"
    r"Desempenho dos [Cc]andidatos\b|Objetivo da Questão\b|Leia o texto a seguir:\s*$)|"
    r"(?:Sobre isso|Nesse sentido),\s*leia o Texto \d)"
)
_OPCAO = re.compile(r"(?<!\S)([A-E])\s*\([ \t]*(?:\)|J(?=[a-z]))[ \t]*")
_ESPACOS = re.compile(r"[ \t]+")
_SEPARADOR = re.compile(r"#{5,}")


def limpar_texto(texto, pdf=False):
    """Preserva parágrafos e o operador lógico ¬ fora de blocos de PDF."""
    if not texto.isascii() and re.search("[ሺ-ቅ]", texto):
        texto = texto.translate(_GLIFOS)
    texto = _CONTROLES.sub(" ", texto)
    if "\xad" in texto:
        texto = re.sub(r"\xad[ \t]*\n?[ \t]*", "", texto)
    if pdf and "¬" in texto:
        texto = texto.replace("¬", " ")
    if "#####" in texto:
        texto = _SEPARADOR.sub(" ", texto)
    if "  " in texto or "\t" in texto or " \n" in texto or "\n " in texto:
        texto = "\n".join(_ESPACOS.sub(" ", linha).strip() for linha in texto.split("\n"))
    return texto.strip()


def _separar(enunciado):
    marcadores = list(_OPCAO.finditer(enunciado))
    if "".join(m[1] for m in marcadores) != "ABCDE":
        return enunciado, []
    partes = [enunciado[:marcadores[0].start()].strip()]
    for i, m in enumerate(marcadores):
        fim = marcadores[i + 1].start() if i < 4 else len(enunciado)
        partes.append(enunciado[m.end():fim].strip())
    if not all(partes) or len(set(partes[1:])) != 5:
        return enunciado, []
    return partes[0], partes[1:]


def higienizar(q):
    """Atualiza somente os campos textuais do registro de montagem."""
    e, alts = q["enunciado"], q["alternativas"]
    if not alts and not q.get("ce") and "(" in e:
        e, alts = _separar(e)
    pdf = "¬" in e and (bool(re.match(r"^\{\d+\}", e)) or "¬\n" in e or
                       any("#####" in a or "¬ ¬" in a for a in alts))
    if pdf:
        e = re.sub(r"^\{\d+\}\s*", "", e)
    e = _LISTA.sub("1-", limpar_texto(e, pdf))
    while (novo := _ROTULO.sub("", e)) and novo != e:
        e = novo
    if pdf and (q.get("figura") or q.get("fig")) and alts and all(
        re.fullmatch(r"[¬\s]+", a) for a in alts
    ):
        alts = [f"Figura {chr(65 + i)}" for i in range(len(alts))]
    limpas = []
    for i, original in enumerate(alts):
        a = _CABECALHO.split(original, 1)[0]
        if "EFOMM" in a.upper():
            if rodape := _EFOMM.search(a):
                a = re.split(r"\s+(?:- )?(?:Prova: Bran[çc]a|Processo (?:Sele?\b|£))",
                             a[:rodape.start()], 1)[0]
        if len(a) >= 12:
            a = _RODAPE.split(a, 1)[0]
        a = _VAZAMENTO.split(a, 1)[0]
        if i == len(alts) - 1:
            if "#####" in a and (pdf or re.search(r"\s#{5,}(?:\s*$|\s+Texto para as quest)", a, re.I)):
                a = a.split("#####", 1)[0]
            a = _ANEXO.split(a, 1)[0]
            a = _BLOCO.split(a, 1)[0]
            if len(original) > 250 and len(alts) > 1:
                tamanhos = sorted(map(len, alts[:-1]))
                if len(original) > 3.5 * tamanhos[len(tamanhos) // 2]:
                    a = re.split(r"\s+(?:Objetivo da Questão|Desempenho dos candidatos)\s+", a, 1)[0]
        if m := _NOTA.search(a):
            nota = limpar_texto(a[m.end():], pdf)
            if nota not in e:
                e += "\n\n" + nota
            a = a[:m.start()]
        limpas.append(limpar_texto(a, pdf) or original)
    q["enunciado"] = e or q["enunciado"]
    q["alternativas"] = limpas
    if q.get("apoio"):
        q["apoio"] = limpar_texto(q["apoio"]) or q["apoio"]
