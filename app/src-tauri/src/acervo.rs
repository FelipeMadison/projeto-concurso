//! Acervo que acompanha o aplicativo: banco so de leitura, sem cifra (sao provas publicas). As respostas da pessoa nunca ficam aqui.
use crate::{sha_de, simples, txt, Config, Res};
use rusqlite::{Connection, OpenFlags, OptionalExtension};
use serde_json::{json, Value};
use std::{path::Path, sync::{Mutex, MutexGuard, OnceLock}};

/// Documento de mentira a que os cadernos do acervo se ligam: o texto deles vem de `acervo.db`.
pub const SHA_ACERVO: &str = "acacacacacacacacacacacacacacacacacacacacacacacacacacacacacacacac";
/// Pacote da OAB da versao 0.7.0. Ele nao precisa mais estar na pasta.
pub const SHA_OAB: &str = "0d490f5cf8a94c120b9b4c192d87780c64f96b6370ab7d1e30c85560fd259c66";
pub fn sem_arquivo(sha: &str) -> bool { sha == SHA_ACERVO || sha == SHA_OAB }

pub struct Acervo(Mutex<Connection>, bool, OnceLock<Vec<GrupoBusca>>);
/// Banco pequeno que vem no instalador: so o material e as leis.
pub struct Material(Mutex<Connection>);
/// Formato do acervo que este programa le. Arquivo sem a marca e de antes dela, no mesmo formato.
const FORMATO: &str = "1";
pub struct Prova { pub sha: String, pub nome: String, pub config: Config, pub eventos: Vec<(String, String, Value)> }
/// Identificador fixo: a mesma prova tem os mesmos registros em qualquer computador.
pub fn fixo(t: &str) -> String { let h = sha_de(t.as_bytes()); format!("{}-{}-8{}-a{}-{}", &h[..8], &h[8..12], &h[13..16], &h[17..20], &h[20..32]) }
const TEXTO: &str = "SELECT q.id,q.enunciado,a.texto,q.alternativas,q.ce,q.figura,q.comentario IS NOT NULL,m.nome,p.nome,p.banca,p.orgao,p.ano,i.codigo,i.numero,p.uid,q.h FROM questao q LEFT JOIN apoio a ON a.id=q.apoio LEFT JOIN materia m ON m.id=q.materia";

