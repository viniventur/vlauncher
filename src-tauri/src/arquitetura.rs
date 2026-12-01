//! O mapa da arquitetura de um projeto: o docs/arquitetura.json da pasta do app (só ele, até 1 MB), o
//! que o git diz dele (para o aviso de mapa velho) e os contêineres do docker compose (para o estado ao
//! vivo). O Rust não interpreta o mapa: quem o confere e desenha é a interface (src/lib/arquitetura).

use crate::sistema::{comando, matar_arvore};
use serde::Serialize;
use std::collections::BTreeSet;
use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, UNIX_EPOCH};

/// O mapa, relativo à pasta do app: o único arquivo que o vlauncher lê dela.
const ARQUIVO: &str = "docs/arquitetura.json";
const TAMANHO_MAXIMO: u64 = 1024 * 1024;
/// Quanto o `docker ps` pode demorar: com o Docker Desktop subindo, ele fica pendurado.
const LIMITE_DO_DOCKER: Duration = Duration::from_secs(3);
/// Quanto cada `git` da situação do mapa pode demorar: num disco de rede, num repositório enorme ou com
/// o índice travado, ele fica pendurado, e a pergunta do canvas também.
const LIMITE_DO_GIT: Duration = Duration::from_secs(5);
/// A pasta e o serviço do compose, o estado e o status ("Up 2 hours (healthy)"), separados por `|`.
const FORMATO_DO_DOCKER: &str =
    r#"{{.Label "com.docker.compose.project.working_dir"}}|{{.Label "com.docker.compose.service"}}|{{.State}}|{{.Status}}"#;

/// A leitura do mapa. A interface pergunta de 2 em 2 s, com a data da última leitura: sem mudança, não
/// leva o texto de novo.
#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "estado", rename_all = "camelCase")]
pub enum Leitura {
    Ausente,
    PastaSumiu,
    Igual,
    /// `modificado`: a data de modificação, em milissegundos desde 1970.
    Lido { texto: String, modificado: u64 },
}

/// O que o git diz do mapa: a base (o último commit que mexeu nele), se ele está sendo editado e os
/// arquivos de infraestrutura que mudaram depois da base.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SituacaoDoMapa {
    pub commit: Option<String>,
    /// A data do commit da base, em segundos.
    pub data: Option<i64>,
    pub editando: bool,
    pub mudaram: Vec<String>,
}

/// Um contêiner do docker compose: a pasta do projeto, o serviço, o estado e o healthcheck.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Conteiner {
    pub pasta: String,
    pub servico: String,
    /// running, exited, restarting...
    pub estado: String,
    /// healthy, unhealthy ou starting; sem healthcheck, nenhum.
    pub saude: Option<String>,
}

/// O docs/arquitetura.json da pasta. Nada que vem de fora entra no caminho além da pasta.
fn ler(pasta: &Path, conhecido: Option<u64>) -> Result<Leitura, String> {
    if !pasta.is_dir() {
        return Ok(Leitura::PastaSumiu);
    }
    let caminho = pasta.join("docs").join("arquitetura.json");
    let dados = match fs::metadata(&caminho) {
        Ok(dados) if dados.is_file() => dados,
        Ok(_) => return Ok(Leitura::Ausente),
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Leitura::Ausente),
        Err(e) => return Err(format!("Não consegui ler o {ARQUIVO}: {e}")),
    };
    let modificado = dados
        .modified()
        .ok()
        .and_then(|data| data.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .ok_or_else(|| format!("Não consegui ler a data do {ARQUIVO}."))?;
    if conhecido == Some(modificado) {
        return Ok(Leitura::Igual);
    }
    let grande = || format!("O {ARQUIVO} passa de 1 MB.");
    if dados.len() > TAMANHO_MAXIMO {
        return Err(grande());
    }
    // Lido com o limite também: o arquivo pode ter crescido desde a olhada acima.
    let mut bytes = Vec::new();
    File::open(&caminho)
        .and_then(|arquivo| arquivo.take(TAMANHO_MAXIMO + 1).read_to_end(&mut bytes))
        .map_err(|e| format!("Não consegui ler o {ARQUIVO}: {e}"))?;
    if bytes.len() as u64 > TAMANHO_MAXIMO {
        return Err(grande());
    }
    let mut texto = String::from_utf8(bytes).map_err(|_| format!("O {ARQUIVO} não está em UTF-8."))?;
    // O BOM que um editor do Windows põe no começo: o JSON.parse não o aceita.
    if texto.starts_with('\u{feff}') {
        texto.remove(0);
    }
    Ok(Leitura::Lido { texto, modificado })
}

