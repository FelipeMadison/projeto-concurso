use nucleo::*; use serde_json::{json, Value}; use std::{fs, path::PathBuf};
const SENHA: &str = "uma senha longa aqui";
fn pasta() -> PathBuf { let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); fs::create_dir_all(&p).unwrap(); p }
fn uid() -> String { uuid::Uuid::new_v4().to_string() }
fn edital(materias: Value) -> Value { json!({ "id": uid(), "nome": "TRF", "banca": "", "prova": null, "arquivado": false, "materias": materias }) }
fn materia() -> Value { json!({ "nome": "Português", "peso": 2.5, "topicos": [{ "id": "1", "nome": "Crase" }] }) }
fn com(mut v: Value, k: &str, x: Value) -> Value { v[k] = x; v }
fn sem(mut v: Value, k: &str) -> Value { v.as_object_mut().unwrap().remove(k); v }

#[test] fn registros_novos_sao_aceitos_copiados_e_restaurados() {
    let cheia = json!({ "nome": "m".repeat(120), "peso": 1000, "topicos": vec![json!({ "id": "i".repeat(40), "nome": "ç".repeat(300) }); 200] });
    let certos = [("revisao_opcoes", json!({ "inseguros": true })), ("cartao", json!({ "id": "c0123456789", "materia": "Direito", "lembrou": false })), ("edital", edital(json!([materia()]))),
        ("edital", com(com(edital(json!([])), "prova", json!("2027-03-01")), "banca", json!("Cebraspe"))), ("edital", edital(json!([com(materia(), "peso", Value::Null)]))), ("edital", edital(json!(vec![cheia; 40]))),
        ("edital_marca", json!({ "edital": uid(), "topico": "1", "etapa": "revisao", "feito": true }))];
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap();
    for (t, c) in &certos { b.registrar_geral(&uid(), t, c).unwrap_or_else(|e| panic!("{t}: {e}")); }
    let arq = p.join("c.concurso"); b.copiar(&arq, SENHA).unwrap(); let o = Biblioteca::abrir(&pasta().join("app")).unwrap(); o.restaurar(&arq, SENHA).unwrap();
    assert_eq!(o.gerais().unwrap().iter().map(|e| (e.tipo.clone(), e.corpo.clone())).collect::<Vec<_>>(), certos.iter().map(|(t, c)| (t.to_string(), c.clone())).collect::<Vec<_>>());
}
#[test] fn registros_novos_fora_da_forma_sao_recusados() {
    let b = Biblioteca::abrir(&pasta().join("app")).unwrap(); let e = || edital(json!([materia()]));
    let cartao = || json!({ "id": "c0123456789", "materia": "Direito", "lembrou": true }); let marca = || json!({ "edital": uid(), "topico": "1", "etapa": "teoria", "feito": true });
    let m = |k: &str, x: Value| edital(json!([com(materia(), k, x)]));
    let errados = [("revisao_opcoes", json!({})), ("revisao_opcoes", json!({ "inseguros": 1 })), ("revisao_opcoes", json!({ "inseguros": true, "x": 1 })),
        ("cartao", com(cartao(), "id", json!("c012345678"))), ("cartao", com(cartao(), "id", json!("d0123456789"))), ("cartao", com(cartao(), "id", json!("c012345678g"))), ("cartao", com(cartao(), "materia", json!(""))), ("cartao", com(cartao(), "materia", json!("x".repeat(121)))), ("cartao", com(cartao(), "lembrou", Value::Null)), ("cartao", com(cartao(), "x", json!(1))),
        ("edital", com(e(), "id", json!("um"))), ("edital", com(e(), "nome", json!(""))), ("edital", com(e(), "banca", json!("x".repeat(81)))), ("edital", com(e(), "prova", json!("2027-13-01"))), ("edital", com(sem(e(), "prova"), "x", json!(1))), ("edital", com(e(), "arquivado", json!("não"))), ("edital", com(e(), "x", json!(1))),
        ("edital", edital(json!(vec![materia(); 41]))), ("edital", m("nome", json!(""))), ("edital", m("peso", json!(0))), ("edital", m("peso", json!(1000.5))), ("edital", m("peso", json!("2"))), ("edital", m("x", json!(1))), ("edital", edital(json!([com(sem(materia(), "peso"), "x", json!(1))]))),
        ("edital", m("topicos", json!(vec![json!({ "id": "1", "nome": "a" }); 201]))), ("edital", m("topicos", json!([{ "id": "", "nome": "a" }]))), ("edital", m("topicos", json!([{ "id": "1", "nome": "a".repeat(301) }]))), ("edital", m("topicos", json!([{ "id": "1", "nome": "a", "x": 1 }]))),
        ("edital_marca", com(marca(), "edital", json!("x"))), ("edital_marca", com(marca(), "topico", json!("t".repeat(41)))), ("edital_marca", com(marca(), "etapa", json!("leitura"))), ("edital_marca", com(marca(), "feito", json!(1))), ("edital_marca", com(marca(), "x", json!(1)))];
    for (t, c) in errados { assert!(b.registrar_geral(&uid(), t, &c).is_err(), "{t}: {c}"); }
    assert!(b.gerais().unwrap().is_empty());
}