impl Acervo {
    pub fn abrir(arq: &Path) -> Res<Self> {
        let c = Connection::open_with_flags(arq, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(txt)?;
        c.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; PRAGMA mmap_size=1073741824; PRAGMA cache_size=-8000").map_err(txt)?;
        let ruim = || "O acervo de questões está danificado ou não é um acervo. Suas respostas continuam guardadas.".to_string();
        if c.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type IN ('view','trigger'))", [], |r| r.get::<_, bool>(0)).map_err(|_| ruim())? {
            return Err(ruim());
        }
        c.query_row("SELECT count(*) FROM meta WHERE nome='indice'", [], |r| r.get::<_, i64>(0)).ok().filter(|n| *n == 1).ok_or_else(ruim)?;
        // as tabelas e colunas que o programa consulta precisam existir
        for p in ["SELECT uid,config,legado FROM prova", "SELECT gabarito,materia,h FROM questao", "SELECT b FROM imagem", "SELECT questao,ordem,imagem FROM figura", "SELECT rowid FROM busca", &format!("{TEXTO} JOIN item i ON i.questao=q.id JOIN prova p ON p.id=i.prova")] { c.prepare(p).map_err(|_| ruim())?; }
        let f: Option<String> = c.query_row("SELECT valor FROM meta WHERE nome='acervo_formato'", [], |r| r.get(0)).optional().map_err(|_| ruim())?;
        if f.is_some_and(|f| f != FORMATO) { return Err("Este acervo é de um formato que esta versão não conhece. Atualize o aplicativo.".into()); }
        let topico = c.prepare("SELECT q.topico FROM questao q").is_ok();
        Ok(Self(Mutex::new(c), topico, OnceLock::new()))
    }
    /// Le o arquivo inteiro atras de defeito. Demora: so na troca de acervo.
    pub fn inteiro(&self) -> Res<()> {
        let ok: String = self.db().query_row("PRAGMA quick_check(1)", [], |r| r.get(0)).map_err(|_| "O arquivo de questões está danificado.")?;
        if ok == "ok" { Ok(()) } else { Err("O arquivo de questões está danificado.".into()) }
    }
    /// O indice dos filtros precisa ser JSON e bater com o banco. Barato perto de `inteiro`.
    pub fn utilizavel(&self) -> Res<()> {
        let ruim = || "O índice deste arquivo de questões está incompleto ou não bate com as questões.".to_string();
        let v: Value = serde_json::from_slice(&self.indice().map_err(|_| ruim())?).map_err(|_| ruim())?;
        let provas = v["provas"].as_array().ok_or_else(ruim)?.len() as i64;
        if ["p", "n", "m"].iter().all(|c| v.get(c).is_none()) { return Ok(()); }
        let lista = |c: &str| v[c].as_array().ok_or_else(ruim);
        let (p, n, m, questoes) = (lista("p")?, lista("n")?, lista("m")?, self.resumo()?.1);
        if p.len() != n.len() || p.len() != m.len() || p.len() as i64 > questoes || !p.iter().all(|x| x.as_i64().is_some_and(|x| (0..provas).contains(&x))) { return Err(ruim()); }
        Ok(())
    }
    /// Numero crescente de publicacao; arquivo sem ele e de antes: 0.
    pub fn ordem(&self) -> i64 { self.db().query_row("SELECT valor FROM meta WHERE nome='acervo_ordem'", [], |r| r.get::<_, String>(0)).ok().and_then(|v| v.parse().ok()).unwrap_or(0) }
    /// Versao escrita no arquivo e quantas questoes ele tem.
    pub fn resumo(&self) -> Res<(Option<String>, i64)> {
        let db = self.db();
        Ok((db.query_row("SELECT valor FROM meta WHERE nome='acervo_versao'", [], |r| r.get(0)).optional().map_err(txt)?, db.query_row("SELECT count(*) FROM questao", [], |r| r.get(0)).map_err(txt)?))
    }
    fn db(&self) -> MutexGuard<'_, Connection> { self.0.lock().unwrap_or_else(|e| e.into_inner()) }
    /// JSON pronto, uma linha por questao, para os filtros.
    pub fn indice(&self) -> Res<Vec<u8>> { self.db().query_row("SELECT valor FROM meta WHERE nome='indice'", [], |r| r.get::<_, String>(0)).map(String::into_bytes).map_err(txt) }
    pub fn tem(&self, uid: &str) -> bool { self.db().query_row("SELECT 1 FROM prova WHERE uid=?", [uid], |_| Ok(())).optional().is_ok_and(|x| x.is_some()) }
    /// Questao do acervo em cada numero da prova, em ordem.
    pub fn itens(&self, uid: &str) -> Res<Vec<(i64, i64)>> {
        let db = self.db(); let mut q = db.prepare_cached("SELECT i.numero,i.questao FROM item i JOIN prova p ON p.id=i.prova WHERE p.uid=? ORDER BY i.numero").map_err(txt)?;
        let l = q.query_map([uid], |r| Ok((r.get(0)?, r.get(1)?))).map_err(txt)?.collect::<Result<_, _>>().map_err(txt); l
    }
    pub fn item(&self, uid: &str, numero: i64) -> Res<Option<i64>> { self.db().prepare_cached("SELECT i.questao FROM item i JOIN prova p ON p.id=i.prova WHERE p.uid=? AND i.numero=?").map_err(txt)?.query_row((uid, numero), |r| r.get(0)).optional().map_err(txt) }
    pub fn por_h(&self, h: &str) -> Option<i64> { self.db().prepare_cached("SELECT id FROM questao WHERE h=?").ok()?.query_row([h], |r| r.get(0)).ok() }
    /// Faixas de materia na ordem da prova.
    pub fn faixas(&self, uid: &str) -> Res<Vec<Value>> {
        let db = self.db(); let mut q = db.prepare_cached("SELECT i.numero,m.nome FROM item i JOIN prova p ON p.id=i.prova JOIN questao q ON q.id=i.questao LEFT JOIN materia m ON m.id=q.materia WHERE p.uid=? ORDER BY i.numero").map_err(txt)?;
        let l: Vec<(i64, Option<String>)> = q.query_map([uid], |r| Ok((r.get(0)?, r.get(1)?))).map_err(txt)?.collect::<Result<_, _>>().map_err(txt)?; Ok(faixas(l))
    }
    /// O que um caderno desta prova precisa ter gravado. O texto fica so no acervo.
    pub fn prova(&self, uid: &str) -> Res<Prova> {
        let (config, legado): (String, Option<String>) = self.db().query_row("SELECT config,legado FROM prova WHERE uid=?", [uid], |r| Ok((r.get(0)?, r.get(1)?))).optional().map_err(txt)?.ok_or("Esta prova não está no acervo.")?;
        if let Some(l) = legado { let v: Value = serde_json::from_str(&l).map_err(txt)?;
            let eventos = v["eventos"].as_array().into_iter().flatten().map(|e| (e[0].as_str().unwrap_or_default().to_string(), e[1].as_str().unwrap_or_default().to_string(), e[2].clone())).collect();
            return Ok(Prova { sha: v["sha"].as_str().unwrap_or(SHA_OAB).into(), nome: "Questões da OAB".into(), config: serde_json::from_value(v["config"].clone()).map_err(txt)?, eventos }); }
        let itens = self.itens(uid)?; let chave = self.chave(&itens)?;
        Ok(Prova { sha: SHA_ACERVO.into(), nome: "Acervo do aplicativo".into(), config: serde_json::from_str(&config).map_err(txt)?, eventos: vec![(fixo(&format!("{uid} modo")), "modo".into(), json!({ "modo": "aprendizagem", "minutos": null, "vista": false })), (fixo(&format!("{uid} chave")), "chave".into(), chave)] })
    }
    /// Gabarito no formato do caderno: `itens` traz (numero no caderno, questao do acervo).
    pub fn chave(&self, itens: &[(i64, i64)]) -> Res<Value> {
        let db = self.db(); let mut q = db.prepare_cached("SELECT gabarito FROM questao WHERE id=?").map_err(txt)?; let mut l = vec![];
        for (n, k) in itens { let g: String = q.query_row([k], |r| r.get(0)).map_err(txt)?; let nula = g == "X"; l.push(json!({ "questao": n, "gabarito": if nula { Value::Null } else { json!(g) }, "anulada": nula })); }
        Ok(json!({ "itens": l }))
    }
    pub fn so_ce(&self, itens: &[(i64, i64)]) -> Res<(bool, bool)> { // (todas certo/errado, alguma com a letra E ou de certo/errado); a A solta no enunciado e do Enem que a tela conserta (nucleo/enem.ts) e tem cinco
        let db = self.db(); let mut q = db.prepare_cached("SELECT ce,json_array_length(alternativas)=5 OR ce OR gabarito='E' OR json_array_length(alternativas)=0 OR instr(enunciado,char(10)||'A') FROM questao WHERE id=?").map_err(txt)?; let (mut t, mut e) = (true, false);
        for (_, k) in itens { let (c, x): (bool, bool) = q.query_row([k], |r| Ok((r.get(0)?, r.get(1)?))).map_err(txt)?; t &= c; e |= x; } Ok((t, e))
    }
    fn figuras(db: &Connection, k: i64) -> Res<Vec<i64>> { let mut q = db.prepare_cached("SELECT imagem FROM figura WHERE questao=? ORDER BY ordem").map_err(txt)?; let l = q.query_map([k], |r| r.get(0)).map_err(txt)?.collect::<Result<_, _>>().map_err(txt); l }
    fn ler(&self, db: &Connection, fim: &str, p: impl rusqlite::Params) -> Res<Vec<Value>> {
        let coluna = if self.1 { "q.topico" } else { "NULL" };
        let sql = TEXTO.replace("q.h FROM", &format!("q.h,{coluna} FROM"));
        let mut q = db.prepare_cached(&format!("{sql} {fim}")).map_err(txt)?; let mut l = q.query(p).map_err(txt)?; let mut v = vec![];
        while let Some(r) = l.next().map_err(txt)? {
            let k: i64 = r.get(0).map_err(txt)?; let s = |i: usize| r.get::<_, Option<String>>(i).map_err(txt); let alt: Value = serde_json::from_str(&s(3)?.unwrap_or_default()).map_err(txt)?; let fig: i64 = r.get(5).map_err(txt)?;
            v.push(json!({ "k": k, "questao": r.get::<_, i64>(13).map_err(txt)?, "caderno": s(14)?, "enunciado": s(1)?, "apoio": s(2)?, "alternativas": alt, "ce": r.get::<_, bool>(4).map_err(txt)?, "figura": fig > 0, "soImagem": fig == 2, "imagens": if fig > 0 { Self::figuras(db, k)? } else { vec![] },
                "comentada": r.get::<_, bool>(6).map_err(txt)?, "materia": s(7)?, "assunto": s(16)?, "topico": s(16)?, "prova": s(8)?, "banca": s(9)?, "orgao": s(10)?, "ano": r.get::<_, Option<i64>>(11).map_err(txt)?, "codigo": s(12)?, "areas": [], "figuras": [], "h": s(15)? }));
        }
        Ok(v)
    }
    pub fn textos(&self, uid: &str) -> Res<Vec<Value>> { self.ler(&self.db(), "JOIN item i ON i.questao=q.id JOIN prova p ON p.id=i.prova WHERE p.uid=? ORDER BY i.numero", [uid]) }
    /// Texto de questoes soltas, na ordem pedida, cada uma vista pela prova informada.
    pub fn textos_de(&self, itens: &[(String, i64)]) -> Res<Vec<Value>> {
        let db = self.db(); let mut v = vec![];
        for (uid, n) in itens { v.push(self.ler(&db, "JOIN item i ON i.questao=q.id JOIN prova p ON p.id=i.prova WHERE p.uid=?1 AND i.numero=?2", (uid, n))?.pop().unwrap_or(Value::Null)); }
        Ok(v)
    }
    pub fn comentario(&self, k: i64) -> Res<Option<String>> { self.db().query_row("SELECT comentario FROM questao WHERE id=?", [k], |r| r.get(0)).optional().map(Option::flatten).map_err(txt) }
    pub fn imagem(&self, id: i64) -> Res<Vec<u8>> { self.db().query_row("SELECT b FROM imagem WHERE id=?", [id], |r| r.get(0)).map_err(|_| "A figura não está no acervo.".into()) }
    /// Numeros das questoes que tem todas as palavras (inicio de palavra, sem acento). So as que entram na lista.
    /// Questoes da mesma materia com mais palavras raras em comum. A propria questao fica de fora.
    fn parecidas(&self, id: i64) -> Res<Vec<i64>> {
        let db = self.db(); let Ok((m, t)) = db.query_row("SELECT materia,enunciado||' '||alternativas FROM questao WHERE id=?", [id], |r| Ok((r.get::<_, Option<i64>>(0)?, r.get::<_, String>(1)?))) else { return Ok(vec![]) };
        let mut p: Vec<String> = simples(&t).split(|c: char| !c.is_alphabetic()).filter(|x| x.chars().count() > 5).map(String::from).collect(); p.sort_by(|a, b| b.chars().count().cmp(&a.chars().count()).then(a.cmp(b))); p.dedup(); p.truncate(18); if p.is_empty() { return Ok(vec![]); }
        let mut q = db.prepare_cached("SELECT b.rowid FROM busca b JOIN questao q ON q.id=b.rowid WHERE busca MATCH ?1 AND q.id<>?2 AND q.materia IS ?3 ORDER BY bm25(busca) LIMIT 40").map_err(txt)?;
        let l = q.query_map(rusqlite::params![p.iter().map(|x| format!("\"{x}\"")).collect::<Vec<_>>().join(" OR "), id, m], |r| r.get(0)).map_err(txt)?.collect::<Result<_, _>>().map_err(txt); l
    }
    pub(crate) fn conteudo(&self, id: i64) -> Res<Value> {
        let db = self.db();
        let mut stmt = db.prepare_cached("SELECT q.enunciado,q.alternativas,q.gabarito,a.texto,q.ce
            FROM questao q LEFT JOIN apoio a ON a.id=q.apoio WHERE q.id=?").map_err(txt)?;
        let mut conteudo = stmt.query_row([id], |r| Ok(json!([r.get::<_,String>(0)?, r.get::<_,String>(1)?,
            r.get::<_,String>(2)?, r.get::<_,Option<String>>(3)?, r.get::<_,bool>(4)?]))).map_err(txt)?;
        conteudo[1] = serde_json::from_str(conteudo[1].as_str().ok_or("Alternativas inválidas.")?).map_err(txt)?;
        Ok(conteudo)
    }

    pub fn raio_x(&self, banca: Option<&str>, materia: Option<&str>, ano_min: Option<i64>) -> Res<Value> {
        self.raio_x_com(banca, materia, ano_min, None, None, &Default::default())
    }

    pub fn raio_x_com(&self, banca: Option<&str>, materia: Option<&str>, ano_min: Option<i64>,
        colecao: Option<&str>, orgao: Option<&str>, respostas: &std::collections::BTreeMap<i64,String>) -> Res<Value> {
        if !self.1 { return Ok(json!({"total":0,"topicos":[]})); }
        let db = self.db();
        let mut stmt = db.prepare_cached("WITH amostra AS (
            SELECT DISTINCT q.id, nullif(trim(q.topico),'') AS assunto, q.gabarito FROM prova p
            JOIN item i ON i.prova=p.id JOIN questao q ON q.id=i.questao
            LEFT JOIN materia m ON m.id=q.materia
            WHERE q.gabarito<>'X' AND q.id <= coalesce((SELECT json_array_length(valor,'$.p') FROM meta WHERE nome='indice'),9999999)
            AND (?1 IS NULL OR p.banca=?1)
            AND (?2 IS NULL OR m.nome=?2) AND (?3 IS NULL OR p.ano>=?3)
            AND (?4 IS NULL OR p.colecao IN (SELECT j.key FROM meta, json_each(meta.valor,'$.colecoes') j
                WHERE meta.nome='indice' AND j.value=?4))
            AND (?5 IS NULL OR p.orgao=?5)),
            pessoal AS MATERIALIZED (SELECT CAST(key AS INTEGER) AS id, value AS letra FROM json_each(?6))
            SELECT assunto,count(*),count(letra),count(*) FILTER (WHERE letra=gabarito)
            FROM amostra LEFT JOIN pessoal USING(id) GROUP BY assunto ORDER BY count(*) DESC,assunto").map_err(txt)?;
        let linhas = stmt.query_map(rusqlite::params![banca,materia,ano_min,colecao,orgao,json!(respostas).to_string()], |r|
            Ok((r.get::<_,Option<String>>(0)?, r.get::<_,i64>(1)?, r.get::<_,i64>(2)?, r.get::<_,i64>(3)?))).map_err(txt)?
            .collect::<Result<Vec<_>,_>>().map_err(txt)?;
        let total: i64 = linhas.iter().map(|x| x.1).sum();
        let topicos: Vec<_> = linhas.into_iter().map(|(topico,quantidade,respondidas,acertos)|
            json!({"topico":topico,"quantidade":quantidade,"percentual":quantidade as f64 * 100.0 / total as f64,
                "respondidas":respondidas,"acertos":acertos})).collect();
        Ok(json!({"total":total,"topicos":topicos}))
    }

    /// Uma linha FTS por questão. Proximidade textual não equivale a uma remissão jurídica validada.
    pub fn lei_incidencia(&self, sigla: &str, artigos: &[String]) -> Res<std::collections::BTreeMap<String,i64>> {
        let sigla = sigla.trim();
        if sigla.len() > 96 || !sigla.chars().any(char::is_alphanumeric)
            || !sigla.chars().all(|c| c.is_alphanumeric() || " ./_-".contains(c)) || artigos.len() > 4096 {
            return Err("Sigla inválida ou lote muito grande.".into());
        }
        let mut consultas = std::collections::BTreeMap::new();
        for chave in artigos {
            let texto = simples(chave);
            let numero = texto.strip_prefix("art. ").or_else(|| texto.strip_prefix("artigo "))
                .or_else(|| texto.strip_prefix("sumula ")).unwrap_or(&texto).trim_end_matches(['º','°','.']);
            let (base, sufixo) = numero.split_once('-').unwrap_or((numero,""));
            if chave.len() > 40 || base.is_empty() || !base.bytes().all(|c| c.is_ascii_digit() || c == b'.')
                || !base.bytes().any(|c| c.is_ascii_digit()) || !sufixo.bytes().all(|c| c.is_ascii_alphabetic()) {
                return Err("Número de artigo ou súmula inválido.".into());
            }
            let mut termos = Vec::new();
            for tipo in ["art","artigo","sumula","sumula vinculante"] {
                for ordinal in ["","º"] {
                    termos.push(format!(r#"NEAR("{tipo} {base}{ordinal} {sufixo}" "{sigla}", 8)"#));
                }
            }
            consultas.insert(chave, termos.join(" OR "));
        }
        let db = self.db();
        let mut stmt = db.prepare_cached("SELECT j.key, (SELECT count(*) FROM busca WHERE busca MATCH j.value)
            FROM json_each(?1) j").map_err(txt)?;
        let mapa = stmt.query_map([json!(consultas).to_string()], |r| Ok((r.get(0)?, r.get(1)?)))
            .map_err(txt)?.collect::<Result<_,_>>().map_err(txt)?;
        Ok(mapa)
    }

    pub fn ineditas_topico(&self, topico: &str, materia: Option<&str>, excluir: &[i64], limite: i64) -> Res<Vec<i64>> {
        if !self.1 { return Ok(vec![]); }
        let db = self.db();
        let mut stmt = db.prepare_cached("SELECT q.id FROM questao q LEFT JOIN materia m ON m.id=q.materia
            WHERE q.topico=?1 AND (?2 IS NULL OR m.nome=?2) AND q.gabarito<>'X'
            AND q.id <= coalesce((SELECT json_array_length(valor,'$.p') FROM meta WHERE nome='indice'),9999999)
            AND q.id NOT IN (SELECT value FROM json_each(?3)) ORDER BY random() LIMIT ?4").map_err(txt)?;
        let ids = stmt.query_map(rusqlite::params![topico,materia,json!(excluir).to_string(),limite.clamp(1,5)], |r| r.get(0))
            .map_err(txt)?.collect::<Result<_,_>>().map_err(txt)?;
        Ok(ids)
    }

    pub fn filtrar_topico(&self, topico: &str, candidatos: Option<Vec<i64>>) -> Res<Vec<i64>> {
        if !self.1 { return Ok(vec![]); }
        let db = self.db();
        let mut stmt = db.prepare_cached("SELECT id FROM questao WHERE topico=? AND gabarito<>'X'
            AND id <= coalesce((SELECT json_array_length(valor,'$.p') FROM meta WHERE nome='indice'),9999999)").map_err(txt)?;
        let ids = stmt.query_map([topico], |r| r.get(0)).map_err(txt)?
            .collect::<Result<std::collections::BTreeSet<i64>,_>>().map_err(txt)?;
        Ok(match candidatos {
            Some(mut v) => { v.retain(|k| ids.contains(k)); v }
            None => ids.into_iter().collect()
        })
    }

    pub fn procurar(&self, busca: &str) -> Res<Vec<i64>> {
        let s = simples(busca); if let Some(id) = s.strip_prefix("parecidas com a questao ").and_then(|x| x.trim().parse().ok()) { return self.parecidas(id); }
        let Some(fts) = consulta_fts(&s, 60) else { return Ok(vec![]) };
        let db = self.db();
        // O unicode61 descarta + e #. Confirme esses literais apenas nos candidatos.
        let simbolos: Vec<_> = s.split('"').flat_map(str::split_whitespace)
            .filter(|x| x.contains("++") || x.contains('#')).collect();
        let sql = if simbolos.is_empty() {
            "SELECT rowid FROM busca WHERE busca MATCH ? ORDER BY bm25(busca),rowid"
        } else {
            "SELECT b.rowid,q.enunciado,q.alternativas,a.texto FROM busca b
             JOIN questao q ON q.id=b.rowid LEFT JOIN apoio a ON a.id=q.apoio
             WHERE busca MATCH ? ORDER BY bm25(busca),b.rowid"
        };
        let mut q = db.prepare_cached(sql).map_err(txt)?;
        let mut linhas = q.query([fts]).map_err(txt)?;
        let mut ids = Vec::new();
        while let Some(r) = linhas.next().map_err(txt)? {
            if !simbolos.is_empty() {
                let texto = format!("{} {} {}", r.get::<_,String>(1).map_err(txt)?,
                    r.get::<_,String>(2).map_err(txt)?, r.get::<_,Option<String>>(3).map_err(txt)?.unwrap_or_default()).to_lowercase();
                if !simbolos.iter().all(|x| texto.contains(x)) { continue; }
            }
            ids.push(r.get(0).map_err(txt)?);
        }
        let alvo = s.trim_matches('"');
        // A conexão serializa a primeira carga e o acervo é somente leitura.
        if self.2.get().is_none() {
            let _ = self.2.set(rotulos(&db, self.1).map_err(txt)?);
        }
        let mut extras = metadados(&db, alvo, self.2.get().unwrap()).map_err(txt)?;
        extras.sort_unstable();
        let mut vistos: std::collections::HashSet<_> = ids.iter().copied().collect();
        ids.extend(extras.into_iter().filter(|id| vistos.insert(*id)));
        Ok(ids)
    }
    /// Material de estudo pronto em JSON: indice, fichas, leis e guia de redacao. `None` quando nao existe.
    pub fn material(&self, chave: &str) -> Res<Option<String>> { ler_material(&self.db(), chave) }
    /// Artigos das leis que tem todas as palavras, os mais parecidos primeiro.
    pub fn procurar_lei(&self, busca: &str) -> Res<Vec<Value>> { ler_leis(&self.db(), busca) }
}
impl Material {
    /// Sem o arquivo, `None`. Arquivo estragado aparece como falha na leitura.
    pub fn abrir(arq: &Path) -> Option<Self> {
        if !arq.is_file() { return None; }
        Connection::open_with_flags(arq, OpenFlags::SQLITE_OPEN_READ_ONLY).inspect_err(|e| eprintln!("material: {e}")).ok().map(|c| Self(Mutex::new(c)))
    }
    pub fn material(&self, chave: &str) -> Res<Option<String>> { ler_material(&self.0.lock().unwrap_or_else(|e| e.into_inner()), chave) }
    pub fn procurar_lei(&self, busca: &str) -> Res<Vec<Value>> { ler_leis(&self.0.lock().unwrap_or_else(|e| e.into_inner()), busca) }
}
const SEM_MATERIAL: &str = "Não foi possível ler o material de estudo. Atualize ou instale o aplicativo de novo; suas respostas continuam guardadas.";
/// Tabela que nao existe e o mesmo que nao ter o registro; o resto e falha de leitura.
fn sem_tabela(e: &rusqlite::Error) -> bool { e.to_string().contains("no such table") }
fn ler_material(db: &Connection, chave: &str) -> Res<Option<String>> {
    match db.query_row("SELECT valor FROM material WHERE chave=?", [chave], |r| r.get(0)).optional() { Ok(v) => Ok(v), Err(e) if sem_tabela(&e) => Ok(None), Err(_) => Err(SEM_MATERIAL.into()) }
}
/// Aspas delimitam uma frase. Fora delas, preserve linguagens com símbolos.
pub(crate) fn termos(s: &str, max: usize) -> Vec<(&str,bool)> {
    let mut partes = Vec::new();
    for (i, trecho) in s.split('"').enumerate() {
        if i % 2 == 1 {
            if trecho.chars().any(char::is_alphanumeric) { partes.push((trecho.trim(),false)); }
        } else {
            for x in trecho.split(|c: char| !c.is_alphanumeric() && !matches!(c,'+'|'#'|'/')) {
                if !x.chars().any(char::is_alphanumeric) { continue; }
                partes.push((x, x.chars().count() > 1 && x.chars().all(char::is_alphabetic)));
                if partes.len() == max { break; }
            }
        }
        if partes.len() == max { break; }
    }
    partes
}

fn consulta_fts(s: &str, max: usize) -> Option<String> {
    let partes: Vec<_> = termos(s,max).into_iter().map(|(x,prefixo)|
        format!("\"{x}\"{}", if prefixo { "*" } else { "" })).collect();
    (!partes.is_empty()).then(|| partes.join(" "))
}

struct GrupoBusca {
    consulta: &'static str,
    nomes: Vec<(String,Value)>,
}

// Guarde só os rótulos normalizados, sem copiar o texto das questões.
fn rotulos(db: &Connection, topico: bool) -> rusqlite::Result<Vec<GrupoBusca>> {
    let mut grupos = Vec::new();
    for (sql, consulta, por_nome) in [
        ("SELECT id,nome,banca,orgao FROM prova", "SELECT questao FROM item WHERE prova IN (SELECT value FROM json_each(?))",false),
        ("SELECT id,nome FROM materia", "SELECT id FROM questao WHERE materia IN (SELECT value FROM json_each(?))",false),
        ("SELECT DISTINCT topico FROM questao WHERE topico IS NOT NULL", "SELECT id FROM questao WHERE topico IN (SELECT value FROM json_each(?))",true),
    ] {
        if por_nome && !topico { continue; }
        let mut q = db.prepare(sql)?;
        let n = q.column_count();
        let mut linhas = q.query([])?;
        let mut nomes = Vec::new();
        while let Some(r) = linhas.next()? {
            if por_nome {
                let v = r.get::<_,String>(0)?;
                nomes.push((simples(&v),json!(v)));
            } else {
                let id = r.get::<_,i64>(0)?;
                for i in 1..n {
                    if let Some(v) = r.get::<_,Option<String>>(i)? {
                        nomes.push((simples(&v),json!(id)));
                    }
                }
            }
        }
        grupos.push(GrupoBusca { consulta, nomes });
    }
    Ok(grupos)
}

fn metadados(db: &Connection, alvo: &str, grupos: &[GrupoBusca]) -> rusqlite::Result<Vec<i64>> {
    let mut ids = Vec::new();
    let mut coletar = |sql: &str, parametro: &str| -> rusqlite::Result<()> {
        let mut q = db.prepare_cached(sql)?;
        for id in q.query_map([parametro], |r| r.get::<_,i64>(0))? { ids.push(id?); }
        Ok(())
    };
    coletar("SELECT questao FROM item WHERE codigo=? COLLATE NOCASE", alvo)?;
    let parcial = alvo.chars().count() >= 3 && !alvo.ends_with(char::is_numeric);
    for grupo in grupos {
        let chaves: Vec<_> = grupo.nomes.iter()
            .filter(|(nome,_)| nome == alvo || (parcial && nome.contains(alvo)))
            .map(|(_,id)| id).collect();
        if !chaves.is_empty() { coletar(grupo.consulta, &json!(chaves).to_string())?; }
    }
    Ok(ids)
}

fn ler_leis(db: &Connection, busca: &str) -> Res<Vec<Value>> {
    let s = simples(busca);
    let Some(fts) = consulta_fts(&s,20) else { return Ok(vec![]) };
    let alvo = s.trim_matches('"');
    let numero = alvo.strip_prefix("lei ").unwrap_or(alvo).replace('.', "");
    let indice = ler_material(db,"indice")?.and_then(|v| serde_json::from_str::<Value>(&v).ok());
    let sigla = indice.as_ref().and_then(|v| v["leis"].as_array())
        .and_then(|l| l.iter().find(|v| v["nome"].as_str().is_some_and(|n| simples(n)==alvo)))
        .and_then(|v| v["sigla"].as_str()).unwrap_or(alvo);
    let r = (|| -> rusqlite::Result<Vec<Value>> {
        let mut lista = Vec::new();
        let mut vistos = std::collections::HashSet::new();
        for (sql, args) in [
            ("SELECT id,lei,ordem,texto FROM artigo WHERE lei COLLATE NOCASE IN (?1,?2) ORDER BY ordem LIMIT 80",vec![sigla,numero.as_str()]),
            ("SELECT a.id,a.lei,a.ordem,a.texto FROM busca_lei b JOIN artigo a ON a.id=b.rowid WHERE busca_lei MATCH ? ORDER BY bm25(busca_lei),a.id LIMIT 80",vec![fts.as_str()]),
        ] {
            let mut q = db.prepare_cached(sql)?;
            let mut linhas = q.query(rusqlite::params_from_iter(args))?;
            while let Some(r) = linhas.next()? {
                if vistos.insert(r.get::<_,i64>(0)?) {
                    lista.push(json!([r.get::<_,String>(1)?,r.get::<_,i64>(2)?,r.get::<_,String>(3)?]));
                    if lista.len()==80 { return Ok(lista); }
                }
            }
        }
        Ok(lista)
    })();
    match r { Ok(l) => Ok(l), Err(e) if sem_tabela(&e) => Ok(vec![]), Err(_) => Err(SEM_MATERIAL.into()) }
}
/// Junta numeros seguidos da mesma materia.
pub fn faixas(l: Vec<(i64, Option<String>)>) -> Vec<Value> {
    let mut f: Vec<(String, i64, i64)> = vec![];
    for (n, m) in l { let Some(m) = m else { continue }; match f.last_mut() { Some(u) if u.0 == m && u.2 == n - 1 => u.2 = n, _ => f.push((m, n, n)) } }
    f.into_iter().map(|(nome, de, ate)| json!({ "nome": nome, "de": de, "ate": ate })).collect()
}
