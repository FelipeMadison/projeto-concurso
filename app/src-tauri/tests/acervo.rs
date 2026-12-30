use nucleo::*; use rusqlite::Connection; use serde_json::{json, Value}; use std::{fs, path::{Path, PathBuf}};
const SENHA: &str = "uma senha longa aqui"; const P1: &str = "11111111-1111-8111-a111-111111111111"; const P2: &str = "22222222-2222-8222-a222-222222222222";
fn pasta() -> PathBuf { let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); fs::create_dir_all(&p).unwrap(); p }
fn uid() -> String { uuid::Uuid::new_v4().to_string() }
fn modo(m: &str) -> Value { json!({ "modo": m, "minutos": null, "vista": false }) }
fn resp(q: i64, l: &str) -> Value { json!({ "questao": q, "letra": l, "confianca": null, "pagina": 1 }) }
/// Acervo com as mesmas tabelas de ferramentas/acervo.py. P1: certo ou errado, 1 a 3 (a 3 anulada). P2: cinco alternativas; a de numero 2 e a questao 1 de P1.
fn acervo(p: &Path) -> Acervo {
    let a = p.join("acervo.db"); let d = Connection::open(&a).unwrap();
    d.execute_batch(&format!(r#"CREATE TABLE prova(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, banca TEXT, orgao TEXT, ano INTEGER, colecao INTEGER NOT NULL, config TEXT NOT NULL, legado TEXT);
      CREATE TABLE questao(id INTEGER PRIMARY KEY, materia INTEGER, apoio INTEGER, enunciado TEXT NOT NULL, alternativas TEXT NOT NULL, gabarito TEXT NOT NULL, ce INTEGER NOT NULL, figura INTEGER NOT NULL, comentario TEXT, h TEXT);
      CREATE TABLE apoio(id INTEGER PRIMARY KEY, texto TEXT NOT NULL); CREATE TABLE materia(id INTEGER PRIMARY KEY, nome TEXT NOT NULL); CREATE TABLE item(prova INTEGER NOT NULL, numero INTEGER NOT NULL, questao INTEGER NOT NULL, codigo TEXT, PRIMARY KEY(prova,numero)) WITHOUT ROWID;
      CREATE TABLE imagem(id INTEGER PRIMARY KEY, b BLOB NOT NULL); CREATE TABLE figura(questao INTEGER NOT NULL, ordem INTEGER NOT NULL, imagem INTEGER NOT NULL, PRIMARY KEY(questao,ordem)) WITHOUT ROWID; CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL); CREATE VIRTUAL TABLE busca USING fts5(texto, content='', tokenize="unicode61 remove_diacritics 2");
      INSERT INTO materia VALUES(1,'Direito Administrativo'); INSERT INTO apoio VALUES(1,'Texto de apoio.'); INSERT INTO imagem VALUES(1,x'52494646');
      INSERT INTO questao VALUES(1,1,1,'Julgue: a AÇÃO é válida?','[]','C',1,0,'Porque sim.','H_CE'),(2,1,NULL,'O prazo é de dez dias úteis.','[]','E',1,1,NULL,NULL),(3,NULL,NULL,'Assinale a opção correta sobre prazos.','["um","dois","três","quatro"]','D',0,0,NULL,'H_AB'),(4,NULL,NULL,'Item anulado pela banca.','[]','X',1,0,NULL,NULL);
      INSERT INTO figura VALUES(2,0,1); INSERT INTO busca(rowid,texto) VALUES(1,'Julgue a AÇÃO é válida TRF 2024'),(2,'O prazo é de dez dias'),(3,'Assinale a opção correta sobre prazos'),(4,'Item anulado');
      INSERT INTO prova VALUES(1,'{P1}','TRF 2024','Cebraspe','TRF',2024,0,'{{"nome":"TRF 2024","primeira":1,"quantidade":3,"alternativas":"CE","descontoErro":1,"anuladaPontua":true}}',NULL),(2,'{P2}','ENEM 2020','Inep','ENEM',2020,2,'{{"nome":"ENEM 2020","primeira":1,"quantidade":2,"alternativas":"ABCDE","descontoErro":0,"anuladaPontua":true}}',NULL);
      INSERT INTO item VALUES(1,1,1,'TRF 1'),(1,2,2,'TRF 2'),(1,3,4,'TRF 3'),(2,1,3,'ENEM 1'),(2,2,1,'ENEM 2'); INSERT INTO meta VALUES('indice','{{"provas":[]}}');
      CREATE TABLE material(chave TEXT PRIMARY KEY, valor TEXT NOT NULL); CREATE TABLE artigo(id INTEGER PRIMARY KEY, lei TEXT NOT NULL, ordem INTEGER NOT NULL, texto TEXT NOT NULL); CREATE VIRTUAL TABLE busca_lei USING fts5(texto, content='', tokenize="unicode61 remove_diacritics 2");
      INSERT INTO material VALUES('ficha:Física','{{"visao":"Movimento"}}'); INSERT INTO artigo VALUES(1,'CF',0,'Art. 5º Todos são iguais perante a lei.'),(2,'CF',1,'Art. 37. A administração pública obedecerá à legalidade.'); INSERT INTO busca_lei(rowid,texto) SELECT id,texto FROM artigo;"#).replace("H_CE", H_CE).replace("H_AB", H_AB)).unwrap();
    drop(d); Acervo::abrir(&a).unwrap()
}
// calculados por h_de em ferramentas/acervo.py: os dois lados precisam dar o mesmo numero
const H_CE: &str = "24ac15c6c109dbc4"; const H_AB: &str = "d6add62996e00a91";
fn app(p: &Path) -> Biblioteca { let a = p.join("acervo"); fs::create_dir_all(&a).unwrap(); Biblioteca::abrir_com(&p.join("app"), Some(acervo(&a))).unwrap() }

#[test] fn prova_do_acervo_entra_na_primeira_resposta_sem_copiar_o_texto() {
    let p = pasta(); let b = app(&p); assert_eq!(b.listar().unwrap().len(), 0); b.adotar(P1).unwrap(); b.adotar(P1).unwrap(); assert!(b.adotar(&uid()).is_err());
    let l = b.listar().unwrap(); assert_eq!((l.len(), l[0].id.as_str(), l[0].tem_pdf, l[0].config.quantidade), (1, P1, true, 3));
    let e = b.eventos(P1).unwrap(); let tudo = serde_json::to_string(&e).unwrap(); assert!(!tudo.contains("\"gabarito\":\"C\""), "a chave fica escondida"); assert!(tudo.contains("Direito Administrativo"), "a matéria vem do acervo");
    let t = b.textos(P1).unwrap(); assert_eq!((t.len(), t[0]["apoio"].as_str(), t[0]["comentada"].as_bool(), t[1]["imagens"].clone()), (3, Some("Texto de apoio."), Some(true), json!([1]))); assert!(!serde_json::to_string(&t).unwrap().contains("Porque sim"));
    assert_eq!((t[0]["h"].as_str(), t[1]["h"].clone()), (Some(H_CE), Value::Null), "a marca da questão liga a resolução comentada"); assert_eq!(b.textos_de(&[(P2.to_string(), 1)]).unwrap()[0]["h"].as_str(), Some(H_AB));
    assert!(b.comentario(P1, 1).is_err(), "comentário entrega a resposta"); b.registrar(&uid(), P1, "resposta", &resp(1, "E")).unwrap(); assert!(b.comentario(P1, 1).is_err()); b.registrar(&uid(), P1, "conferida", &json!({ "questoes": [1] })).unwrap(); assert_eq!(b.comentario(P1, 1).unwrap().as_deref(), Some("Porque sim."));
    let atual = b.eventos(P1).unwrap().into_iter().rfind(|e| e.tipo == "modo").unwrap().corpo; b.registrar(&uid(), P1, "modo", &atual).unwrap(); assert!(b.registrar(&uid(), P1, "modo", &modo("simulado")).is_err(), "modalidade mudou depois de conferir");
    assert!(b.comentario(P1, 2).is_err()); assert_eq!(b.imagem(1).unwrap(), b"RIFF"); assert!(b.imagem(9).is_err());
}
#[test] fn simulado_montado_esconde_tudo_ate_concluir() {
    let p = pasta(); let b = app(&p); let id = uid(); let itens = [(P1.to_string(), 1), (P2.to_string(), 1)];
    assert!(b.montar(&uid(), "x", &[(P1.into(), 1), (P2.into(), 2)], &modo("simulado")).is_err(), "a mesma questão por duas provas"); assert!(b.montar(&uid(), "x", &[(P1.into(), 9)], &modo("simulado")).is_err()); assert!(b.montar(&uid(), "x", &[], &modo("simulado")).is_err()); assert_eq!(b.listar().unwrap().len(), 0);
    b.montar(&id, "Simulado", &itens, &modo("simulado")).unwrap(); let t = b.textos(&id).unwrap(); assert_eq!(t.iter().map(|x| (x["questao"].as_i64().unwrap(), x["k"].as_i64().unwrap())).collect::<Vec<_>>(), [(1, 1), (2, 3)]);
    b.registrar(&uid(), &id, "resposta", &resp(2, "D")).unwrap(); assert!(b.registrar(&uid(), &id, "conferida", &json!({ "questoes": [2] })).is_err()); assert!(b.comentario(&id, 1).is_err()); assert!(!serde_json::to_string(&b.eventos(&id).unwrap()).unwrap().contains("\"gabarito\":\"D\""));
    b.concluir(&id, &uid(), &Value::Null, &uid()).unwrap(); assert_eq!(b.comentario(&id, 1).unwrap().as_deref(), Some("Porque sim.")); assert!(serde_json::to_string(&b.eventos(&id).unwrap()).unwrap().contains("\"gabarito\":\"D\""));
}
#[test] fn questao_da_pessoa_e_a_do_acervo_sao_reconhecidas_como_iguais() {
    let p = pasta(); let b = app(&p); let a = p.join("p.pdf"); fs::write(&a, b"%PDF-1.4 x").unwrap(); let sha = b.importar(&a).unwrap().sha; let id = uid(); b.criar(&id, &sha, &Config { nome: "minha".into(), primeira: 1, quantidade: 2, alternativas: "ABCDE".into(), desconto_erro: 0.0, anulada_pontua: true }).unwrap();
    let q = |n: i64, apoio: Value, e: &str, alt: Value, ce: bool| json!({ "questao": n, "materia": null, "assunto": null, "codigo": null, "banca": null, "orgao": null, "prova": null, "ano": null, "apoio": apoio, "enunciado": e, "alternativas": alt, "areas": [], "figuras": [], "figura": false, "ce": ce });
    b.registrar(&uid(), &id, "questoes", &json!({ "itens": [q(1, json!("Texto de apoio."), "Julgue: a ação  é VÁLIDA?", json!([]), true), q(2, Value::Null, "Assinale a opção correta sobre prazos.", json!(["um", "dois", "três", "quatro"]), false)] })).unwrap();
    b.adotar(P2).unwrap(); let i = b.indice().unwrap(); let k: Vec<_> = i.iter().filter(|x| x["c"] == json!(id)).map(|x| x["k"].as_i64()).collect(); assert_eq!(k, [Some(1), Some(3)]); assert_eq!(i.iter().find(|x| x["c"] == json!(P2)).unwrap()["ks"], json!([[1, 3], [2, 1]]));
    let (minhas, ids) = b.procurar("ACAO valida").unwrap(); assert_eq!((minhas, ids), (vec![(id.clone(), 1)], vec![1])); assert_eq!(b.procurar("trf").unwrap().1, [1, 2, 4]); assert!(!b.procurar("parecidas com a questão 1").unwrap().1.contains(&1)); assert!(b.procurar("parecidas com a questão 999999").unwrap().1.is_empty());
    let t = b.textos_de(&[(P1.into(), 2), (P1.into(), 77)]).unwrap(); assert_eq!((t[0]["codigo"].as_str(), t[1].is_null()), (Some("TRF 2"), true));
}
#[test] fn copia_leva_respostas_do_acervo_e_abre_sem_ele() {
    let (p, q) = (pasta(), pasta()); let b = app(&p); b.adotar(P1).unwrap(); b.registrar(&uid(), P1, "resposta", &resp(2, "E")).unwrap(); b.registrar(&uid(), P1, "conferida", &json!({ "questoes": [2] })).unwrap(); let m = uid(); b.montar(&m, "Meu", &[(P2.into(), 1)], &modo("simulado")).unwrap();
    b.registrar_geral(&uid(), "favorita", &json!({ "caderno": P1, "questao": 2, "sim": true })).unwrap(); b.registrar_geral(&uid(), "lista", &json!({ "nome": "Prazos", "filtros": "{}", "sim": true })).unwrap(); b.registrar_geral(&uid(), "colecoes", &json!({ "ocultas": ["OAB"] })).unwrap();
    for (t, v) in [("favorita", json!({ "caderno": "x", "questao": 2, "sim": true })), ("lista", json!({ "nome": "", "filtros": "{}", "sim": true })), ("lista", json!({ "nome": "a", "filtros": "x".repeat(8001), "sim": true })), ("colecoes", json!({ "ocultas": [1] }))] { assert!(b.registrar_geral(&uid(), t, &v).is_err(), "{t}"); }
    let arq = p.join("c.concurso"); b.copiar(&arq, SENHA).unwrap(); let n = app(&q); let r = n.restaurar(&arq, SENHA).unwrap(); assert_eq!((r.novas, r.pdfs_faltando), (2, 0)); assert_eq!(n.eventos(P1).unwrap().len(), b.eventos(P1).unwrap().len()); assert_eq!(n.textos(&m).unwrap(), b.textos(&m).unwrap()); assert_eq!(n.gerais().unwrap().len(), 3); assert_eq!(n.restaurar(&arq, SENHA).unwrap().iguais, 2);
    let o = Biblioteca::abrir(&pasta().join("app")).unwrap(); o.restaurar(&arq, SENHA).unwrap(); assert_eq!((o.listar().unwrap().len(), o.eventos(P1).unwrap().iter().filter(|e| e.tipo == "conferida").count()), (2, 1)); assert_eq!(serde_json::to_string(&o.todos_eventos().unwrap()[P1]).unwrap(), serde_json::to_string(&o.eventos(P1).unwrap()).unwrap());
}
/// Ate a 0.7.0 o caderno da OAB guardava os enunciados. Restaurar essa copia por cima da prova ja aberta aqui nao pode perder respostas, e vice-versa.
#[test] fn copia_antiga_com_enunciado_no_caderno_junta_com_a_prova_do_acervo() {
    let (p, q) = (pasta(), pasta()); let novo = app(&p); novo.adotar(P1).unwrap(); let c = novo.listar().unwrap().remove(0);
    let item = json!({ "questao": 1, "materia": null, "assunto": null, "codigo": null, "banca": null, "orgao": null, "prova": null, "ano": null, "apoio": null, "enunciado": "Julgue: a AÇÃO é válida?", "alternativas": [], "areas": [], "figuras": [], "figura": false, "ce": true });
    let mut ev = Acervo::abrir(&p.join("acervo").join("acervo.db")).unwrap().prova(P1).unwrap().eventos; ev.insert(1, (uid(), "questoes".into(), json!({ "itens": [item] })));
    let velho = app(&q); velho.adotar(P2).unwrap(); let sha = c.sha.clone();
    velho.guardar(&[Nova { id: P1.into(), sha, config: c.config.clone(), eventos: ev }]).unwrap();
    velho.registrar(&uid(), P1, "resposta", &resp(1, "C")).unwrap(); velho.registrar(&uid(), P1, "conferida", &json!({ "questoes": [1] })).unwrap();
    let arq = p.join("velha.concurso"); velho.copiar(&arq, SENHA).unwrap(); let r = novo.restaurar(&arq, SENHA).unwrap(); assert!(r.divergentes.is_empty(), "{:?}", r.divergentes); assert_eq!((r.novas, r.atualizadas), (1, 1));
    let n = |b: &Biblioteca, t: &str| b.eventos(P1).unwrap().iter().filter(|e| e.tipo == t).count(); assert_eq!((n(&novo, "resposta"), n(&novo, "conferida"), n(&novo, "chave")), (1, 1, 1)); assert_eq!(novo.restaurar(&arq, SENHA).unwrap().iguais, 2);
    novo.registrar(&uid(), P1, "resposta", &resp(2, "E")).unwrap(); novo.registrar(&uid(), P1, "conferida", &json!({ "questoes": [2] })).unwrap(); let arq = p.join("nova.concurso"); novo.copiar(&arq, SENHA).unwrap();
    let r = velho.restaurar(&arq, SENHA).unwrap(); assert!(r.divergentes.is_empty()); assert_eq!((r.atualizadas, n(&velho, "resposta"), n(&velho, "conferida")), (1, 2, 2)); velho.adotar(P1).unwrap();
}
#[test] fn material_e_leis_saem_do_acervo() {
    let p = pasta(); let b = app(&p);
    assert_eq!(serde_json::from_slice::<Value>(&b.material("ficha:Física").unwrap()).unwrap()["visao"], "Movimento"); assert_eq!(b.material("ficha:Nada").unwrap(), b"null");
    assert_eq!(b.procurar_lei("ADMINISTRACAO publ").unwrap(), vec![json!(["CF", 1, "Art. 37. A administração pública obedecerá à legalidade."])]); assert!(b.procurar_lei("\" * ( -").unwrap().is_empty()); assert!(b.procurar_lei("xyz").unwrap().is_empty());
    let s = pasta(); let c = Biblioteca::abrir(&s.join("app")).unwrap(); assert_eq!(c.material("indice").unwrap(), b"null"); assert!(c.procurar_lei("lei").unwrap().is_empty()); // sem o acervo
}
// a conclusao da copia antiga aponta para o registro do enunciado, que a restauracao descarta
#[test] fn copia_antiga_concluida_restaura_sobre_a_prova_do_acervo() {
    let (p, q) = (pasta(), pasta()); let novo = app(&p); novo.adotar(P1).unwrap(); let c = novo.listar().unwrap().remove(0);
    let item = json!({ "questao": 1, "materia": null, "assunto": null, "codigo": null, "banca": null, "orgao": null, "prova": null, "ano": null, "apoio": null, "enunciado": "Julgue: a AÇÃO é válida?", "alternativas": [], "areas": [], "figuras": [], "figura": false, "ce": true });
    let mut ev = Acervo::abrir(&p.join("acervo").join("acervo.db")).unwrap().prova(P1).unwrap().eventos; ev.push((uid(), "questoes".into(), json!({ "itens": [item] })));
    let velho = app(&q); velho.adotar(P2).unwrap(); velho.guardar(&[Nova { id: P1.into(), sha: c.sha.clone(), config: c.config.clone(), eventos: ev }]).unwrap();
    velho.concluir(P1, &uid(), &Value::Null, &uid()).unwrap();
    let arq = p.join("velha.concurso"); velho.copiar(&arq, SENHA).unwrap(); let r = novo.restaurar(&arq, SENHA).unwrap(); assert_eq!((r.atualizadas, r.divergentes.len()), (1, 0));
    let e = novo.eventos(P1).unwrap(); let fim = e.iter().find(|e| e.tipo == "conclusao").unwrap(); let chave = e.iter().find(|e| e.tipo == "chave").unwrap(); assert_eq!(fim.corpo["limiteSeq"], json!(chave.seq));
    assert_eq!(novo.restaurar(&arq, SENHA).unwrap().iguais, 2);
}

