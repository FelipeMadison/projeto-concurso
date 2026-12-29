use nucleo::*; use serde_json::{json, Value}; use std::{fs, path::{Path, PathBuf}};
const SENHA: &str = "uma senha' longa ção";
fn pasta() -> PathBuf { let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); fs::create_dir_all(&p).unwrap(); p }
fn uid() -> String { uuid::Uuid::new_v4().to_string() }
fn cfg(n: &str) -> Config { Config { nome: n.into(), primeira: 41, quantidade: 2, alternativas: "ABCDE".into(), desconto_erro: 0.0, anulada_pontua: true } }
fn resp(q: i64, l: &str) -> Value { json!({ "questao": q, "letra": l, "confianca": null, "pagina": 2 }) }
fn gab(a: &str) -> Value { json!({ "itens": [{"questao": 41, "gabarito": a, "anulada": false}, {"questao": 42, "gabarito": null, "anulada": true}] }) }
fn prova(b: &Biblioteca, p: &Path, n: &str) -> (String, String) { let a = p.join(format!("{n}.pdf")); let mut d = b"%PDF-1.4 segredo-do-pdf ".to_vec(); d.extend(n.bytes()); d.resize(300_000, 7); fs::write(&a, d).unwrap(); let s = b.importar(&a).unwrap().sha; let id = uid(); b.criar(&id, &s, &cfg(n)).unwrap(); (id, s) }
fn marca(b: &Biblioteca, c: &str, q: i64, l: &str) -> Evento { b.registrar(&uid(), c, "resposta", &resp(q, l)).unwrap() }
fn sem_seq(b: &Biblioteca, c: &str) -> Vec<(String, String, String)> { b.eventos(c).unwrap().into_iter().map(|e| (e.id, e.tipo, e.criado_em)).collect() }

