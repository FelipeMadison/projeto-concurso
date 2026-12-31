use serde_json::Value;
use std::{
    io::{self, BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, TcpListener, TcpStream, UdpSocket},
    sync::{mpsc, Mutex},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const VIDA: Duration = Duration::from_secs(300);
const MAX: usize = 4 << 20;

#[derive(serde::Serialize)]
pub struct Info {
    url: String,
    api_url: String,
    token: String,
    expira_em: u64,
}

#[derive(Default)]
pub struct Troca(Mutex<Option<(mpsc::Sender<()>, thread::JoinHandle<()>)>>);

pub fn ip_local() -> io::Result<Ipv4Addr> {
    let udp = UdpSocket::bind("0.0.0.0:0")?;
    udp.connect("8.8.8.8:80")?;
    match udp.local_addr()?.ip() {
        std::net::IpAddr::V4(ip) if ip.is_private() => Ok(ip),
        _ => Err(io::Error::other(
            "Conecte o computador a uma rede local privada.",
        )),
    }
}

fn encerrar(ativo: &mut Option<(mpsc::Sender<()>, thread::JoinHandle<()>)>) {
    if let Some((fim, tarefa)) = ativo.take() {
        drop(fim);
        let _ = tarefa.join();
    }
}

impl Troca {
    pub fn parar(&self) {
        encerrar(&mut self.0.lock().unwrap_or_else(|e| e.into_inner()));
    }

    pub fn iniciar(
        &self,
        ip: Ipv4Addr,
        caderno: String,
        emitir: impl Fn(Value) -> bool + Send + 'static,
    ) -> io::Result<Info> {
        serde_json::from_str::<Value>(&caderno)?;
        let mut ativo = self.0.lock().unwrap_or_else(|e| e.into_inner());
        encerrar(&mut ativo);
        let listener = TcpListener::bind((ip, 0))?;
        listener.set_nonblocking(true)?;
        let api_url = format!("http://{}", listener.local_addr()?);
        let mut bytes = [0u8; 16];
        getrandom::fill(&mut bytes).map_err(|e| io::Error::other(e.to_string()))?;
        let token = format!("{:032x}", u128::from_be_bytes(bytes));
        let info = Info {
            url: format!("{api_url}/?sync={token}"),
            api_url,
            token: token.clone(),
            expira_em: (SystemTime::now() + VIDA)
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs(),
        };
        let (fim, rx) = mpsc::channel();
        let limite = Instant::now() + VIDA;
        let tarefa = thread::Builder::new().spawn(move || {
            while Instant::now() < limite && matches!(rx.try_recv(), Err(mpsc::TryRecvError::Empty))
            {
                match listener.accept() {
                    Ok((mut s, _)) => {
                        let _ = s.set_write_timeout(Some(Duration::from_secs(2)));
                        let prazo = limite.min(Instant::now() + Duration::from_secs(5));
                        let resposta = ler(&mut s, &token, prazo, &rx);
                        if Instant::now() >= limite
                            || !matches!(rx.try_recv(), Err(mpsc::TryRecvError::Empty))
                        {
                            break;
                        }
                        match resposta {
                            Ok(Some(valor)) => {
                                if !emitir(valor) {
                                    responder(&mut s, "500 Internal Server Error", "{}");
                                    continue;
                                }
                                drop(listener);
                                responder(&mut s, "200 OK", "{}");
                                break;
                            }
                            Ok(None) => responder(&mut s, "200 OK", &caderno),
                            Err(status) => responder(&mut s, status, ""),
                        }
                    }
                    Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                        if !matches!(
                            rx.recv_timeout(Duration::from_millis(30)),
                            Err(mpsc::RecvTimeoutError::Timeout)
                        ) {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        })?;
        *ativo = Some((fim, tarefa));
        Ok(info)
    }
}

fn responder(s: &mut TcpStream, status: &str, corpo: &str) {
    let _ = write!(s, "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Private-Network: true\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{corpo}", corpo.len());
}

fn ler(
    s: &mut TcpStream,
    token: &str,
    prazo: Instant,
    rx: &mpsc::Receiver<()>,
) -> Result<Option<Value>, &'static str> {
    const RUIM: &str = "400 Bad Request";
    s.set_read_timeout(Some(Duration::from_millis(500)))
        .map_err(|_| RUIM)?;
    let mut entrada = BufReader::new(s);
    let mut cab = Vec::new();
    while !cab.ends_with(b"\r\n\r\n") {
        if Instant::now() >= prazo
            || cab.len() >= 16384
            || !matches!(rx.try_recv(), Err(mpsc::TryRecvError::Empty))
        {
            return Err(RUIM);
        }
        let bloco = entrada.fill_buf().map_err(|_| RUIM)?;
        if bloco.is_empty() {
            return Err(RUIM);
        }
        let n = bloco
            .iter()
            .position(|&b| b == b'\n')
            .map_or(bloco.len(), |i| i + 1);
        if cab.len() + n > 16384 {
            return Err(RUIM);
        }
        cab.extend_from_slice(&bloco[..n]);
        entrada.consume(n);
    }
    let mut linhas = std::str::from_utf8(&cab).map_err(|_| RUIM)?.lines();
    let mut primeira = linhas.next().ok_or(RUIM)?.split_whitespace();
    let metodo = primeira.next().ok_or(RUIM)?;
    let alvo = primeira.next().ok_or(RUIM)?;
    let (rota, query) = alvo.split_once('?').ok_or("403 Forbidden")?;
    if query != format!("t={token}") && !(rota == "/" && query == format!("sync={token}")) {
        return Err("403 Forbidden");
    }
    match (metodo, rota) {
        ("OPTIONS", "/caderno" | "/respostas") => return Err("204 No Content"),
        ("GET", "/caderno" | "/") => return Ok(None),
        ("POST", "/respostas") => {}
        _ => return Err("404 Not Found"),
    }
    let mut tamanho = None;
    for linha in linhas.take_while(|l| !l.is_empty()) {
        let (nome, valor) = linha.split_once(':').ok_or(RUIM)?;
        if nome.eq_ignore_ascii_case("transfer-encoding") {
            return Err(RUIM);
        }
        if nome.eq_ignore_ascii_case("content-length") {
            if tamanho.is_some() {
                return Err(RUIM);
            }
            tamanho = Some(valor.trim().parse::<usize>().map_err(|_| RUIM)?);
        }
    }
    let n = tamanho.ok_or("411 Length Required")?;
    if n > MAX {
        return Err("413 Payload Too Large");
    }
    let mut dados = vec![0; n];
    let mut pos = 0;
    while pos < n {
        if Instant::now() >= prazo || !matches!(rx.try_recv(), Err(mpsc::TryRecvError::Empty)) {
            return Err(RUIM);
        }
        let lidos = entrada.read(&mut dados[pos..]).map_err(|_| RUIM)?;
        if lidos == 0 {
            return Err(RUIM);
        }
        pos += lidos;
    }
    serde_json::from_slice(&dados).map(Some).map_err(|_| RUIM)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};

    #[test]
    fn cancelar_troca() {
        let troca = Troca::default();
        let info = troca
            .iniciar(Ipv4Addr::LOCALHOST, "{}".into(), |_| true)
            .unwrap();
        troca.parar();
        assert!(TcpStream::connect(info.api_url.trim_start_matches("http://")).is_err());
    }

    #[test]
    fn troca_unica() {
        let (tx, rx) = std::sync::mpsc::channel();
        let troca = Troca::default();
        let info = troca
            .iniciar("127.0.0.1".parse().unwrap(), "{}".into(), move |v| {
                tx.send(v).is_ok()
            })
            .unwrap();
        assert_eq!(info.token.len(), 32);
        let addr = info.api_url.trim_start_matches("http://");
        let pedir = |metodo: &str, rota: &str, token: &str, n: usize, corpo: &str| {
            let mut s = std::net::TcpStream::connect(addr).unwrap();
            write!(
                s,
                "{metodo} /{rota}?t={token} HTTP/1.1\r\nContent-Length: {n}\r\n\r\n{corpo}"
            )
            .unwrap();
            let mut r = String::new();
            s.read_to_string(&mut r).unwrap();
            r
        };
        let t = &info.token;
        assert!(pedir("GET", "caderno", "erro", 0, "").starts_with("HTTP/1.1 403"));
        let r = pedir("GET", "caderno", t, 0, "");
        assert!(
            r.starts_with("HTTP/1.1 200")
                && r.ends_with("{}")
                && r.contains("Access-Control-Allow-Origin: *")
        );
        assert!(pedir("OPTIONS", "respostas", t, 0, "").starts_with("HTTP/1.1 204"));
        assert!(pedir("POST", "respostas", t, 4194305, "").starts_with("HTTP/1.1 413"));
        assert!(pedir("POST", "respostas", t, 1, "{").starts_with("HTTP/1.1 400"));
        assert!(pedir("POST", "respostas", t, 2, "[]").starts_with("HTTP/1.1 200"));
        assert_eq!(
            rx.recv_timeout(std::time::Duration::from_secs(1)).unwrap(),
            serde_json::json!([])
        );
        assert!(std::net::TcpStream::connect(addr).is_err());
    }
}