#[test]
fn troca_aceita_anulada_renumerada_mas_nao_mudancas() {
    let p = pasta(); let b = app(&p);
    b.adotar(P1).unwrap();
    b.registrar(&uid(), P1, "resposta", &resp(1, "E")).unwrap();
    let arq = p.join("acervo.db");
    drop(acervo(&p));
    let d = Connection::open(&arq).unwrap();
    d.execute_batch("UPDATE questao SET id=10000000 WHERE id=4; UPDATE item SET questao=10000000 WHERE questao=4").unwrap();
    b.trocar_acervo(&arq, false, |_,_| {}).unwrap();
    assert_eq!(b.listar().unwrap()[0].respondidas, 1);
    for sql in ["UPDATE questao SET enunciado='mudou' WHERE id=10000000", "UPDATE apoio SET texto='novo'", "UPDATE questao SET alternativas='[1]' WHERE id=1", "UPDATE questao SET gabarito='E' WHERE id=1"] {
        d.execute_batch(sql).unwrap();
        assert!(b.trocar_acervo(&arq, false, |_,_| {}).is_err());
        d.execute_batch("UPDATE questao SET enunciado='Item anulado pela banca.' WHERE id=10000000; UPDATE apoio SET texto='Texto de apoio.'; UPDATE questao SET alternativas='[]',gabarito='C' WHERE id=1").unwrap();
    }
}