#[test] fn restaura_em_outro_computador_com_tudo_igual() {
    let (p, q) = (pasta(), pasta()); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (x, _) = prova(&b, &p, "outra"); marca(&b, &x, 41, "E"); let (c, sha) = prova(&b, &p, "principal"); marca(&b, &c, 41, "A"); marca(&b, &x, 42, "D"); let u = marca(&b, &c, 41, "B");
    b.concluir(&c, &uid(), &gab("B"), &uid()).unwrap(); b.registrar(&uid(), &c, "gabarito", &gab("C")).unwrap(); b.posicao(&c, 7, 42).unwrap(); assert_eq!(b.ultima_copia().unwrap(), None);
    let arq = p.join("copia.concurso"); assert_eq!(b.copiar(&arq, SENHA).unwrap(), Copia { provas: 2, respostas: 4, pdfs_faltando: 0 }); assert!(b.ultima_copia().unwrap().is_some());
    let cru = fs::read(&arq).unwrap(); for t in [&b"segredo-do-pdf"[..], b"principal", b"SQLite format", b"resposta"] { assert!(!cru.windows(t.len()).any(|w| w == t), "legivel"); }
    let n = Biblioteca::abrir(&q.join("app")).unwrap(); let (l, _) = prova(&n, &q, "local"); marca(&n, &l, 41, "A"); // numeracao de eventos diferente no destino
    let r = n.restaurar(&arq, SENHA).unwrap(); assert_eq!((r.novas, r.atualizadas, r.iguais, r.divergentes.len(), r.pdfs_faltando), (2, 0, 0, 0, 0));
    assert_eq!(n.listar().unwrap().len(), 3); for i in [&c, &x] { assert_eq!(sem_seq(&n, i), sem_seq(&b, i)); } assert_eq!(n.ler(&sha).unwrap(), b.ler(&sha).unwrap());
    let e = n.eventos(&c).unwrap(); let fim = e.iter().find(|e| e.tipo == "conclusao").unwrap(); let ult = e.iter().find(|e| e.id == u.id).unwrap(); assert_ne!(ult.seq, u.seq); assert_eq!(fim.corpo["limiteSeq"], ult.seq);
    let k = n.listar().unwrap().into_iter().find(|k| k.id == c).unwrap(); assert_eq!((k.pagina, k.questao, k.concluido, k.config), (7, 42, true, cfg("principal")));
    let r = n.restaurar(&arq, SENHA).unwrap(); assert_eq!((r.novas, r.iguais), (0, 2)); assert_eq!(n.eventos(&c).unwrap(), e);
}
#[test] fn copia_antiga_nao_desfaz_nada_e_copia_nova_completa() {
    let (p, q) = (pasta(), pasta()); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); let velha = p.join("1.concurso"); b.copiar(&velha, SENHA).unwrap();
    marca(&b, &c, 42, "B"); b.concluir(&c, &uid(), &gab("A"), &uid()).unwrap(); let antes = b.eventos(&c).unwrap(); let nova = p.join("2.concurso"); b.copiar(&nova, SENHA).unwrap(); assert_eq!(b.restaurar(&velha, SENHA).unwrap().iguais, 1); assert_eq!(b.eventos(&c).unwrap(), antes);
    let n = Biblioteca::abrir(&q.join("app")).unwrap(); n.restaurar(&velha, SENHA).unwrap(); assert_eq!(n.restaurar(&nova, SENHA).unwrap().atualizadas, 1); assert_eq!(sem_seq(&n, &c), sem_seq(&b, &c)); assert!(n.listar().unwrap()[0].concluido);
}
#[test] fn mudou_dos_dois_lados_mantem_a_daqui_e_avisa() {
    let (p, q) = (pasta(), pasta()); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); let a = p.join("1.concurso"); b.copiar(&a, SENHA).unwrap(); let n = Biblioteca::abrir(&q.join("app")).unwrap(); n.restaurar(&a, SENHA).unwrap();
    marca(&n, &c, 41, "C"); marca(&b, &c, 41, "D"); marca(&b, &c, 42, "D"); let a2 = p.join("2.concurso"); b.copiar(&a2, SENHA).unwrap(); let antes = n.eventos(&c).unwrap(); let r = n.restaurar(&a2, SENHA).unwrap(); assert_eq!(r.divergentes, ["p"]); assert_eq!(n.eventos(&c).unwrap(), antes);
}
#[test] fn senha_errada_arquivo_estranho_e_dano_nao_mudam_nada() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); let a = p.join("1.concurso"); b.copiar(&a, SENHA).unwrap(); let n = Biblioteca::abrir(&p.join("novo")).unwrap();
    assert!(n.restaurar(&a, "outra senha longa").unwrap_err().contains("Senha errada")); assert!(b.copiar(&p.join("x.concurso"), "curta").is_err()); assert!(!p.join("x.concurso").exists()); sem_resto(&p);
    assert!(n.restaurar(&p.join("p.pdf"), SENHA).is_err()); assert!(n.restaurar(&p.join("nao-existe"), SENHA).is_err()); assert!(!p.join("nao-existe").exists());
    let bom = fs::read(&a).unwrap(); for k in [100, bom.len() / 4, bom.len() / 2, bom.len() - 50] { let mut d = bom.clone(); d[k] ^= 1; let r = p.join("ruim.concurso"); fs::write(&r, d).unwrap(); assert!(n.restaurar(&r, SENHA).is_err(), "byte {k}"); }
    fs::write(p.join("ruim.concurso"), &bom[..bom.len() * 2 / 3]).unwrap(); assert!(n.restaurar(&p.join("ruim.concurso"), SENHA).is_err()); assert_eq!(n.listar().unwrap().len(), 0);
}
#[test] fn falha_ao_salvar_preserva_a_copia_anterior() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); prova(&b, &p, "p"); let a = p.join("1.concurso"); b.copiar(&a, SENHA).unwrap(); let bom = fs::read(&a).unwrap();
    let preso = { use std::os::windows::fs::OpenOptionsExt; fs::File::options().read(true).share_mode(1).open(&a).unwrap() }; assert!(b.copiar(&a, SENHA).is_err()); drop(preso); assert_eq!(fs::read(&a).unwrap(), bom); sem_resto(&p); b.copiar(&a, SENHA).unwrap(); assert!(b.copiar(&p.join("app").join("x.concurso"), SENHA).is_err());
}
#[test] fn pdf_sumido_e_informado_e_a_senha_raw_nao_vira_chave() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, sha) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); fs::remove_file(p.join("app/documentos").join(format!("{sha}.pdf"))).unwrap(); let a = p.join("1.concurso"); let raw = format!("raw:{}", "ab".repeat(32));
    assert_eq!(b.copiar(&a, &raw).unwrap().pdfs_faltando, 1); let n = Biblioteca::abrir(&p.join("novo")).unwrap(); let r = n.restaurar(&a, &raw).unwrap(); assert_eq!((r.novas, r.pdfs_faltando), (1, 1)); assert_eq!(n.eventos(&c).unwrap().len(), 1);
}
fn sem_resto(p: &Path) { assert!(!fs::read_dir(p).unwrap().any(|f| f.unwrap().file_name().to_string_lossy().ends_with(".parcial")), "sobrou temporario"); }
/// Abre a copia como o aplicativo abre e altera o conteudo, para simular um arquivo malfeito mas com a senha certa.
fn adulterar(de: &Path, sql: &str) -> PathBuf { let a = de.with_file_name(format!("{}.concurso", uid())); fs::copy(de, &a).unwrap(); let c = rusqlite::Connection::open(&a).unwrap(); let _ = c.query_row("PRAGMA kdf_iter=600000", [], |_| Ok(())); c.pragma_update(None, "key", format!("senha:{SENHA}")).unwrap(); assert!(c.execute(sql, []).unwrap() > 0 || sql.starts_with("PRAGMA"), "{sql}"); a }
#[test] fn copia_malfeita_e_recusada_sem_deixar_rastro() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); marca(&b, &c, 42, "B"); b.concluir(&c, &uid(), &gab("A"), &uid()).unwrap(); let a = p.join("1.concurso"); b.copiar(&a, SENHA).unwrap(); let n = Biblioteca::abrir(&p.join("novo")).unwrap();
    for sql in ["UPDATE evento SET corpo=json_set(corpo,'$.limiteSeq',0) WHERE tipo='conclusao'", "UPDATE evento SET corpo=json_set(corpo,'$.regra',2) WHERE tipo='conclusao'", "UPDATE evento SET corpo=json_set(corpo,'$.letra','Z') WHERE seq=1", "UPDATE evento SET caderno='orfao' WHERE seq=1", "DELETE FROM evento WHERE tipo='conclusao'", "UPDATE documento SET dados=x'255044462d'", "UPDATE caderno SET config='{}'", "DELETE FROM documento"] {
        assert!(n.restaurar(&adulterar(&a, sql), SENHA).is_err(), "{sql}"); assert_eq!(n.listar().unwrap().len(), 0, "{sql}"); assert_eq!(fs::read_dir(p.join("novo/documentos")).unwrap().count(), 0, "PDF deixado: {sql}"); }
    assert_eq!(n.restaurar(&a, SENHA).unwrap().novas, 1);
}
#[test] fn mesma_identidade_com_outra_resposta_e_divergencia() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); marca(&b, &c, 42, "B"); let a = p.join("1.concurso"); b.copiar(&a, SENHA).unwrap(); let antes = b.eventos(&c).unwrap();
    let r = b.restaurar(&adulterar(&a, "UPDATE evento SET corpo=json_set(corpo,'$.letra','C') WHERE seq=1"), SENHA).unwrap(); assert_eq!((r.iguais, r.divergentes.len()), (0, 1)); assert_eq!(b.eventos(&c).unwrap(), antes);
}
#[test] fn copia_incompleta_nao_substitui_outra_e_pdf_danificado_e_reposto() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (_, sha) = prova(&b, &p, "p"); let a = p.join("1.concurso"); b.copiar(&a, SENHA).unwrap(); let bom = fs::read(&a).unwrap(); let pdf = p.join("app/documentos").join(format!("{sha}.pdf")); fs::write(&pdf, b"%PDF-estragado").unwrap();
    assert!(b.copiar(&a, SENHA).unwrap_err().contains("outro nome")); assert_eq!(fs::read(&a).unwrap(), bom); sem_resto(&p); let a2 = p.join("2.concurso"); assert_eq!(b.copiar(&a2, SENHA).unwrap().pdfs_faltando, 1); assert_eq!(b.restaurar(&a2, SENHA).unwrap().pdfs_faltando, 1); assert_eq!(b.restaurar(&a, SENHA).unwrap().pdfs_faltando, 0); assert_eq!(b.ler(&sha).unwrap().len(), 300_000);
    let preso = { use std::os::windows::fs::OpenOptionsExt; fs::File::options().read(true).share_mode(0).open(&pdf).unwrap() }; assert!(b.copiar(&p.join("3.concurso"), SENHA).is_err()); drop(preso); assert!(!p.join("3.concurso").exists()); sem_resto(&p);
}
#[test] fn copias_ao_mesmo_tempo_nao_se_misturam() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); let a = p.join("1.concurso"); let senhas = [SENHA, "segunda senha longa"];
    let ok = std::thread::scope(|s| { let h: Vec<_> = senhas.iter().map(|x| s.spawn(|| b.copiar(&a, x).is_ok())).collect(); h.into_iter().map(|h| h.join().unwrap()).filter(|x| *x).count() }); assert!(ok >= 1); sem_resto(&p);
    let n = Biblioteca::abrir(&p.join("novo")).unwrap(); assert_eq!(senhas.iter().filter(|x| n.restaurar(&a, x).is_ok()).count(), 1);
}
#[test] fn copia_ruim_e_recusada_mesmo_com_a_prova_ja_aqui_e_reimportar_conserta_o_pdf() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, sha) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); b.concluir(&c, &uid(), &gab("A"), &uid()).unwrap(); let a = p.join("1.concurso"); b.copiar(&a, SENHA).unwrap(); let antes = b.eventos(&c).unwrap();
    for sql in ["UPDATE documento SET dados=x'255044462d'", "UPDATE evento SET corpo=json_set(corpo,'$.limiteSeq',0) WHERE tipo='conclusao'"] { assert!(b.restaurar(&adulterar(&a, sql), SENHA).is_err(), "{sql}"); } assert_eq!(b.eventos(&c).unwrap(), antes);
    let pdf = p.join("app/documentos").join(format!("{sha}.pdf")); let bom = fs::read(&pdf).unwrap(); let mut d = bom.clone(); d[9000] ^= 1; fs::write(&pdf, d).unwrap(); b.importar(&p.join("p.pdf")).unwrap(); assert_eq!(fs::read(&pdf).unwrap(), bom);
}
fn rev(q: i64, l: Value) -> Value { json!({ "questao": q, "letra": l, "pagina": 2 }) }
#[test] fn revisao_so_depois_de_concluir_e_vai_na_copia() {
    let (p, q) = (pasta(), pasta()); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, sha) = prova(&b, &p, "p"); marca(&b, &c, 41, "A");
    assert!(b.registrar(&uid(), &c, "revisao", &rev(41, json!("B"))).is_err()); b.concluir(&c, &uid(), &gab("B"), &uid()).unwrap();
    for ruim in [rev(43, json!("B")), rev(41, json!("Z")), json!({"questao": 41, "letra": "B", "pagina": 0}), json!({"questao": 41, "pagina": 1}), json!({"questao": 41, "letra": "B", "pagina": 1, "nota": 1})] { assert!(b.registrar(&uid(), &c, "revisao", &ruim).is_err(), "{ruim}"); }
    let i = uid(); let e = b.registrar(&i, &c, "revisao", &rev(41, Value::Null)).unwrap(); assert_eq!(b.registrar(&i, &c, "revisao", &rev(41, Value::Null)).unwrap(), e); assert!(b.registrar(&i, &c, "revisao", &rev(41, json!("B"))).is_err());
    b.registrar(&uid(), &c, "gabarito", &gab("C")).unwrap(); b.registrar(&uid(), &c, "revisao", &rev(41, json!("C"))).unwrap();
    let arq = p.join("c.concurso"); b.copiar(&arq, SENHA).unwrap(); let n = Biblioteca::abrir(&q.join("app")).unwrap(); assert_eq!(n.restaurar(&arq, SENHA).unwrap().novas, 1); assert_eq!(sem_seq(&n, &c), sem_seq(&b, &c));
    b.registrar(&uid(), &c, "revisao", &rev(41, json!("C"))).unwrap(); assert_eq!(b.restaurar(&arq, SENHA).unwrap().iguais, 1); let nova = p.join("d.concurso"); b.copiar(&nova, SENHA).unwrap(); assert_eq!(n.restaurar(&nova, SENHA).unwrap().atualizadas, 1); assert_eq!(sem_seq(&n, &c), sem_seq(&b, &c));
    assert!(n.listar().unwrap()[0].tem_pdf); fs::remove_file(q.join("app").join("documentos").join(format!("{sha}.pdf"))).unwrap(); assert!(!n.listar().unwrap()[0].tem_pdf);
}
#[test] fn copia_da_versao_anterior_abre_mas_nao_pode_ter_revisao() {
    let (p, q) = (pasta(), pasta()); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); marca(&b, &c, 41, "A"); b.concluir(&c, &uid(), &gab("B"), &uid()).unwrap();
    let sem = p.join("sem.concurso"); b.copiar(&sem, SENHA).unwrap(); b.registrar(&uid(), &c, "revisao", &rev(41, json!("B"))).unwrap(); let com = p.join("com.concurso"); b.copiar(&com, SENHA).unwrap(); let n = Biblioteca::abrir(&q.join("app")).unwrap();
    for (de, v, msg) in [(&com, 1, "dados inválidos"), (&sem, 10, "mais nova"), (&sem, 0, "não é uma cópia")] { let e = n.restaurar(&adulterar(de, &format!("PRAGMA user_version={v}")), SENHA).unwrap_err(); assert!(e.contains(msg), "{v}: {e}"); }
    for d in ["ontem", "2026-13-40T00:00:00.000Z", "2026-02-01T24:01:00.000Z", "2026-01-01"] { for t in ["evento", "caderno"] { assert!(n.restaurar(&adulterar(&com, &format!("UPDATE {t} SET criado_em='{d}'")), SENHA).unwrap_err().contains("dados inválidos"), "{t} {d}"); } }
    assert_eq!(n.listar().unwrap().len(), 0); assert_eq!(n.restaurar(&adulterar(&sem, "PRAGMA user_version=1"), SENHA).unwrap().novas, 1); assert_eq!(n.restaurar(&com, SENHA).unwrap().atualizadas, 1);
}
#[test] fn materias_valem_antes_e_depois_e_vao_na_copia() {
    let (p, q) = (pasta(), pasta()); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let (c, _) = prova(&b, &p, "p"); let f = |v: Value| json!({ "faixas": v });
    marca(&b, &c, 41, "A"); b.registrar(&uid(), &c, "materias", &f(json!([{"nome": "Português", "de": 41, "ate": 41}]))).unwrap(); b.concluir(&c, &uid(), &gab("B"), &uid()).unwrap(); b.registrar(&uid(), &c, "materias", &f(json!([{"nome": "A", "de": 41, "ate": 41}, {"nome": "B", "de": 42, "ate": 42}]))).unwrap(); b.registrar(&uid(), &c, "materias", &f(json!([]))).unwrap();
    for ruim in [json!([{"nome": "A", "de": 40, "ate": 41}]), json!([{"nome": "A", "de": 42, "ate": 43}]), json!([{"nome": "A", "de": 42, "ate": 41}]), json!([{"nome": "A", "de": 41, "ate": 42}, {"nome": "B", "de": 42, "ate": 42}]), json!([{"nome": " A", "de": 41, "ate": 41}]), json!([{"nome": "", "de": 41, "ate": 41}]), json!([{"nome": "é".repeat(61), "de": 41, "ate": 41}]), json!([{"nome": "A", "de": 41, "ate": 41, "x": 1}]), json!([{"nome": "A", "de": 41}]), json!("A")] { assert!(b.registrar(&uid(), &c, "materias", &f(ruim.clone())).is_err(), "{ruim}"); }
    let arq = p.join("c.concurso"); b.copiar(&arq, SENHA).unwrap(); let n = Biblioteca::abrir(&q.join("app")).unwrap(); assert!(n.restaurar(&adulterar(&arq, "PRAGMA user_version=2"), SENHA).unwrap_err().contains("dados inválidos")); assert_eq!(n.restaurar(&arq, SENHA).unwrap().novas, 1); assert_eq!(sem_seq(&n, &c), sem_seq(&b, &c));
}