#[tauri::command]
pub async fn ler_mapa(pasta: String, conhecido: Option<u64>) -> Result<Leitura, String> {
    tauri::async_runtime::spawn_blocking(move || ler(Path::new(&pasta), conhecido)).await.map_err(|e| e.to_string())?
}

/// Um arquivo que mexe na arquitetura (o compose, os Dockerfile, o proxy, o deploy), pelo caminho que o
/// git dá, sem diferenciar maiúsculas. Os manifestos de dependências ficam de fora: mudam demais, e o
/// aviso viraria ruído.
fn eh_infra(caminho: &str) -> bool {
    let caminho = caminho.replace('\\', "/").to_lowercase();
    let nome = caminho.rsplit('/').next().unwrap_or_default();
    let yaml = nome.ends_with(".yml") || nome.ends_with(".yaml");
    ((nome.starts_with("docker-compose") || nome.starts_with("compose")) && yaml)
        || nome.starts_with("dockerfile")
        || nome.ends_with(".dockerfile")
        // O nginx no caminho todo: a configuração costuma morar numa pasta nginx/ (nginx/default.conf).
        || (caminho.contains("nginx") && nome.contains(".conf"))
        || nome.starts_with("caddyfile")
        || nome == ".env.example"
        || nome.ends_with(".tf")
        || ["fly.toml", "vercel.json", "netlify.toml", "render.yaml", "procfile"].contains(&nome)
        || format!("/{caminho}").contains("/.github/workflows/")
}

/// O caminho de uma linha do `git status --porcelain` ("XY caminho"; no renomeado, "XY antes -> depois",
/// e vale o de depois), sem as aspas que o git põe em volta de um caminho com espaço.
fn caminho_do_status(linha: &str) -> Option<&str> {
    let resto = linha.get(3..)?;
    let caminho = resto.rsplit_once(" -> ").map_or(resto, |(_, depois)| depois);
    Some(caminho.strip_prefix('"').and_then(|c| c.strip_suffix('"')).unwrap_or(caminho))
}

/// Um `git` na pasta, sem as travas opcionais: o `git status` atualiza o índice de passagem e, para isso,
/// cria o `.git/index.lock`; encerrado no limite, ele deixaria a trava, e o próximo commit do usuário
/// falharia. O GIT_OPTIONAL_LOCKS=0 é o que o VS Code põe no git de fundo dele.
fn comando_do_git(pasta: &str, args: &[&str]) -> Command {
    let mut git = comando("git");
    git.env("GIT_OPTIONAL_LOCKS", "0").arg("-C").arg(pasta).args(args);
    git
}

/// Um `git` na pasta, com o limite. None: ele não rodou ou não terminou no limite (e foi encerrado);
/// senão, a saída, se ele terminou bem, ou `Err` se ele falhou.
fn git_com_limite(pasta: &str, args: &[&str], limite: Duration) -> Option<Result<String, ()>> {
    terminar_com_limite(comando_do_git(pasta, args), limite).map(|(sucesso, saida)| if sucesso { Ok(saida) } else { Err(()) })
}

/// O que o git da pasta diz do mapa, com cada `git` no limite. None, sem aviso: a pasta não está num
/// repositório, ou um `git` falhou ou não terminou a tempo.
fn situacao(pasta: &str, limite: Duration) -> Option<SituacaoDoMapa> {
    let git = |args: &[&str]| git_com_limite(pasta, args, limite);
    git(&["rev-parse", "--git-dir"])?.ok()?;
    // Num repositório ainda sem commit, o log falha: aí também não há base.
    let log = git(&["log", "-1", "--format=%h%x09%ct", "--", ARQUIVO])?.unwrap_or_default();
    let (commit, data) = match log.lines().find_map(|linha| linha.split_once('\t')) {
        Some((hash, quando)) => (Some(hash.to_string()), quando.trim().parse().ok()),
        None => (None, None),
    };
    // Com mudança ainda sem commit (ou ainda fora do git), o mapa está sendo editado.
    let editando = !git(&["status", "--porcelain", "--", ARQUIVO])?.ok()?.trim().is_empty();
    let mut mudaram = BTreeSet::new();
    if let (Some(base), false) = (&commit, editando) {
        // O core.quotePath desligado deixa os acentos como estão, em vez dos códigos em octal. O
        // --untracked-files=all lista cada arquivo de uma pasta nova (infra/main.tf, e não só infra/).
        let commits = git(&["-c", "core.quotePath=false", "diff", "--name-only", base, "HEAD"])?.ok()?;
        let sem_commit = git(&["-c", "core.quotePath=false", "status", "--porcelain", "--untracked-files=all"])?.ok()?;
        let caminhos = commits.lines().map(str::trim).chain(sem_commit.lines().filter_map(caminho_do_status));
        mudaram.extend(caminhos.filter(|c| eh_infra(c)).map(String::from));
    }
    Some(SituacaoDoMapa { commit, data, editando, mudaram: mudaram.into_iter().collect() })
}