#[test]
fn topicos_gestao_e_esquema() {
    let p = pasta(); let b = app(&p); b.adotar(P1).unwrap();
    assert!(b.textos(P1).unwrap()[0]["topico"].is_null());
    assert!(b.renomear_caderno(P1, " ").is_err());
    b.renomear_caderno(P1, " Revisão ").unwrap();
    b.arquivar_caderno(P1, true).unwrap();
    let c = b.listar().unwrap().pop().unwrap();
    assert!(c.arquivado); assert_eq!(c.config.nome, "Revisão");
    b.arquivar_caderno(P1, false).unwrap();
    assert!(!b.listar().unwrap()[0].arquivado);
    assert_eq!(b.todos_eventos().unwrap()[P1].iter().filter(|e| e.tipo=="arquivo").count(), 2);
    drop(b);
    let arq = p.join("acervo/acervo.db");
    let d = Connection::open(&arq).unwrap();
    d.execute_batch("ALTER TABLE questao ADD COLUMN topico TEXT; UPDATE questao SET topico='Atos' WHERE id IN(1,2)").unwrap();
    let a = Acervo::abrir(&arq).unwrap();
    assert_eq!(a.textos(P1).unwrap()[0]["topico"], "Atos");
    let x = a.raio_x(Some("Cebraspe"), None, Some(2024)).unwrap();
    assert_eq!(x["total"], 2); assert_eq!(x["topicos"][0]["percentual"], 100.0);
    assert_eq!(a.ineditas_topico("Atos", None, &[1], 5).unwrap(), vec![2]);
    assert_eq!(a.filtrar_topico("Atos", Some(vec![1,3])).unwrap(), vec![1]);
    drop(a);
    d.execute_batch("CREATE VIEW armadilha AS SELECT 1").unwrap();
    assert!(Acervo::abrir(&arq).is_err());
    d.execute_batch("DROP VIEW armadilha; CREATE TRIGGER suspeito AFTER DELETE ON apoio BEGIN SELECT 1; END").unwrap();
    assert!(Acervo::abrir(&arq).is_err());
}

