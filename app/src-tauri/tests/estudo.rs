use nucleo::*; use serde_json::{json, Value}; use std::{fs, path::PathBuf};
const SENHA: &str = "uma senha longa aqui";
fn pasta() -> PathBuf { let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); fs::create_dir_all(&p).unwrap(); p }
fn uid() -> String { uuid::Uuid::new_v4().to_string() }
fn prova(b: &Biblioteca, p: &std::path::Path, n: i64) -> String { let a = p.join("p.pdf"); fs::write(&a, b"%PDF-1.4 x").unwrap(); let s = b.importar(&a).unwrap().sha; let id = uid(); b.criar(&id, &s, &Config { nome: "p".into(), primeira: 1, quantidade: n, alternativas: "ABCDE".into(), desconto_erro: 0.0, anulada_pontua: true }).unwrap(); id }
fn chave(n: i64) -> Value { json!({ "itens": (1..=n).map(|q| json!({"questao": q, "gabarito": "E", "anulada": false})).collect::<Vec<_>>() }) }
fn modo(m: &str) -> Value { json!({ "modo": m, "minutos": null, "vista": false }) }
fn r(q: i64) -> Value { json!({ "questao": q, "letra": "A", "confianca": 2, "pagina": 1 }) }

#[test] fn gabarito_guardado_so_aparece_questao_por_questao() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let c = prova(&b, &p, 12); let g = |t: &str, v: &Value| b.registrar(&uid(), &c, t, v);
    let visto = || { let e = b.eventos(&c).unwrap(); let k = e.iter().rfind(|e| e.tipo == "chave").unwrap().corpo.clone(); (k["total"].as_i64().unwrap(), k["itens"].as_array().unwrap().iter().map(|x| x["questao"].as_i64().unwrap()).collect::<Vec<_>>()) };
    g("modo", &modo("aprendizagem")).unwrap(); g("resposta", &r(3)).unwrap(); let um = json!({ "questoes": [3] }); assert!(g("conferida", &um).is_err(), "sem chave"); assert!(g("chave", &chave(11)).is_err()); g("chave", &chave(12)).unwrap();
    assert_eq!(visto(), (12, vec![])); assert!(!serde_json::to_string(&b.eventos(&c).unwrap()).unwrap().contains("\"E\""));
    assert!(g("conferida", &json!({ "questoes": [3, 4] })).is_err()); assert!(g("conferida", &json!({ "questoes": [13] })).is_err()); g("conferida", &um).unwrap(); assert_eq!(visto(), (12, vec![3]));
    assert!(g("conferida", &um).is_err()); assert!(g("resposta", &r(3)).is_err()); g("resposta", &r(4)).unwrap(); assert!(g("modo", &modo("simulado")).is_err()); assert!(g("chave", &chave(12)).is_err());
    let rel = json!({ "questao": 3, "causa": "esqueci", "texto": "prazo", "certa": "E" }); { let mut cedo = rel.clone(); cedo["questao"] = json!(4); assert!(g("relato", &cedo).is_err(), "so depois de conferir"); }
    let (i, f) = (uid(), uid()); b.concluir(&c, &i, &Value::Null, &f).unwrap(); b.concluir(&c, &i, &Value::Null, &f).unwrap(); let e = b.eventos(&c).unwrap(); assert_eq!(e.iter().filter(|e| e.tipo == "gabarito").count(), 1); assert_eq!(e.iter().find(|e| e.tipo == "gabarito").unwrap().corpo, chave(12));
    g("relato", &rel).unwrap(); for ruim in [json!({ "questao": 3, "causa": "preguica", "texto": null, "certa": "E" }), json!({ "questao": 3, "causa": null, "texto": "x".repeat(301), "certa": "E" }), json!({ "questao": 3, "causa": null, "texto": null })] { assert!(g("relato", &ruim).is_err()); } assert!(g("conferida", &json!({ "questoes": [4] })).is_err());
    let arq = p.join("c.concurso"); b.copiar(&arq, SENHA).unwrap(); let n = Biblioteca::abrir(&p.join("outro")).unwrap(); assert_eq!(n.restaurar(&arq, SENHA).unwrap().novas, 1); assert_eq!(n.eventos(&c).unwrap().len(), b.eventos(&c).unwrap().len());
}
#[test] fn treinamento_confere_o_bloco_inteiro_e_simulado_nada() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let c = prova(&b, &p, 12); let g = |t: &str, v: &Value| b.registrar(&uid(), &c, t, v); g("chave", &chave(12)).unwrap(); let q = |a: i64, z: i64| json!({ "questoes": (a..=z).collect::<Vec<_>>() });
    assert!(g("conferida", &q(1, 10)).is_err()); g("modo", &modo("simulado")).unwrap(); assert!(g("conferida", &q(1, 1)).is_err()); g("modo", &modo("treinamento")).unwrap(); for (a, z) in [(1, 1), (1, 9), (2, 11), (1, 12)] { assert!(g("conferida", &q(a, z)).is_err()); } g("conferida", &q(1, 10)).unwrap(); g("conferida", &q(11, 12)).unwrap();
    let d = prova(&b, &p, 2); assert!(b.concluir(&d, &uid(), &Value::Null, &uid()).is_err());
    // prova ainda aberta tambem vai e volta, sem mostrar o que falta
    let arq = p.join("c.concurso"); b.copiar(&arq, SENHA).unwrap(); let n = Biblioteca::abrir(&p.join("outro")).unwrap(); n.restaurar(&arq, SENHA).unwrap(); assert!(n.registrar(&uid(), &c, "resposta", &r(1)).is_err());
}
#[test] fn registros_gerais_validam_repetem_e_se_unem() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let rot = json!({ "objetivo": "base", "nome": "", "dias": [1, 3], "minutos": 45 }); let i = uid(); let e = b.registrar_geral(&i, "rotina", &rot).unwrap(); assert_eq!(b.registrar_geral(&i, "rotina", &rot).unwrap(), e); assert!(b.registrar_geral(&i, "rotina", &json!({ "objetivo": "base", "nome": "", "dias": [1], "minutos": 45 })).is_err());
    b.registrar_geral(&uid(), "plano", &json!({ "dia": "2026-12-25", "minutos": 10, "etapas": [{ "id": "revisao", "minutos": 5 }], "puladas": ["erros"] })).unwrap(); b.registrar_geral(&uid(), "feita", &json!({ "dia": "2026-12-25", "etapa": "revisao", "feita": true, "titulo": "Rever", "minutos": 5 })).unwrap(); b.registrar_geral(&uid(), "avaliacao", &json!({ "caderno": uid(), "acao": "adiar", "ate": "2026-12-28" })).unwrap();
    for (t, v) in [("rotina", json!({ "objetivo": "x", "nome": "", "dias": [], "minutos": 45 })), ("rotina", json!({ "objetivo": "base", "nome": "", "dias": [1, 1], "minutos": 45 })), ("rotina", json!({ "objetivo": "base", "nome": "", "dias": [7], "minutos": 45 })), ("feita", json!({ "dia": "2026-13-01", "etapa": "a", "feita": true, "titulo": "", "minutos": 5 })), ("feita", json!({ "dia": "ação-01-01", "etapa": "a", "feita": true, "titulo": "", "minutos": 5 })), ("outro", json!({}))] { assert!(b.registrar_geral(&uid(), t, &v).is_err(), "{t} {v}"); }
    let arq = p.join("g.concurso"); b.copiar(&arq, SENHA).unwrap(); let n = Biblioteca::abrir(&p.join("outro")).unwrap(); let meu = uid(); n.registrar_geral(&meu, "rotina", &rot).unwrap(); n.restaurar(&arq, SENHA).unwrap(); n.restaurar(&arq, SENHA).unwrap(); let l = n.gerais().unwrap(); assert_eq!(l.len(), 5); assert_eq!(l.last().unwrap().id, meu);
}
fn texto(q: i64, m: &str, e: &str) -> Value { json!({ "questao": q, "materia": m, "assunto": null, "codigo": format!("Q{q}"), "banca": "FADESP", "orgao": null, "prova": null, "ano": 2023, "apoio": null, "enunciado": e, "alternativas": ["um", "dois", "três", "quatro"], "areas": [[1, 10.5, 20.0, 300.0, 80.0]], "figuras": [], "figura": false, "ce": false }) }
#[test] fn questoes_completas_guardam_buscam_e_vao_na_copia() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let c = prova(&b, &p, 3); let g = |t: &str, v: &Value| b.registrar(&uid(), &c, t, v);
    let (a, z) = (texto(1, "Português", "Assinale a opção que traz acentuação correta."), texto(3, "Matemática", "Quanto é a metade de duzentos e quarenta?"));
    for ruim in [json!({ "itens": [] }), json!({ "itens": [z, a] }), json!({ "itens": [texto(4, "x", "fora")] }), json!({ "itens": [{ "questao": 1 }] }), json!({ "itens": [a], "gabarito": "A" })] { assert!(g("questoes", &ruim).is_err(), "{ruim}"); }
    let mut sobra = a.clone(); sobra["gabarito"] = json!("A"); assert!(g("questoes", &json!({ "itens": [sobra] })).is_err(), "gabarito nunca vai junto do enunciado");
    g("questoes", &json!({ "itens": [a] })).unwrap(); g("questoes", &json!({ "itens": [a, z] })).unwrap();
    let d = uid(); let sha = b.listar().unwrap()[0].sha.clone(); b.criar(&d, &sha, &Config { nome: "outra".into(), primeira: 1, quantidade: 1, alternativas: "ABCDE".into(), desconto_erro: 0.0, anulada_pontua: true }).unwrap(); b.registrar(&uid(), &d, "questoes", &json!({ "itens": [texto(1, "Português", "ASSINALE a opção que traz  acentuacao correta.")] })).unwrap();
    let i = b.indice().unwrap(); assert_eq!(i.len(), 3, "vale a leitura mais nova"); assert_eq!(i[0]["h"], i[2]["h"], "mesma questão em duas provas"); assert_ne!(i[0]["h"], i[1]["h"]);
    assert_eq!(b.textos(&c).unwrap(), vec![a.clone(), z.clone()]); assert!(b.eventos(&c).unwrap().iter().all(|e| e.tipo != "questoes"));
    assert_eq!(b.procurar("ACENTUACAO português").unwrap().0.len(), 2); assert_eq!(b.procurar("duzentos").unwrap().0, vec![(c.clone(), 3)]); assert!(b.procurar("  ").unwrap().0.is_empty());
    // depois de conferida, a questao pode ser refeita sem esperar a prova acabar
    let rev = json!({ "questao": 1, "letra": "A", "pagina": 1 }); g("modo", &modo("aprendizagem")).unwrap(); g("chave", &chave(3)).unwrap(); assert!(g("revisao", &rev).is_err()); g("conferida", &json!({ "questoes": [1] })).unwrap(); g("revisao", &rev).unwrap(); assert!(g("revisao", &json!({ "questao": 3, "letra": "A", "pagina": 1 })).is_err());
    let arq = p.join("q.concurso"); b.copiar(&arq, SENHA).unwrap(); let n = Biblioteca::abrir(&p.join("outro")).unwrap(); n.restaurar(&arq, SENHA).unwrap(); assert_eq!(n.indice().unwrap().len(), 3); assert_eq!(n.textos(&c).unwrap(), vec![a, z]); assert_eq!(n.eventos(&c).unwrap().len(), b.eventos(&c).unwrap().len());
}
#[test] fn provas_entram_todas_ou_nenhuma() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let a = p.join("p.pdf"); fs::write(&a, b"%PDF-1.4 x").unwrap(); let sha = b.importar(&a).unwrap().sha;
    let nova = |n: i64, itens: Value| Nova { id: uid(), sha: sha.clone(), config: Config { nome: "p".into(), primeira: 1, quantidade: n, alternativas: "ABCD".into(), desconto_erro: 0.0, anulada_pontua: true }, eventos: vec![(uid(), "modo".into(), modo("simulado")), (uid(), "questoes".into(), itens)] };
    let boa = nova(1, json!({ "itens": [texto(1, "x", "um")] })); let ruim = nova(1, json!({ "itens": [texto(2, "x", "fora")] })); assert!(b.guardar(&[boa, ruim]).is_err()); assert_eq!(b.listar().unwrap().len(), 0, "nada pela metade");
    let boa = [nova(1, json!({ "itens": [texto(1, "x", "um")] }))]; b.guardar(&boa).unwrap(); b.guardar(&boa).unwrap(); assert_eq!((b.listar().unwrap().len(), b.indice().unwrap().len(), b.eventos(&boa[0].id).unwrap().len()), (1, 1, 1));
}
#[test] fn acervo_em_outro_computador_recebe_as_respostas_da_copia() {
    let (p, q) = (pasta(), pasta()); let (id, ids) = (uid(), [uid(), uid(), uid()]); let senha = "uma frase comprida de teste";
    let por = |b: &Biblioteca| { let sha = b.importar_dados("acervo", b"{\"provas\":[]}").unwrap().sha; b.guardar(&[Nova { id: id.clone(), sha, config: Config { nome: "p".into(), primeira: 1, quantidade: 1, alternativas: "ABCD".into(), desconto_erro: 0.0, anulada_pontua: true }, eventos: vec![(ids[0].clone(), "modo".into(), modo("aprendizagem")), (ids[1].clone(), "questoes".into(), json!({ "itens": [texto(1, "x", "um")] })), (ids[2].clone(), "chave".into(), json!({ "itens": [{ "questao": 1, "gabarito": "D", "anulada": false }] }))] }]).unwrap(); };
    let a = Biblioteca::abrir(&p.join("app")).unwrap(); por(&a); a.registrar(&uid(), &id, "resposta", &r(1)).unwrap(); let arq = p.join("c.concurso"); a.copiar(&arq, senha).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(20)); let n = Biblioteca::abrir(&q.join("app")).unwrap(); por(&n); let s = n.restaurar(&arq, senha).unwrap();
    assert_eq!((s.novas, s.atualizadas, s.iguais, s.divergentes.len()), (0, 1, 0, 0)); assert_eq!((n.listar().unwrap().len(), n.eventos(&id).unwrap().iter().filter(|e| e.tipo == "resposta").count()), (1, 1)); let s = n.restaurar(&arq, senha).unwrap(); assert_eq!((s.atualizadas, s.iguais), (0, 1));
}
#[test] fn copia_de_prova_grande_volta_inteira() {
    let (p, q) = (pasta(), pasta()); let senha = "uma frase comprida de teste"; let a = Biblioteca::abrir(&p.join("app")).unwrap(); let id = prova(&a, &p, 300); let longo = "enunciado comprido ".repeat(150);
    let itens: Vec<Value> = (1..=300).map(|n| texto(n, &format!("Matéria {n} {}", "x".repeat(280)), &format!("{n} {longo}"))).collect(); a.registrar(&uid(), &id, "questoes", &json!({ "itens": itens })).unwrap();
    let faixas: Vec<Value> = (1..=300).map(|n| json!({ "nome": format!("Matéria {n} {}", "x".repeat(40)), "de": n, "ate": n })).collect(); a.registrar(&uid(), &id, "materias", &json!({ "faixas": faixas })).unwrap();
    let arq = p.join("c.concurso"); a.copiar(&arq, senha).unwrap(); let n = Biblioteca::abrir(&q.join("app")).unwrap(); assert_eq!(n.restaurar(&arq, senha).unwrap().novas, 1); assert_eq!(n.textos(&id).unwrap(), a.textos(&id).unwrap());
}
#[test] fn pacote_de_questoes_entra_e_outro_arquivo_nao() {
    let p = pasta(); let b = Biblioteca::abrir(&p.join("app")).unwrap(); let j = p.join("x.json"); fs::write(&j, b"\xEF\xBB\xBF {\"provas\":[]}").unwrap(); let d = b.importar(&j).unwrap(); assert!(b.ler(&d.sha).unwrap().ends_with(b"[]}"));
    fs::write(&j, b"ola").unwrap(); assert!(b.importar(&j).is_err());
}
