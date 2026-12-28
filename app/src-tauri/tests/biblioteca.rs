use nucleo::*; use serde_json::{json, Value}; use std::{collections::HashSet, fs, io::{Read, Write}, path::{Path, PathBuf}, process::*, time::Duration};
fn pasta() -> PathBuf { let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); fs::create_dir_all(&p).unwrap(); p }
fn uid() -> String { uuid::Uuid::new_v4().to_string() }
fn cfg() -> Config { Config { nome: "Prova".into(), primeira: 41, quantidade: 3, alternativas: "ABCDE".into(), desconto_erro: 0.0, anulada_pontua: true } }
fn pdf(p: &Path) -> PathBuf { let a = p.join("prova.pdf"); fs::write(&a, b"%PDF-1.4 teste").unwrap(); a }
fn novo(p: &Path) -> (Biblioteca, String) { let b = Biblioteca::abrir(p).unwrap(); let d = b.importar(&pdf(p)).unwrap(); let id = uid(); b.criar(&id, &d.sha, &cfg()).unwrap(); (b, id) }
fn resp(q: i64, l: Value) -> Value { json!({ "questao": q, "letra": l, "confianca": null, "pagina": 2 }) }
fn gab(l: [&str; 3]) -> Value { json!({ "itens": l.iter().enumerate().map(|(i, x)| if *x == "X" { json!({"questao": 41 + i, "gabarito": null, "anulada": true}) } else { json!({"questao": 41 + i, "gabarito": x, "anulada": false}) }).collect::<Vec<_>>() }) }