#[tauri::command]
pub async fn situacao_do_mapa(pasta: String) -> Result<Option<SituacaoDoMapa>, String> {
    tauri::async_runtime::spawn_blocking(move || situacao(&pasta, LIMITE_DO_GIT)).await.map_err(|e| e.to_string())
}

/// As linhas do `docker ps` no FORMATO_DO_DOCKER. Fica de fora a linha sem a pasta ou sem o serviço.
fn ler_conteineres(saida: &str) -> Vec<Conteiner> {
    saida
        .lines()
        .filter_map(|linha| {
            let mut partes = linha.splitn(4, '|');
            let (pasta, servico, estado, status) = (partes.next()?, partes.next()?, partes.next()?, partes.next()?);
            if pasta.is_empty() || servico.is_empty() {
                return None;
            }
            Some(Conteiner { pasta: pasta.into(), servico: servico.into(), estado: estado.into(), saude: saude(status) })
        })
        .collect()
}

/// O healthcheck, pelo status: "Up 2 hours (healthy)", "Up 4 seconds (health: starting)".
fn saude(status: &str) -> Option<String> {
    [("(healthy)", "healthy"), ("(unhealthy)", "unhealthy"), ("(health: starting)", "starting")]
        .into_iter()
        .find(|(marca, _)| status.contains(marca))
        .map(|(_, saude)| saude.to_string())
}

/// Roda o programa e devolve se ele terminou bem (código 0) e o que ele escreveu, se ele terminar dentro
/// do limite; esgotado o limite, ele e o que ele abriu são encerrados, e a resposta é None (como quando
/// ele nem roda). Outra thread lê a saída até o fim (que só chega quando o programa termina), e esta
/// espera por ela com prazo, ainda dona do processo.
fn terminar_com_limite(mut programa: Command, limite: Duration) -> Option<(bool, String)> {
    let mut filho = programa.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;
    let mut saida = filho.stdout.take()?;
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = saida.read_to_end(&mut bytes);
        let _ = tx.send(bytes);
    });
    match rx.recv_timeout(limite) {
        Ok(bytes) => Some((filho.wait().ok()?.success(), String::from_utf8_lossy(&bytes).into_owned())),
        Err(_) => {
            // A árvore inteira: um filho que herdou a saída (o com.docker.cli.exe que o docker.exe
            // abre) seguraria o pipe. O processo ainda não foi esperado, então o PID ainda é dele.
            matar_arvore(filho.id());
            let _ = filho.kill();
            let _ = filho.wait();
            None
        }
    }
}

/// O que o programa escreveu, se ele terminar bem (código 0) dentro do limite.
fn rodar_com_limite(programa: Command, limite: Duration) -> Option<String> {
    terminar_com_limite(programa, limite).and_then(|(sucesso, saida)| sucesso.then_some(saida))
}

/// O `docker ps` dos contêineres do docker compose, parados também. Os do `docker compose run` (o oneoff,
/// um comando avulso que sobe e sai) ficam de fora: não são o serviço no ar. Os filtros de etiqueta se
/// somam, e o filtro do oneoff é o que o próprio compose usa.
const ARGUMENTOS_DO_DOCKER: [&str; 8] = [
    "ps",
    "-a",
    "--filter",
    "label=com.docker.compose.project",
    "--filter",
    "label=com.docker.compose.oneoff=False",
    "--format",
    FORMATO_DO_DOCKER,
];