#[test]
fn pacote_verifica_hash_e_preserva_fts() {
    use std::io::Write;
    use sha2::{Digest, Sha256};
    let p = pasta();
    drop(acervo(&p));
    let base = p.join("acervo.db");
    let atual = fs::read(&base).unwrap();
    let nova = p.join("nova.db");
    fs::copy(&base, &nova).unwrap();
    Connection::open(&nova).unwrap().execute("INSERT INTO meta VALUES('acervo_versao','nova')", []).unwrap();
    let alvo = fs::read(nova).unwrap();
    let mut dados = b"PCQ1".to_vec();
    dados.extend(Sha256::digest(&atual));
    dados.extend(Sha256::digest(&alvo));
    dados.extend((alvo.len() as u64).to_le_bytes());
    let mut z = flate2::write::GzEncoder::new(dados, flate2::Compression::default());
    for (i, bloco) in alvo.chunks(8192).enumerate() {
        if atual.get(i*8192..i*8192+bloco.len()) == Some(bloco) { z.write_all(&[0]).unwrap(); }
        else { z.write_all(&[1]).unwrap(); z.write_all(bloco).unwrap(); }
    }
    let pcq = p.join("teste.pcq");
    let mut bytes = z.finish().unwrap();
    let dir = p.join("app");
    let b = Biblioteca::abrir_instalado(&dir, Some(&base), None, false).unwrap();
    for pos in [4,36,bytes.len()-1] {
        bytes[pos] ^= 1; fs::write(&pcq,&bytes).unwrap();
        assert!(b.aplicar_pacote_acervo(&pcq).is_err());
        bytes[pos] ^= 1;
    }
    fs::write(&pcq,bytes).unwrap();
    b.aplicar_pacote_acervo(&pcq).unwrap();
    drop(b);
    let b = Biblioteca::abrir_instalado(&dir, Some(&base), None, false).unwrap();
    assert_eq!(b.acervo_estado().unwrap().versao.as_deref(),Some("nova"));
    assert_eq!(b.procurar("julgue").unwrap().1,vec![1]);
}