#[test] fn repetir_o_mesmo_evento_grava_uma_vez() {
    let (b, c) = novo(&pasta()); let id = uid(); let a = b.registrar(&id, &c, "resposta", &resp(41, json!("A"))).unwrap();
    assert_eq!(b.registrar(&id, &c, "resposta", &resp(41, json!("A"))).unwrap(), a); assert!(b.registrar(&id, &c, "resposta", &resp(41, json!("B"))).is_err()); assert_eq!(b.eventos(&c).unwrap().len(), 1);
}
#[test] fn listar_conta_so_a_ultima_resposta() {
    let (b, c) = novo(&pasta()); for (q, l) in [(41, json!("A")), (41, json!("B")), (42, json!("C")), (42, Value::Null)] { b.registrar(&uid(), &c, "resposta", &resp(q, l)).unwrap(); }
    let l = b.listar().unwrap(); assert_eq!((l[0].respondidas, l[0].concluido, l[0].questao, l[0].config.clone()), (1, false, 41, cfg()));
}
#[test] fn dados_invalidos_sao_recusados() {
    let (b, c) = novo(&pasta());
    for (t, v) in [("resposta", resp(40, json!("A"))), ("resposta", resp(44, json!("A"))), ("resposta", resp(41, json!("F"))), ("resposta", resp(41, json!("AB"))), ("resposta", resp(41, json!(""))), ("tempo", json!({"questao": 41, "ms": 0})), ("tempo", json!({"questao": 41, "ms": 900000})), ("gabarito", gab(["A", "B", "C"])), ("conclusao", json!({})), ("outro", json!({}))] { assert!(b.registrar(&uid(), &c, t, &v).is_err(), "{t} {v}"); }
    assert!(b.registrar("x", &c, "resposta", &resp(41, json!("A"))).is_err()); assert!(b.registrar(&uid(), &uid(), "resposta", &resp(41, json!("A"))).is_err()); assert_eq!(b.eventos(&c).unwrap().len(), 0);
}
#[test] fn conclusao_e_unica_atomica_e_trava_respostas() {
    let (b, c) = novo(&pasta()); let r = b.registrar(&uid(), &c, "resposta", &resp(41, json!("A"))).unwrap();
    assert!(b.concluir(&c, &uid(), &json!({"itens": []}), &uid()).is_err()); assert!(b.concluir(&c, &uid(), &gab(["A", "B", "Z"]), &uid()).is_err());
    assert!(b.concluir(&c, &uid(), &gab(["A", "B", "C"]), "id-ruim").is_err()); assert_eq!(b.eventos(&c).unwrap().len(), 1, "falha no meio tem de desfazer o gabarito");
    let g = uid(); b.concluir(&c, &g, &gab(["A", "X", "C"]), &uid()).unwrap(); b.concluir(&c, &g, &gab(["A", "X", "C"]), &uid()).unwrap();
    let e = b.eventos(&c).unwrap(); assert_eq!(e.len(), 3); assert_eq!(e[2].corpo["limiteSeq"], r.seq);
    assert!(b.registrar(&uid(), &c, "resposta", &resp(42, json!("B"))).is_err()); assert!(b.registrar(&uid(), &c, "tempo", &json!({"questao": 41, "ms": 5})).is_err());
    b.registrar(&uid(), &c, "gabarito", &gab(["B", "X", "C"])).unwrap(); assert_eq!(b.eventos(&c).unwrap().len(), 4);
}
#[test] fn importar_confere_o_arquivo_e_nao_sai_da_pasta() {
    let p = pasta(); let b = Biblioteca::abrir(&p).unwrap(); let a = pdf(&p); let d = b.importar(&a).unwrap(); assert_eq!(b.importar(&a).unwrap().sha, d.sha); assert_eq!(b.ler(&d.sha).unwrap(), fs::read(&a).unwrap());
    fs::write(p.join("x.pdf"), b"MZ programa").unwrap(); assert!(b.importar(&p.join("x.pdf")).is_err()); for s in ["../chave", "", "..\\..\\x", &"A".repeat(64)] { assert!(b.ler(s).is_err()); }
    fs::write(p.join("documentos").join(format!("{}.pdf", d.sha)), b"%PDF").unwrap(); b.importar(&a).unwrap(); assert_eq!(b.ler(&d.sha).unwrap(), fs::read(&a).unwrap(), "copia incompleta tem de ser refeita");
}
#[test] fn reabre_com_historico_e_posicao() { let p = pasta(); let (b, c) = novo(&p); b.registrar(&uid(), &c, "resposta", &resp(42, json!("D"))).unwrap(); b.posicao(&c, 7, 42).unwrap(); let e = b.eventos(&c).unwrap(); drop(b); let b = Biblioteca::abrir(&p).unwrap(); assert_eq!(b.eventos(&c).unwrap(), e); let l = b.listar().unwrap(); assert_eq!((l[0].pagina, l[0].questao), (7, 42)); }
#[test] fn segunda_abertura_e_chave_perdida_nao_estragam_nada() {
    let p = pasta(); let (b, _) = novo(&p); let k = fs::read(p.join("chave.bin")).unwrap(); assert!(Biblioteca::abrir(&p).err().unwrap().contains("já está aberto")); drop(b);
    fs::rename(p.join("chave.bin"), p.join("guardada")).unwrap(); assert!(Biblioteca::abrir(&p).err().unwrap().contains("chave.bin sumiu")); assert!(!p.join("chave.bin").exists());
    fs::rename(p.join("guardada"), p.join("chave.bin")).unwrap(); assert_eq!(Biblioteca::abrir(&p).unwrap().listar().unwrap().len(), 1); assert_eq!(fs::read(p.join("chave.bin")).unwrap(), k);
}
#[test] #[ignore] fn filho_que_grava_sem_parar() { let Ok(p) = std::env::var("PASTA_FILHO") else { return }; let b = Biblioteca::abrir(p.as_ref()).unwrap(); let c = b.listar().unwrap()[0].id.clone(); let mut o = std::io::stderr(); loop { let e = b.registrar(&uid(), &c, "resposta", &resp(41, json!("A"))).unwrap(); writeln!(o, "ID {}", e.id).unwrap(); } }
#[test] fn encerramento_forcado_preserva_o_confirmado() {
    let p = pasta(); let (b, c) = novo(&p); drop(b); let mut conf = vec![];
    for k in 0..12u64 { let mut f = Command::new(std::env::current_exe().unwrap()).args(["--exact", "filho_que_grava_sem_parar", "--ignored", "--nocapture"]).env("PASTA_FILHO", &p).stderr(Stdio::piped()).stdout(Stdio::null()).spawn().unwrap();
        let mut o = f.stderr.take().unwrap(); let h = std::thread::spawn(move || { let mut s = String::new(); let _ = o.read_to_string(&mut s); s }); std::thread::sleep(Duration::from_millis(400 + k * 13)); f.kill().unwrap(); f.wait().unwrap();
        let s = h.join().unwrap(); let fim = s.rfind('\n').map_or(0, |i| i + 1); conf.extend(s[..fim].lines().filter_map(|l| l.strip_prefix("ID ").map(String::from)));
        let b = Biblioteca::abrir(&p).unwrap(); let ids: HashSet<String> = b.eventos(&c).unwrap().into_iter().map(|e| e.id).collect(); assert!(conf.iter().all(|i| ids.contains(i))); }
    assert!(conf.len() > 100, "{}", conf.len()); println!("confirmadas {}", conf.len());
}
/// Banco danificado ou sumido volta da copia automatica, com aviso, e o arquivo ruim fica guardado.
#[test] fn copia_automatica_recupera_banco_danificado() {
    let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); std::fs::create_dir_all(&p).unwrap(); let lista = |n: &str| serde_json::json!({ "nome": n, "filtros": "{}", "sim": true });
    let abrir = || Biblioteca::abrir(&p); let guarda = p.join("seguranca");
    { let b = abrir().unwrap(); assert_eq!(b.protecao(), Protecao::default()); b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "lista", &lista("um")).unwrap(); }
    { let b = abrir().unwrap(); let x = b.protecao(); assert!(x.automatica.is_some() && x.recuperada.is_none() && !x.falhou); b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "lista", &lista("dois")).unwrap(); }
    // estraga o cabecalho cifrado
    let arq = p.join("estudo.db"); let mut d = std::fs::read(&arq).unwrap(); for x in d.iter_mut().skip(16).take(3000) { *x ^= 0x5a; } let _ = std::fs::remove_file(p.join("estudo.db-wal")); std::fs::write(&arq, &d).unwrap();
    { let b = abrir().unwrap(); assert!(b.protecao().recuperada.is_some()); assert_eq!(b.gerais().unwrap().len(), 1); }
    assert_eq!(std::fs::read_dir(&guarda).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().starts_with("danificado-")).count(), 1);
    std::fs::remove_file(&arq).unwrap(); { let b = abrir().unwrap(); assert!(b.protecao().recuperada.is_some()); assert_eq!(b.gerais().unwrap().len(), 1); }
    // arquivo vazio abre no SQLite, mas nao pode passar por saudavel
    std::fs::write(&arq, b"").unwrap(); let _ = std::fs::remove_file(p.join("estudo.db-wal")); { let b = abrir().unwrap(); assert!(b.protecao().recuperada.is_some()); assert_eq!(b.gerais().unwrap().len(), 1); }
    // aberto por muito tempo: a copia do dia sai sem reabrir
    { let q = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); let b = Biblioteca::abrir(&q).unwrap(); assert_eq!(b.proteger().automatica, None); b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "lista", &lista("um")).unwrap(); assert!(b.proteger().automatica.is_some()); b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "lista", &lista("dois")).unwrap(); assert_eq!(std::fs::read_dir(q.join("seguranca")).unwrap().count(), 1); }
    // so ficam as cinco mais novas, e nunca se apaga outro arquivo
    let hoje = std::fs::read_dir(&guarda).unwrap().flatten().find(|e| e.file_name().to_string_lossy().starts_with("estudo-")).unwrap().path(); for n in 1..=7 { std::fs::copy(&hoje, guarda.join(format!("estudo-2020-01-0{n}.db"))).unwrap(); } std::fs::remove_file(&hoje).unwrap(); std::fs::write(guarda.join("meu.txt"), "x").unwrap();
    drop(abrir().unwrap()); let n: Vec<String> = std::fs::read_dir(&guarda).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n.starts_with("estudo-")).collect(); assert_eq!(n.len(), 5, "{n:?}"); assert!(!n.iter().any(|x| x.contains("01-03")) && guarda.join("meu.txt").exists());
    // sem copia que sirva, da erro e nao mexe em nada
    let q = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); drop(Biblioteca::abrir(&q).unwrap()); std::fs::write(q.join("estudo.db"), vec![7u8; 8192]).unwrap(); assert!(Biblioteca::abrir(&q).is_err()); assert_eq!(std::fs::read(q.join("estudo.db")).unwrap(), vec![7u8; 8192]);
}
#[test] fn questao_escondida_e_conferida() {
    let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); let b = Biblioteca::abrir(&p).unwrap(); let id = || uuid::Uuid::new_v4().to_string(); let c = id();
    b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "oculta", &serde_json::json!({ "caderno": c, "questao": 3, "sim": true, "motivo": "texto" })).unwrap();
    for (t, v) in [("oculta", serde_json::json!({ "caderno": c, "questao": 0, "sim": true, "motivo": "" })), ("oculta", serde_json::json!({ "caderno": c, "questao": 1, "sim": true })) ] { assert!(b.registrar_geral(&uuid::Uuid::new_v4().to_string(), t, &v).is_err(), "{t}"); }
}
#[test] fn redacao_e_topico_estudado() {
    let p = pasta(); let b = Biblioteca::abrir(&p).unwrap(); let r = uuid::Uuid::new_v4().to_string();
    let base = serde_json::json!({ "redacao": r, "proposta": 12, "guia": "enem", "tema": "Um tema", "texto": "Primeira linha.\nSegunda.", "linhas": 30, "segundos": 90, "notas": [["Tema", 1.5, 2], ["Língua", null, null]], "pronta": false, "sim": true });
    b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "redacao", &base).unwrap(); let mut fim = base.clone(); fim["pronta"] = true.into(); fim["texto"] = "a".repeat(30_000).into(); b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "redacao", &fim).unwrap();
    let l = b.gerais().unwrap(); assert_eq!(l.len(), 2); assert_eq!(l[1].corpo["pronta"], true);
    for (k, v) in [("redacao", serde_json::json!("x")), ("proposta", serde_json::json!(0)), ("texto", serde_json::json!("a".repeat(30_001))), ("linhas", serde_json::json!(0)), ("segundos", serde_json::json!(-1)), ("notas", serde_json::json!([["a", 1]])), ("notas", serde_json::json!([["a", -1, 2]])), ("sim", serde_json::json!(null))] { let mut x = base.clone(); x[k] = v; assert!(b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "redacao", &x).is_err(), "{k}"); }
    b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "topico", &serde_json::json!({ "materia": "Física", "topico": "Ondas", "sim": true })).unwrap(); assert!(b.registrar_geral(&uuid::Uuid::new_v4().to_string(), "topico", &serde_json::json!({ "materia": "", "topico": "Ondas", "sim": true })).is_err());
}