#[test]
fn polimento_estado_local_cifrado() {
    let p = pasta();
    let b = Biblioteca::abrir(&p.join("origem")).unwrap();
    for c in [json!({"chave":"" ,"valor":1}), json!({"chave":"x".repeat(65),"valor":1}),
              json!({"chave":"x"}), json!({"chave":"x","valor":"a".repeat(4*1024*1024)})] {
        assert!(b.registrar_geral(&uid(),"estado_local",&c).is_err());
    }
    let corpo = json!({"chave":"revisoes","valor":[{"texto":"marcador-privado","dados":"ç".repeat(300000)}]});
    b.registrar_geral(&uid(),"estado_local",&corpo).unwrap();
    let arq = p.join("estado.concurso");
    b.copiar(&arq,SENHA).unwrap();
    assert!(!fs::read(&arq).unwrap().windows(b"marcador-privado".len()).any(|w| w==b"marcador-privado"));
    let n = Biblioteca::abrir(&p.join("destino")).unwrap();
    n.restaurar(&arq,SENHA).unwrap();
    n.restaurar(&arq,SENHA).unwrap();
    let eventos = n.gerais().unwrap();
    assert_eq!(eventos.len(),1);
    assert_eq!(eventos[0].tipo,"estado_local");
    assert_eq!(eventos[0].corpo,corpo);
}

