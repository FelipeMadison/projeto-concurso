use nucleo::*; use rusqlite::Connection; use serde_json::{json, Value}; use std::{fs, path::{Path, PathBuf}};
const P1: &str = "11111111-1111-8111-a111-111111111111"; const P2: &str = "22222222-2222-8222-a222-222222222222";
fn pasta() -> PathBuf { let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); fs::create_dir_all(&p).unwrap(); p }
fn uid() -> String { uuid::Uuid::new_v4().to_string() }
/// P1: duas de certo ou errado. P2 (se `p2`): uma. `g` e o gabarito da primeira de P1.
fn acervo(arq: &Path, versao: &str, g: &str, p2: bool) -> PathBuf {
    let d = Connection::open(arq).unwrap();
    d.execute_batch(&format!(r#"CREATE TABLE prova(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, banca TEXT, orgao TEXT, ano INTEGER, colecao INTEGER NOT NULL, config TEXT NOT NULL, legado TEXT);
      CREATE TABLE questao(id INTEGER PRIMARY KEY, materia INTEGER, apoio INTEGER, enunciado TEXT NOT NULL, alternativas TEXT NOT NULL, gabarito TEXT NOT NULL, ce INTEGER NOT NULL, figura INTEGER NOT NULL, comentario TEXT, h TEXT);
      CREATE TABLE apoio(id INTEGER PRIMARY KEY, texto TEXT NOT NULL); CREATE TABLE materia(id INTEGER PRIMARY KEY, nome TEXT NOT NULL); CREATE TABLE item(prova INTEGER NOT NULL, numero INTEGER NOT NULL, questao INTEGER NOT NULL, codigo TEXT, PRIMARY KEY(prova,numero)) WITHOUT ROWID;
      CREATE TABLE imagem(id INTEGER PRIMARY KEY, b BLOB NOT NULL); CREATE TABLE figura(questao INTEGER NOT NULL, ordem INTEGER NOT NULL, imagem INTEGER NOT NULL, PRIMARY KEY(questao,ordem)) WITHOUT ROWID; CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL); CREATE VIRTUAL TABLE busca USING fts5(texto, content='');
      INSERT INTO questao VALUES(1,NULL,NULL,'um','[]','{g}',1,0,NULL,NULL),(2,NULL,NULL,'dois','[]','E',1,0,NULL,NULL);
      INSERT INTO prova VALUES(1,'{P1}','Prova Um',NULL,NULL,2024,0,'{{"nome":"Prova Um","primeira":1,"quantidade":2,"alternativas":"CE","descontoErro":1,"anuladaPontua":true}}',NULL);
      INSERT INTO item VALUES(1,1,1,NULL),(1,2,2,NULL); INSERT INTO meta VALUES('indice','{{"provas":[]}}'),('acervo_versao','{versao}'),('acervo_formato','1');"#)).unwrap();
    if p2 { d.execute_batch(&format!(r#"INSERT INTO prova VALUES(2,'{P2}','Prova Dois',NULL,NULL,2024,0,'{{"nome":"Prova Dois","primeira":1,"quantidade":1,"alternativas":"CE","descontoErro":1,"anuladaPontua":true}}',NULL); INSERT INTO item VALUES(2,1,2,NULL);"#)).unwrap(); }
    arq.into()
}
fn material(arq: &Path, lei: &str) -> PathBuf {
    let d = Connection::open(arq).unwrap();
    d.execute_batch(&format!(r#"CREATE TABLE material(chave TEXT PRIMARY KEY, valor TEXT NOT NULL); CREATE TABLE artigo(id INTEGER PRIMARY KEY, lei TEXT NOT NULL, ordem INTEGER NOT NULL, texto TEXT NOT NULL); CREATE VIRTUAL TABLE busca_lei USING fts5(texto, content='');
      INSERT INTO material VALUES('indice','"{lei}"'); INSERT INTO artigo VALUES(1,'{lei}',0,'artigo primeiro'); INSERT INTO busca_lei(rowid,texto) VALUES(1,'artigo primeiro');"#)).unwrap();
    arq.into()
}
fn abrir(p: &Path, recurso: &Path) -> Biblioteca { Biblioteca::abrir_instalado(&p.join("app"), Some(recurso), None, true).unwrap() }
fn versao(b: &Biblioteca) -> String { b.acervo_estado().unwrap().versao.unwrap_or_default() }
fn atual(p: &Path) -> Value { serde_json::from_slice(&fs::read(p.join("app/acervo/atual.json")).unwrap()).unwrap() }
fn na_pasta(p: &Path, fim: &str) -> usize { fs::read_dir(p.join("app/acervo")).map(|l| l.filter(|e| e.as_ref().unwrap().file_name().to_string_lossy().ends_with(fim)).count()).unwrap_or(0) }
fn trocar(b: &Biblioteca, arq: &Path) -> Res<AcervoEstado> { b.trocar_acervo(arq, false, |_, _| {}) }
/// Acervo com `extra` questoes a mais que as duas de sempre, e a ordem de publicacao.
fn maior(arq: PathBuf, extra: usize, ordem: i64) -> PathBuf {
    let d = Connection::open(&arq).unwrap();
    for i in 0..extra { d.execute("INSERT INTO questao VALUES(?,NULL,NULL,'x','[]','C',1,0,NULL,NULL)", [100 + i as i64]).unwrap(); }
    if ordem > 0 { d.execute("INSERT INTO meta VALUES('acervo_ordem',?)", [ordem.to_string()]).unwrap(); }
    arq
}

#[test] fn material_do_instalador_vem_primeiro_e_o_do_acervo_completa() {
    let p = pasta(); let a = acervo(&p.join("a.db"), "1", "C", false);
    { let d = Connection::open(&a).unwrap(); d.execute_batch(r#"CREATE TABLE material(chave TEXT PRIMARY KEY, valor TEXT NOT NULL); INSERT INTO material VALUES('indice','"velho"'),('proposta:1','"banca"')"#).unwrap(); }
    let m = material(&p.join("m.db"), "NOVA");
    let b = Biblioteca::abrir_instalado(&p.join("app"), Some(&a), Some(&m), false).unwrap();
    assert_eq!(b.material("indice").unwrap(), br#""NOVA""#); assert_eq!(b.material("proposta:1").unwrap(), br#""banca""#); assert_eq!(b.material("nada").unwrap(), b"null");
    assert_eq!(b.procurar_lei("artigo").unwrap()[0][0], "NOVA");
}
#[test] fn material_funciona_sem_acervo_e_falha_nao_e_o_mesmo_que_ausencia() {
    let p = pasta(); let m = material(&p.join("m.db"), "CF");
    let b = Biblioteca::abrir_instalado(&p.join("app"), Some(&p.join("nao-ha.db")), Some(&m), true).unwrap();
    assert!(!b.acervo_estado().unwrap().tem); assert_eq!(b.material("indice").unwrap(), br#""CF""#); assert_eq!(b.material("proposta:1").unwrap(), b"null"); assert_eq!(b.procurar_lei("primeiro").unwrap().len(), 1); drop(b);
    fs::write(&m, b"isto nao e um banco de dados, e um arquivo estragado").unwrap();
    let b = Biblioteca::abrir_instalado(&p.join("app"), None, Some(&m), true).unwrap();
    assert!(b.material("indice").unwrap_err().contains("material de estudo")); assert!(b.procurar_lei("primeiro").is_err());
}
#[test] fn acervo_do_instalador_e_movido_para_a_pasta_de_dados() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let bytes = fs::read(&r).unwrap();
    let b = Biblioteca::abrir_instalado(&p.join("app"), Some(&r), None, false).unwrap(); assert_eq!(versao(&b), "1"); assert!(r.exists() && na_pasta(&p, ".db") == 0, "sem mover, fica onde está"); drop(b);
    let b = abrir(&p, &r); let e = b.acervo_estado().unwrap(); assert_eq!((e.tem, e.questoes, e.bytes), (true, 2, bytes.len() as u64)); assert!(!r.exists());
    let arq = p.join("app/acervo").join(atual(&p)["arquivo"].as_str().unwrap()); assert_eq!(fs::read(&arq).unwrap(), bytes); drop(b);
    assert_eq!(versao(&abrir(&p, &r)), "1");
}
#[test] fn sem_poder_mover_usa_onde_esta() {
    use std::os::windows::fs::OpenOptionsExt;
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false);
    let preso = fs::OpenOptions::new().read(true).share_mode(3).open(&r).unwrap(); // sem permitir renomear
    let b = abrir(&p, &r); assert_eq!(versao(&b), "1"); assert!(r.exists() && na_pasta(&p, ".db") == 0); drop((b, preso));
}
#[test] fn atual_json_quebrado_nao_perde_o_acervo() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); drop(abrir(&p, &r));
    for lixo in ["{", r#"{"arquivo":"..\\..\\fora.db","anterior":null}"#, r#"{"arquivo":"sumiu.db","anterior":null}"#] {
        fs::write(p.join("app/acervo/atual.json"), lixo).unwrap(); let b = abrir(&p, &r); assert_eq!(versao(&b), "1", "{lixo}"); assert_eq!(na_pasta(&p, ".db"), 1); assert!(atual(&p)["arquivo"].as_str().unwrap().starts_with("acervo-")); drop(b);
    }
}
#[test] fn copia_interrompida_e_descartada_e_o_anterior_continua() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); drop(abrir(&p, &r));
    let meio = p.join("app/acervo/acervo-abc.db.parcial"); fs::write(&meio, b"metade").unwrap();
    let b = abrir(&p, &r); assert_eq!(versao(&b), "1"); assert!(!meio.exists());
}
#[test] fn arquivo_que_nao_e_acervo_ou_foi_adulterado_e_recusado() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let b = abrir(&p, &r); let antes = atual(&p);
    let lixo = p.join("lixo.db"); fs::write(&lixo, b"%PDF nada disso").unwrap();
    let outro = p.join("outro.db"); Connection::open(&outro).unwrap().execute_batch("CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL); INSERT INTO meta VALUES('indice','{}')").unwrap();
    let futuro = acervo(&p.join("futuro.db"), "9", "C", false); Connection::open(&futuro).unwrap().execute("UPDATE meta SET valor='2' WHERE nome='acervo_formato'", []).unwrap();
    // defeito numa pagina de dados: so a conferencia do arquivo inteiro pega
    let ruim = acervo(&p.join("ruim.db"), "3", "C", false);
    { let d = Connection::open(&ruim).unwrap(); d.execute_batch("CREATE TABLE extra(x TEXT); INSERT INTO extra VALUES('a')").unwrap(); let (pg, raiz): (i64, i64) = (d.query_row("PRAGMA page_size", [], |r| r.get(0)).unwrap(), d.query_row("SELECT rootpage FROM sqlite_master WHERE name='extra'", [], |r| r.get(0)).unwrap()); drop(d); let (pg, raiz) = (pg as usize, raiz as usize); let mut x = fs::read(&ruim).unwrap(); x[(raiz - 1) * pg..raiz * pg].fill(0x5a); fs::write(&ruim, x).unwrap(); }
    for a in [&lixo, &outro, &futuro, &ruim, &p.join("nao-ha.db")] { assert!(trocar(&b, a).is_err(), "{a:?}"); assert_eq!((atual(&p), na_pasta(&p, ".db"), na_pasta(&p, ".parcial")), (antes.clone(), 1, 0), "{a:?}"); }
}
#[test] fn troca_vale_na_proxima_abertura_e_so_entao_o_anterior_sai() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let b = abrir(&p, &r); b.adotar(P1).unwrap(); b.registrar(&uid(), P1, "resposta", &json!({ "questao": 1, "letra": "C", "confianca": null, "pagina": 1 })).unwrap();
    let respostas = serde_json::to_string(&b.eventos(P1).unwrap()).unwrap();
    let meio = acervo(&p.join("meio.db"), "2", "C", false); let novo = acervo(&p.join("novo.db"), "3", "C", true);
    let mut passos = vec![]; assert_eq!(b.trocar_acervo(&meio, false, |f, t| passos.push((f, t))).unwrap().versao.as_deref(), Some("2")); assert_eq!(passos.last().map(|x| x.0), Some(fs::metadata(&meio).unwrap().len()));
    assert_eq!(trocar(&b, &novo).unwrap().questoes, 2); assert_eq!((versao(&b), na_pasta(&p, ".db")), ("1".into(), 2), "a escolha que não foi aberta sai; a em uso fica"); drop(b);
    let b = abrir(&p, &r); assert_eq!((versao(&b), na_pasta(&p, ".db")), ("3".into(), 1)); assert_eq!(atual(&p)["novo"], false); assert_eq!(serde_json::to_string(&b.eventos(P1).unwrap()).unwrap(), respostas); assert!(novo.exists(), "o arquivo escolhido não é tocado");
}
#[test] fn prova_adotada_ausente_ou_com_gabarito_diferente_e_recusada() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", true); let b = abrir(&p, &r); b.adotar(P1).unwrap(); b.adotar(P2).unwrap();
    let e = trocar(&b, &acervo(&p.join("sem.db"), "2", "C", false)).unwrap_err(); assert!(e.contains("Prova Dois"), "{e}");
    let e = trocar(&b, &acervo(&p.join("outro.db"), "2", "E", true)).unwrap_err(); assert!(e.contains("Prova Um"), "{e}");
    assert_eq!((na_pasta(&p, ".db"), na_pasta(&p, ".parcial")), (1, 0));
    assert!(trocar(&b, &acervo(&p.join("igual.db"), "2", "C", true)).is_ok());
}
#[test] fn simulado_montado_tambem_e_conferido() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let b = abrir(&p, &r);
    b.montar(&uid(), "Meu simulado", &[(P1.into(), 1)], &json!({ "modo": "simulado", "minutos": null, "vista": false })).unwrap();
    assert!(trocar(&b, &acervo(&p.join("outro.db"), "2", "E", false)).unwrap_err().contains("Meu simulado"));
    assert!(trocar(&b, &acervo(&p.join("igual.db"), "2", "C", false)).is_ok());
}
#[test] fn se_o_novo_nao_abrir_volta_ao_anterior() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let b = abrir(&p, &r); let antigo = atual(&p)["arquivo"].clone();
    trocar(&b, &acervo(&p.join("novo.db"), "2", "C", false)).unwrap(); let escolhido = atual(&p)["arquivo"].as_str().unwrap().to_string(); drop(b);
    fs::write(p.join("app/acervo").join(&escolhido), b"estragou depois de copiado").unwrap();
    let b = abrir(&p, &r); assert_eq!(versao(&b), "1"); assert_eq!((atual(&p)["arquivo"].clone(), atual(&p)["novo"].clone(), na_pasta(&p, ".db")), (antigo.clone(), json!(false), 1));
    // prova adotada depois da escolha, que o novo nao tem
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", true); let b = abrir(&p, &r); trocar(&b, &acervo(&p.join("sem.db"), "2", "C", false)).unwrap(); b.adotar(P2).unwrap(); drop(b);
    let b = abrir(&p, &r); assert_eq!(versao(&b), "1"); assert_eq!(na_pasta(&p, ".db"), 1);
}
#[test] fn sem_mover_o_novo_que_falha_devolve_o_instalado() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let abre = || Biblioteca::abrir_instalado(&p.join("app"), Some(&r), None, false).unwrap();
    let b = abre(); trocar(&b, &acervo(&p.join("novo.db"), "2", "C", false)).unwrap(); drop(b);
    let b = abre(); assert_eq!(versao(&b), "2"); drop(b);
    let p2 = pasta(); let abre2 = || Biblioteca::abrir_instalado(&p2.join("app"), Some(&r), None, false).unwrap(); let b = abre2(); trocar(&b, &p.join("novo.db")).unwrap(); drop(b);
    let nome = atual(&p2)["arquivo"].as_str().unwrap().to_string(); fs::write(p2.join("app/acervo").join(&nome), b"x").unwrap();
    let b = abre2(); assert_eq!(versao(&b), "1"); assert!(r.exists() && !p2.join("app/acervo/atual.json").exists());
}
#[test] fn arquivo_menor_so_entra_confirmado_e_o_maior_fica_guardado() {
    let p = pasta(); let r = maior(acervo(&p.join("acervo.db"), "cheio", "C", false), 5, 0); let b = abrir(&p, &r);
    let pequeno = acervo(&p.join("pequeno.db"), "pequeno", "C", false);
    let c = b.comparar_acervo(&pequeno).unwrap(); assert_eq!((c.agora, c.arquivo.questoes, c.menor), (7, 2, true)); assert_eq!(na_pasta(&p, ".db"), 1, "comparar não copia");
    assert!(trocar(&b, &pequeno).unwrap_err().contains("menos questões")); assert_eq!(na_pasta(&p, ".db"), 1);
    b.trocar_acervo(&pequeno, true, |_, _| {}).unwrap(); assert_eq!(b.acervo_estado().unwrap().anterior, None, "a troca ainda não valeu"); drop(b);
    for _ in 0..2 { let b = abrir(&p, &r); let e = b.acervo_estado().unwrap(); assert_eq!((e.versao.as_deref(), e.anterior, na_pasta(&p, ".db")), (Some("pequeno"), Some(7), 2)); }
    // outra troca pequena por cima: o anterior passa a ser o pequeno (que sai); o completo fica na pasta, sem virar "anterior"
    let b = abrir(&p, &r); trocar(&b, &acervo(&p.join("outro.db"), "outro", "C", false)).unwrap(); drop(b);
    let b = abrir(&p, &r); assert_eq!((versao(&b), b.acervo_estado().unwrap().anterior, na_pasta(&p, ".db")), ("outro".into(), None, 2));
    assert!(b.voltar_acervo().is_err()); drop(b);
    // voltar do pequeno ao completo
    let p = pasta(); let r = maior(acervo(&p.join("acervo.db"), "cheio", "C", false), 5, 0); let b = abrir(&p, &r);
    b.trocar_acervo(&acervo(&p.join("pequeno.db"), "pequeno", "C", false), true, |_, _| {}).unwrap(); drop(b);
    let b = abrir(&p, &r); b.voltar_acervo().unwrap(); assert_eq!(versao(&b), "pequeno"); drop(b);
    let b = abrir(&p, &r); assert_eq!((versao(&b), b.acervo_estado().unwrap().anterior, na_pasta(&p, ".db")), ("cheio".into(), None, 1));
    assert!(b.voltar_acervo().is_err());
}
#[test] fn arquivo_recusado_na_abertura_gera_aviso_e_nao_e_apagado() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", true); let b = abrir(&p, &r); trocar(&b, &acervo(&p.join("sem.db"), "2", "C", false)).unwrap(); assert_eq!(b.acervo_estado().unwrap().aviso, None); b.adotar(P2).unwrap(); drop(b);
    let b = abrir(&p, &r); let aviso = b.acervo_estado().unwrap().aviso.unwrap(); assert!(aviso.contains("Prova Dois") && aviso.contains(".recusado"), "{aviso}"); assert_eq!((versao(&b), na_pasta(&p, ".recusado")), ("1".into(), 1)); drop(b);
    assert_eq!(abrir(&p, &r).acervo_estado().unwrap().aviso, None, "o aviso é da abertura em que recusou");
}
#[test] fn acervo_mais_novo_do_instalador_completo_e_adotado() {
    let p = pasta(); let r = maior(acervo(&p.join("acervo.db"), "1", "C", false), 0, 1); drop(abrir(&p, &r));
    // mesma ordem ou menor: nao mexe
    for o in [1, 0] { maior(acervo(&r, "outro", "C", false), 3, o); let b = abrir(&p, &r); assert_eq!((versao(&b), r.exists()), ("1".into(), true)); drop(b); fs::remove_file(&r).unwrap(); }
    maior(acervo(&r, "2", "C", false), 3, 2);
    let b = abrir(&p, &r); assert_eq!((versao(&b), b.acervo_estado().unwrap().aviso, r.exists(), na_pasta(&p, ".db")), ("2".into(), None, false, 1)); assert_eq!(atual(&p)["novo"], false);
}
#[test] fn acervo_do_instalador_que_nao_serve_e_recusado_com_aviso() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let b = abrir(&p, &r); b.adotar(P1).unwrap(); drop(b);
    maior(acervo(&r, "2", "E", false), 0, 2);
    let b = abrir(&p, &r); assert_eq!(versao(&b), "1"); assert!(b.acervo_estado().unwrap().aviso.unwrap().contains("Prova Um")); assert!(r.exists() && na_pasta(&p, ".db") == 1); drop(b);
    // menor, porem mais novo: entra, e o maior fica guardado
    let p = pasta(); let r = maior(acervo(&p.join("acervo.db"), "cheio", "C", false), 4, 0); drop(abrir(&p, &r)); maior(acervo(&r, "2", "C", false), 0, 2);
    let b = abrir(&p, &r); assert_eq!((versao(&b), b.acervo_estado().unwrap().anterior, na_pasta(&p, ".db")), ("2".into(), Some(6), 2));
}
/// So a leitura do arquivo do projeto: `cargo test --test pacote -- --ignored`.
#[test] #[ignore] fn acervo_real_passa_na_validacao() {
    let a = Acervo::abrir(Path::new("acervo/acervo.db")).unwrap(); a.inteiro().unwrap(); a.utilizavel().unwrap(); let (v, n) = a.resumo().unwrap(); println!("versão {v:?}, {n} questões");
    let m = Material::abrir(Path::new("acervo/material.db")).unwrap(); assert!(m.material("indice").unwrap().is_some()); assert!(m.material("propostas").unwrap().is_none()); assert!(!m.procurar_lei("administração pública").unwrap().is_empty());
    let p = pasta();
    let biblioteca = Biblioteca::abrir_instalado(&p, Some(Path::new("acervo/acervo.db")), Some(Path::new("acervo/material.db")), false).unwrap();
    let busca = "princípios fundamentais";
    let esperado = m.procurar_lei(busca).unwrap();
    assert!(!esperado.is_empty());
    assert_eq!(biblioteca.procurar_lei(busca).unwrap(), esperado);
    drop(biblioteca);
    fs::remove_dir_all(p).unwrap();
}
fn sql(arq: PathBuf, s: &str) -> PathBuf { Connection::open(&arq).unwrap().execute_batch(s).unwrap(); arq }
/// As duas questoes com o mesmo gabarito; `troca` inverte qual e a 1 e qual e a 2 na prova.
fn gemeas(arq: PathBuf, troca: bool) -> PathBuf { let a = acervo(&arq, "v", "E", false); if troca { sql(a, "UPDATE item SET questao=3-questao") } else { a } }
const CORTADO: &str = r#"UPDATE meta SET valor='{"provas":[' WHERE nome='indice'"#;