/// Os contêineres do docker compose da máquina, parados também (uma pergunta serve a todos os apps).
/// None: o Docker fora do ar, sem o Docker, ou sem resposta no limite.
fn perguntar_ao_docker() -> Option<Vec<Conteiner>> {
    let mut docker = comando("docker");
    docker.args(ARGUMENTOS_DO_DOCKER);
    rodar_com_limite(docker, LIMITE_DO_DOCKER).map(|saida| ler_conteineres(&saida))
}

#[tauri::command]
pub async fn conteineres() -> Result<Option<Vec<Conteiner>>, String> {
    tauri::async_runtime::spawn_blocking(perguntar_ao_docker).await.map_err(|e| e.to_string())
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::git::git;
    use std::os::windows::process::CommandExt;
    use std::path::PathBuf;
    use std::time::Instant;

    /// Uma pasta temporária só deste teste, vazia.
    fn pasta_temporaria(nome: &str) -> PathBuf {
        let pasta = std::env::temp_dir().join(format!("vlauncher-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).unwrap();
        pasta
    }

    #[test]
    fn le_o_mapa_da_pasta() {
        let raiz = pasta_temporaria("mapa");
        assert_eq!(ler(&raiz.join("sumiu"), None), Ok(Leitura::PastaSumiu));
        assert_eq!(ler(&raiz, None), Ok(Leitura::Ausente));

        // Uma pasta com o nome do mapa não é o mapa.
        let arquivo = raiz.join("docs").join("arquitetura.json");
        fs::create_dir_all(&arquivo).unwrap();
        assert_eq!(ler(&raiz, None), Ok(Leitura::Ausente));
        fs::remove_dir(&arquivo).unwrap();

        fs::write(&arquivo, "{ \"versao\": 1 }").unwrap();
        let data = fs::metadata(&arquivo).unwrap().modified().unwrap().duration_since(UNIX_EPOCH).unwrap().as_millis() as u64;
        assert_eq!(ler(&raiz, None), Ok(Leitura::Lido { texto: "{ \"versao\": 1 }".into(), modificado: data }));
        assert_eq!(ler(&raiz, Some(data)), Ok(Leitura::Igual));
        assert!(matches!(ler(&raiz, Some(data - 1)), Ok(Leitura::Lido { .. })));

        // O BOM de um editor do Windows não chega ao JSON.parse.
        fs::write(&arquivo, "\u{feff}{}").unwrap();
        assert!(matches!(ler(&raiz, None), Ok(Leitura::Lido { texto, .. }) if texto == "{}"));

        // O UTF-16 que o `>` do Windows PowerShell grava.
        fs::write(&arquivo, [0xff, 0xfe, b'{', 0, b'}', 0]).unwrap();
        assert_eq!(ler(&raiz, None), Err("O docs/arquitetura.json não está em UTF-8.".to_string()));

        // 1 MB cabe; um byte a mais, não.
        fs::write(&arquivo, vec![b' '; 1024 * 1024]).unwrap();
        assert!(matches!(ler(&raiz, None), Ok(Leitura::Lido { .. })));
        fs::write(&arquivo, vec![b' '; 1024 * 1024 + 1]).unwrap();
        assert_eq!(ler(&raiz, None), Err("O docs/arquitetura.json passa de 1 MB.".to_string()));
        let _ = fs::remove_dir_all(&raiz);
    }

    #[test]
    fn devolve_o_formato_de_src_lib_tipos() {
        let json = |valor| serde_json::to_value(valor).unwrap();
        assert_eq!(json(Leitura::PastaSumiu), serde_json::json!({ "estado": "pastaSumiu" }));
        assert_eq!(
            json(Leitura::Lido { texto: "{}".into(), modificado: 5 }),
            serde_json::json!({ "estado": "lido", "texto": "{}", "modificado": 5 })
        );
        let conteiner = Conteiner { pasta: "D:\\loja".into(), servico: "db".into(), estado: "running".into(), saude: None };
        assert_eq!(
            serde_json::to_value(conteiner).unwrap(),
            serde_json::json!({ "pasta": "D:\\loja", "servico": "db", "estado": "running", "saude": null })
        );
        let situacao = SituacaoDoMapa { commit: None, data: None, editando: true, mudaram: vec![] };
        assert_eq!(
            serde_json::to_value(situacao).unwrap(),
            serde_json::json!({ "commit": null, "data": null, "editando": true, "mudaram": [] })
        );
    }

    #[test]
    fn reconhece_os_arquivos_de_infraestrutura() {
        for sim in [
            "docker-compose.yml",
            "infra/docker-compose.prod.yaml",
            "compose.yaml",
            "COMPOSE.override.YML",
            "Dockerfile",
            "api/Dockerfile.dev",
            "docker/web.dockerfile",
            "nginx.conf",
            "frontend/Nginx.conf.template",
            "deploy/site-nginx.conf",
            "nginx/default.conf",
            "nginx/conf.d/app.conf",
            "nginx/templates/default.conf.template",
            "Caddyfile",
            "caddy/caddyfile.prod",
            ".env.example",
            "api/.ENV.EXAMPLE",
            "infra/main.tf",
            "fly.toml",
            "vercel.json",
            "netlify.toml",
            "render.yaml",
            "Procfile",
            ".github/workflows/ci.yml",
            "apps/web/.github/workflows/deploy.yaml",
        ] {
            assert!(eh_infra(sim), "{sim}");
        }
        for nao in [
            "package.json",
            "src/compose.ts",
            "docker-compose.md",
            ".env",
            ".env.local",
            "docs/arquitetura.json",
            "src/default.conf",
            "nginx/README.md",
            ".github/dependabot.yml",
            "README.md",
        ] {
            assert!(!eh_infra(nao), "{nao}");
        }
    }

    #[test]
    fn a_situacao_do_mapa_pelo_git() {
        let raiz = pasta_temporaria("situacao");
        let pasta = raiz.to_string_lossy().into_owned();
        let rodar = |args: &[&str]| git(&pasta, args).unwrap();
        let escrever = |caminho: &str, texto: &str| {
            let arquivo = raiz.join(caminho);
            fs::create_dir_all(arquivo.parent().unwrap()).unwrap();
            fs::write(arquivo, texto).unwrap();
        };
        let commit = |mensagem: &str| {
            rodar(&["add", "-A"]);
            rodar(&["-c", "user.name=Teste", "-c", "user.email=teste@exemplo.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-m", mensagem]);
        };
        let sem_aviso = |commit: Option<String>, data: Option<i64>, editando: bool| SituacaoDoMapa { commit, data, editando, mudaram: vec![] };

        rodar(&["init", "-q"]);
        escrever("README.md", "loja");
        escrever("infra local/compose.yaml", "services: {}");
        commit("o começo");
        // Sem o mapa no histórico, não há base.
        assert_eq!(situacao(&pasta, LIMITE_DO_GIT), Some(sem_aviso(None, None, false)));
        // O mapa novo, ainda fora do git, está sendo editado.
        escrever("docs/arquitetura.json", "{}");
        assert_eq!(situacao(&pasta, LIMITE_DO_GIT), Some(sem_aviso(None, None, true)));

        commit("o mapa");
        let base = rodar(&["log", "-1", "--format=%h"]).trim().to_string();
        let data: i64 = rodar(&["log", "-1", "--format=%ct"]).trim().parse().unwrap();
        assert_eq!(situacao(&pasta, LIMITE_DO_GIT), Some(sem_aviso(Some(base.clone()), Some(data), false)));

        // Depois da base: o compose num commit, o código (que não conta), o compose da pasta com espaço
        // mexido e renomeado sem commit, e um Dockerfile numa pasta nova, ainda fora do git.
        escrever("docker-compose.yml", "services: {}");
        escrever("src/app.ts", "export {}");
        commit("o compose");
        escrever("infra local/compose.yaml", "services: { db: {} }");
        rodar(&["mv", "infra local/compose.yaml", "infra local/compose.prod.yaml"]);
        escrever("docker/Dockerfile", "FROM node");
        let s = situacao(&pasta, LIMITE_DO_GIT).unwrap();
        assert_eq!((s.commit.as_deref(), s.data, s.editando), (Some(base.as_str()), Some(data), false));
        assert_eq!(s.mudaram, ["docker-compose.yml", "docker/Dockerfile", "infra local/compose.prod.yaml"]);

        // Com o mapa sendo editado, o aviso espera.
        escrever("docs/arquitetura.json", "{ \"versao\": 1 }");
        assert_eq!(situacao(&pasta, LIMITE_DO_GIT), Some(sem_aviso(Some(base), Some(data), true)));

        // O git que não termina no limite (aqui, nenhum termina em zero segundo): sem situação, sem aviso.
        assert_eq!(situacao(&pasta, Duration::ZERO), None);
        let _ = fs::remove_dir_all(&raiz);

        // Fora de um repositório (a pasta do Windows, como em git.rs).
        assert_eq!(situacao(&std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into()), LIMITE_DO_GIT), None);
    }

    #[test]
    fn o_git_da_situacao_nao_trava_o_indice() {
        let git = comando_do_git(r"D:\projetos\loja", &["status", "--porcelain"]);
        assert_eq!(git.get_program(), "git");
        assert_eq!(git.get_args().collect::<Vec<_>>(), ["-C", r"D:\projetos\loja", "status", "--porcelain"]);
        assert_eq!(
            git.get_envs().collect::<Vec<_>>(),
            [(std::ffi::OsStr::new("GIT_OPTIONAL_LOCKS"), Some(std::ffi::OsStr::new("0")))]
        );
    }

    #[test]
    fn le_os_conteineres_do_docker() {
        let saida = "D:\\projetos\\loja|db|running|Up 2 hours (healthy)\r\n\
                     D:\\projetos\\loja|redis|running|Up 2 hours\n\
                     \n\
                     D:\\projetos\\loja|fila|running|Up 4 seconds (health: starting)\n\
                     D:\\projetos\\loja|api|running|Up 1 minute (unhealthy)\n\
                     D:\\projetos\\loja|worker|exited|Exited (1) 3 minutes ago\n\
                     |solto|running|Up 1 hour\n\
                     D:\\projetos\\loja||running|Up 1 hour\n\
                     uma linha sem separador\n";
        let c = |servico: &str, estado: &str, saude: Option<&str>| Conteiner {
            pasta: "D:\\projetos\\loja".into(),
            servico: servico.into(),
            estado: estado.into(),
            saude: saude.map(String::from),
        };
        assert_eq!(
            ler_conteineres(saida),
            [
                c("db", "running", Some("healthy")),
                c("redis", "running", None),
                c("fila", "running", Some("starting")),
                c("api", "running", Some("unhealthy")),
                c("worker", "exited", None),
            ]
        );
        assert_eq!(ler_conteineres(""), []);
    }

    #[test]
    fn desiste_do_programa_que_demora() {
        let mut eco = comando("cmd");
        eco.args(["/D", "/C", "echo pronto"]);
        assert_eq!(rodar_com_limite(eco, Duration::from_secs(5)).as_deref().map(str::trim), Some("pronto"));

        let falha = || {
            let mut falha = comando("cmd");
            falha.args(["/D", "/C", "exit 3"]);
            falha
        };
        assert_eq!(rodar_com_limite(falha(), Duration::from_secs(5)), None);
        // O terminar_com_limite diz que ele terminou, e mal.
        assert_eq!(terminar_com_limite(falha(), Duration::from_secs(5)), Some((false, String::new())));
        assert_eq!(rodar_com_limite(comando("programa-que-nao-existe-em-lugar-nenhum"), Duration::from_secs(5)), None);

        // O ping demora uns 30 s: no limite, ele é encerrado.
        let mut lento = comando("ping");
        lento.args(["-n", "30", "127.0.0.1"]);
        let inicio = Instant::now();
        assert_eq!(rodar_com_limite(lento, Duration::from_millis(300)), None);
        assert!(inicio.elapsed() < Duration::from_secs(5));
    }

    #[test]
    fn no_limite_encerra_tambem_o_que_o_programa_abriu() {
        // Um cmd abre outro, que herda a saída (como o docker.exe que chama o com.docker.cli.exe). Se
        // sobrevivesse ao limite, o de dentro gravaria a marca depois de ~1 s.
        let pasta = pasta_temporaria("arvore");
        let mut embrulho = comando("cmd");
        embrulho
            .current_dir(&pasta)
            .raw_arg("/D /S /C \"cmd /D /S /C \"ping -n 2 127.0.0.1 >nul & echo vivo>marca.txt\"\"");
        assert_eq!(rodar_com_limite(embrulho, Duration::from_millis(300)), None);
        thread::sleep(Duration::from_secs(2));
        assert!(!pasta.join("marca.txt").exists());
        let _ = fs::remove_dir_all(&pasta);
    }
}