#[test]
fn pesquisa_metadados_e_frases() {
    let p = pasta();
    drop(acervo(&p));
    let arq = p.join("acervo.db");
    Connection::open(&arq).unwrap().execute_batch("
        ALTER TABLE questao ADD COLUMN topico TEXT;
        UPDATE questao SET topico='Licitação pública' WHERE id=2;
        UPDATE prova SET orgao='União' WHERE id=1;
        INSERT INTO questao(id,enunciado,alternativas,gabarito,ce,figura) VALUES
          (5,'C++ e TCP/IP','[]','C',1,0),(6,'C# e art. 5º da Lei 14.133','[]','C',1,0);
        INSERT INTO busca(rowid,texto) SELECT id,enunciado FROM questao WHERE id>4;
        INSERT INTO busca(rowid,texto) VALUES(7,'edital com muitas palavras de exemplo'),(8,'edital edital');
    ").unwrap();
    let a = Acervo::abrir(&arq).unwrap();
    assert_eq!(a.procurar("edital").unwrap(), [8,7]);
    for (s, ids) in [
        ("licitaCAO", vec![2]), ("Direito Administrativo", vec![1,2]),
        ("Cebraspe", vec![1,2,4]), ("uniao", vec![1,2,4]), ("ENEM 2020", vec![1,3]),
        ("TRF 2", vec![2]), ("\"acao e valida\"", vec![1]), ("\"acao valida\"", vec![]),
        ("C++", vec![5]), ("C#", vec![6]), ("TCP/IP", vec![5]), ("art. 5º", vec![6]),
        ("Lei 14.133", vec![6]),
    ] {
        let mut encontrados = a.procurar(s).unwrap();
        encontrados.sort_unstable();
        assert_eq!(encontrados, ids, "{s}");
    }
}

#[test]
fn pesquisa_lei_por_sigla_numero_e_nome() {
    let p = pasta();
    let a = acervo(&p);
    Connection::open(p.join("acervo.db")).unwrap().execute_batch(r#"
        INSERT INTO artigo VALUES(3,'14133',0,'Licitações'),(4,'SUM-TCU',0,'Súmula'),(5,'CTN',0,'Tributo');
        INSERT INTO material VALUES('indice','{"leis":[{"sigla":"CF","nome":"Constituição Federal"}]}');
        INSERT INTO busca_lei(rowid,texto) VALUES(5,'CF');
    "#).unwrap();
    for (s, sigla) in [("cf","CF"), ("constituicao federal","CF"), ("Lei 14.133","14133"), ("sum-tcu","SUM-TCU"), ("CTN","CTN")] {
        let l = a.procurar_lei(s).unwrap();
        assert_eq!(l[0][0], sigla);
        assert_eq!(l.iter().filter(|v| v[0]==sigla).count(), if sigla=="CF" {2} else {1});
    }
}

#[test]
fn raio_x_filtra_e_usa_ultima_resposta_conferida() {
    let p = pasta();
    let b = app(&p);
    b.adotar(P1).unwrap();
    b.registrar(&uid(), P1, "resposta", &resp(1, "E")).unwrap();
    b.registrar(&uid(), P1, "conferida", &json!({"questoes":[1]})).unwrap();
    let id = uid();
    b.montar(&id, "Treino", &[(P2.into(),2),(P1.into(),2)], &modo("aprendizagem")).unwrap();
    b.registrar(&uid(), &id, "resposta", &resp(1,"C")).unwrap();
    b.registrar(&uid(), &id, "resposta", &resp(2,"E")).unwrap();
    b.registrar(&uid(), &id, "conferida", &json!({"questoes":[1]})).unwrap();
    drop(b);
    let arq = p.join("acervo/acervo.db");
    Connection::open(&arq).unwrap().execute_batch(r#"ALTER TABLE questao ADD COLUMN topico TEXT;
        UPDATE questao SET topico='Atos' WHERE id IN (1,2);
        UPDATE meta SET valor='{"colecoes":["Concursos","OAB","ENEM"],"p":[0,0,1],"provas":[]}' WHERE nome='indice';"#).unwrap();
    let b = Biblioteca::abrir_com(&p.join("app"), Some(Acervo::abrir(&arq).unwrap())).unwrap();
    let x = b.acervo_raio_x(None,None,None,Some("Concursos"),Some("TRF")).unwrap();
    assert_eq!(x["total"],2);
    assert_eq!(x["topicos"][0]["respondidas"],1);
    assert_eq!(x["topicos"][0]["acertos"],1);
    assert_eq!(b.acervo_raio_x(None,None,None,Some("ENEM"),Some("TRF")).unwrap()["total"],0);
    assert_eq!(b.acervo_raio_x(None,None,None,None,None).unwrap()["total"],3);
}

#[test]
fn incidencia_conta_questoes_distintas_por_dispositivo() {
    let p = pasta();
    drop(app(&p));
    let arq = p.join("acervo/acervo.db");
    Connection::open(&arq).unwrap().execute_batch("INSERT INTO busca(busca) VALUES('delete-all');
        INSERT INTO busca(rowid,texto) VALUES(1,'Art. 5º da CF e art. 5 da CF'),(2,'Artigo 50 da CF'),(3,'Art. 5 do CP'),(4,'Súmula 10 do STF')").unwrap();
    let b = Biblioteca::abrir_com(&p.join("app"), Some(Acervo::abrir(&arq).unwrap())).unwrap();
    let mapa = b.lei_incidencia("CF", &["5".into(),"50".into(),"1".into()]).unwrap();
    assert_eq!(json!(mapa),json!({"5":1,"50":1,"1":0}));
    assert_eq!(b.lei_incidencia("STF",&["10".into()]).unwrap()["10"],1);
    assert!(b.lei_incidencia("CF",&["5 OR 50".into()]).is_err());
}