#[test] fn questao_trocada_de_lugar_com_o_mesmo_gabarito_e_recusada() {
    let p = pasta(); let r = gemeas(p.join("acervo.db"), false); let b = abrir(&p, &r); b.adotar(P1).unwrap();
    assert!(trocar(&b, &gemeas(p.join("t.db"), true)).unwrap_err().contains("Prova Um"));
    assert!(trocar(&b, &gemeas(p.join("i.db"), false)).is_ok());
    let p = pasta(); let r = gemeas(p.join("acervo.db"), false); let b = abrir(&p, &r);
    b.montar(&uid(), "Meu simulado", &[(P1.into(), 1)], &json!({ "modo": "simulado", "minutos": null, "vista": false })).unwrap();
    assert!(trocar(&b, &gemeas(p.join("t.db"), true)).unwrap_err().contains("Meu simulado"));
}
#[test] fn indice_estragado_nao_entra_por_nenhum_caminho() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); drop(abrir(&p, &r));
    // escolhido
    for ruim in [CORTADO, r#"UPDATE meta SET valor='{"provas":[[]],"p":[0,0,0],"n":[1,2,3],"m":[-1,-1,-1]}' WHERE nome='indice'"#, r#"UPDATE meta SET valor='{"provas":[[]],"p":[0],"n":[],"m":[-1]}' WHERE nome='indice'"#] {
        let b = abrir(&p, &r); assert!(trocar(&b, &sql(maior(acervo(&p.join(format!("{}.db", uid())), "2", "C", false), 0, 0), ruim)).is_err(), "{ruim}"); assert_eq!(na_pasta(&p, ".db"), 1);
    }
    // solto na pasta, mais novo que o de sempre, sem atual.json
    let nome = atual(&p)["arquivo"].as_str().unwrap().to_string(); std::thread::sleep(std::time::Duration::from_millis(20));
    sql(acervo(&p.join("app/acervo/solto.db"), "2", "C", false), CORTADO); fs::remove_file(p.join("app/acervo/atual.json")).unwrap();
    let b = abrir(&p, &r); assert_eq!((versao(&b), atual(&p)["arquivo"].clone(), na_pasta(&p, ".db")), ("1".into(), json!(nome), 2)); drop(b);
    // vindo do instalador, com ordem maior
    sql(maior(acervo(&r, "3", "C", false), 3, 2), CORTADO);
    let b = abrir(&p, &r); assert_eq!(versao(&b), "1"); assert!(b.acervo_estado().unwrap().aviso.is_some() && r.exists()); drop(b);
    // e na primeira instalacao
    let p = pasta(); let r = sql(acervo(&p.join("acervo.db"), "1", "C", false), CORTADO);
    let b = abrir(&p, &r); assert!(!b.acervo_estado().unwrap().tem && r.exists() && na_pasta(&p, ".db") == 0);
}
#[test] fn com_o_indice_do_aberto_estragado_nada_e_apagado() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let b = abrir(&p, &r);
    trocar(&b, &acervo(&p.join("novo.db"), "2", "C", false)).unwrap(); drop(b);
    sql(p.join("app/acervo").join(atual(&p)["arquivo"].as_str().unwrap()), CORTADO);
    let b = abrir(&p, &r); drop(b); assert_eq!(na_pasta(&p, ".db") + na_pasta(&p, ".recusado"), 2);
}
#[test] fn anterior_e_o_que_estava_em_uso_e_nunca_um_terceiro() {
    let p = pasta(); let r = maior(acervo(&p.join("acervo.db"), "medio", "C", false), 3, 0); let b = abrir(&p, &r);
    maior(acervo(&p.join("app/acervo/terceiro.db"), "grande", "C", false), 8, 0);
    b.trocar_acervo(&acervo(&p.join("p.db"), "pequeno", "C", false), true, |_, _| {}).unwrap(); drop(b);
    let b = abrir(&p, &r); assert_eq!((b.acervo_estado().unwrap().anterior, na_pasta(&p, ".db")), (Some(5), 3));
    b.voltar_acervo().unwrap(); drop(b);
    let b = abrir(&p, &r); assert_eq!((versao(&b), b.acervo_estado().unwrap().anterior, na_pasta(&p, ".db")), ("medio".into(), None, 2));
}
#[test] fn o_instalador_nao_desfaz_a_escolha_da_pessoa() {
    let p = pasta(); let r = maior(acervo(&p.join("acervo.db"), "1", "C", false), 0, 1); let b = abrir(&p, &r);
    trocar(&b, &maior(acervo(&p.join("m.db"), "minha", "C", false), 1, 1)).unwrap(); drop(b);
    maior(acervo(&r, "2", "C", false), 0, 2);
    let b = abrir(&p, &r); assert_eq!((versao(&b), r.exists()), ("minha".into(), true), "a escolha pendente vale"); drop(b);
    // voltou do que o instalador trouxe: o mesmo nao volta sozinho; um mais novo entra
    let p = pasta(); let r = maior(acervo(&p.join("acervo.db"), "1", "C", false), 3, 1); drop(abrir(&p, &r));
    maior(acervo(&r, "2", "C", false), 0, 2); let b = abrir(&p, &r); assert_eq!(versao(&b), "2"); b.voltar_acervo().unwrap(); drop(b);
    drop(abrir(&p, &r));
    for _ in 0..2 { maior(acervo(&r, "2", "C", false), 0, 2); let b = abrir(&p, &r); assert_eq!(versao(&b), "1"); drop(b); fs::remove_file(&r).unwrap(); }
    maior(acervo(&r, "3", "C", false), 3, 3); assert_eq!(versao(&abrir(&p, &r)), "3");
}
#[test] fn sem_copia_de_seguranca_a_atualizacao_nao_instala() {
    let p = pasta(); let r = acervo(&p.join("acervo.db"), "1", "C", false); let b = abrir(&p, &r); b.adotar(P1).unwrap();
    fs::write(p.join("app/seguranca"), b"um arquivo onde a pasta deveria estar").unwrap();
    let mut instalou = false; let e = b.antes_de_sair(|| instalou = true); assert!(e.is_err() && !instalou);
    fs::remove_file(p.join("app/seguranca")).unwrap(); b.antes_de_sair(|| instalou = true).unwrap(); assert!(instalou);
}

#[test]
#[ignore = "Baixa 409 MiB do GitHub. Executar explicitamente com --ignored"]
fn download_publico_ativa_acervo_na_reabertura() {
    let p = pasta();
    let dados = p.join("app");
    let b = Biblioteca::abrir_instalado(&dados, None, None, false).unwrap();
    let mut anterior = 0;
    let estado = b.baixar_acervo_aberto(|n, total| {
        assert!(n >= anterior && n <= total);
        anterior = n;
    }).unwrap();
    assert!(estado.tem && estado.questoes > 0);
    assert_eq!(estado.bytes, anterior);
    assert_eq!(na_pasta(&p, ".parcial"), 0);
    assert!(atual(&p)["novo"].as_bool().unwrap());
    drop(b);
    let b = Biblioteca::abrir_instalado(&dados, None, None, false).unwrap();
    assert_eq!(b.acervo_estado().unwrap().questoes, estado.questoes);
    drop(b);
    fs::remove_dir_all(p).unwrap();
}
