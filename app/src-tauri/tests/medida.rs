//! Medida opcional: cargo test --release --test medida -- --ignored --nocapture
//! Atencao: isto recompila o programa solto em modo de desenvolvimento. Gere o instalador depois, nunca antes.
#[test] #[ignore] fn copia_de_300_mb() {
    let p = std::env::temp_dir().join(format!("concurso-{}", uuid::Uuid::new_v4())); std::fs::create_dir_all(&p).unwrap(); let b = nucleo::Biblioteca::abrir(&p.join("app")).unwrap();
    for i in 0..10u8 { let mut d = b"%PDF-1.4 ".to_vec(); d.resize(30 << 20, i); let a = p.join("x.pdf"); std::fs::write(&a, d).unwrap(); b.importar(&a).unwrap(); }
    let t = std::time::Instant::now(); b.copiar(&p.join("c.concurso"), "senha de medida").unwrap(); println!("copiar 300 MB: {:?}", t.elapsed());
    let n = nucleo::Biblioteca::abrir(&p.join("novo")).unwrap(); let t = std::time::Instant::now(); n.restaurar(&p.join("c.concurso"), "senha de medida").unwrap(); println!("restaurar 300 MB: {:?}", t.elapsed()); drop((b, n)); let _ = std::fs::remove_dir_all(&p);
}