#[test]
fn abertura_em_lote_preserva_sigilo() {
    let pasta = pasta();
    let b = Biblioteca::abrir(&pasta).unwrap();
    let doc = b.importar(&pdf(&pasta)).unwrap();
    let chave = json!({"itens": (1..=100).map(|n| json!({"questao":n, "gabarito":"A", "anulada":false})).collect::<Vec<_>>()});
    let provas: Vec<_> = (0..500).map(|_| Nova {
        id: uid(), sha: doc.sha.clone(), config: Config { primeira:1, quantidade:100, ..cfg() },
        eventos: vec![(uid(), "modo".into(), json!({"modo":"aprendizagem","minutos":null,"vista":false})),
            (uid(), "chave".into(), chave.clone()), (uid(), "resposta".into(), resp(1,json!("A")))],
    }).collect();
    b.guardar(&provas).unwrap();
    b.registrar(&uid(), &provas[0].id, "conferida", &json!({"questoes":[1]})).unwrap();
    let inicio = std::time::Instant::now();
    let todos = b.todos_eventos().unwrap();
    let lista = b.listar().unwrap();
    println!("Histórico e lista de 500 cadernos: {:?}", inicio.elapsed());
    assert_eq!(lista.len(), 500);
    assert_eq!(todos.len(), 500);
    for (i, prova) in provas.iter().enumerate() {
        let corpo = &todos[&prova.id][1].corpo;
        assert_eq!(corpo["total"], 100);
        assert_eq!(corpo["itens"].as_array().unwrap().len(), usize::from(i == 0));
    }
    drop(b);
    fs::remove_dir_all(pasta).unwrap();
}