#[test]
fn polimento_metadados_preservam_respostas_e_conclusao() {
    let p = pasta();
    let a = Biblioteca::abrir(&p.join("a")).unwrap();
    let (id, _) = prova(&a, &p, "inicial");
    marca(&a, &id, 41, "A");
    let base = p.join("base.concurso");
    a.copiar(&base, SENHA).unwrap();
    let b = Biblioteca::abrir(&p.join("b")).unwrap();
    b.restaurar(&base, SENHA).unwrap();
    b.renomear_caderno(&id, "nome antigo").unwrap();
    b.copiar(&p.join("antiga.concurso"), SENHA).unwrap();
    a.arquivar_caderno(&id, false).unwrap();
    marca(&a, &id, 42, "B");
    a.renomear_caderno(&id, "nome novo").unwrap();
    a.concluir(&id, &uid(), &gab("A"), &uid()).unwrap();
    let nova = p.join("nova.concurso");
    a.copiar(&nova, SENHA).unwrap();
    b.arquivar_caderno(&id, true).unwrap();
    let r = b.restaurar(&nova, SENHA).unwrap();
    assert!(r.divergentes.is_empty());
    assert_eq!(r.atualizadas, 1);
    let c = &b.listar().unwrap()[0];
    assert_eq!(c.config.nome, "nome novo");
    assert!(c.arquivado && c.concluido);
    assert_eq!(c.respondidas, 2);
    assert_eq!(b.restaurar(&nova, SENHA).unwrap().iguais, 1);
    let reunida = p.join("reunida.concurso");
    b.copiar(&reunida, SENHA).unwrap();
    assert_eq!(a.restaurar(&reunida, SENHA).unwrap().atualizadas, 1);
    assert!(a.listar().unwrap()[0].arquivado);
}

#[test]
fn polimento_busca_pdf_respeita_palavras() {
    let p = pasta();
    let b = Biblioteca::abrir(&p.join("app")).unwrap();
    let (id, _) = prova(&b, &p, "teste");
    let item = |n: i64, texto: &str| json!({"questao":n,"materia":null,"assunto":null,
        "codigo":null,"banca":null,"orgao":null,"prova":null,"ano":null,"apoio":null,
        "enunciado":texto,"alternativas":[],"figuras":[],"figura":false,"areas":[],"ce":true});
    b.registrar(&uid(), &id, "questoes", &json!({"itens":[
        item(41, "SUS, TCP/IP e administração"), item(42, "Tipo sustentável")
    ]})).unwrap();
    for termo in ["sus","ip","administ"] {
        assert_eq!(b.procurar(termo).unwrap().0, [(id.clone(),41)], "{termo}");
    }
}
