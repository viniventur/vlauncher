//! O que o launcher pede ao Windows: rodar um programa sem piscar janela de console, abrir pastas,
//! o VS Code, o Windows Terminal e o navegador.

use std::ffi::OsStr;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

/// Processo sem janela de console (sem isso, cada git ou taskkill pisca um cmd na tela).
pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;
/// Grupo de processos próprio: o Ctrl+C de um app não chega aos outros.
pub const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;

/// Com ela, o cmd não procura o programa na pasta atual antes do PATH: um `code.cmd` ou um `pwsh.exe` plantado
/// na pasta de um repositório não é o escolhido. A reserva do terminal fica sem ela (ver o cmd_do_terminal).
const SEM_A_PASTA_ATUAL: &str = "NoDefaultCurrentDirectoryInExePath";

/// Um `Command` que não abre janela de console.
pub fn comando(programa: impl AsRef<OsStr>) -> Command {
    let mut c = Command::new(programa);
    c.creation_flags(CREATE_NO_WINDOW);
    c
}

/// As variáveis de ambiente como `set "CHAVE=valor" && ` para a frente de um comando do cmd.
fn prefixo_env(env: &[(String, String)]) -> String {
    env.iter()
        .filter(|(k, _)| !k.trim().is_empty())
        .map(|(k, v)| format!("set \"{}={}\" && ", k.trim(), v))
        .collect()
}

#[tauri::command]
pub fn abrir_url(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("Só abro endereços http e https.".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn abrir_pasta(app: AppHandle, pasta: String) -> Result<(), String> {
    app.opener().open_path(pasta, None::<&str>).map_err(|e| e.to_string())
}

/// Abre o Explorer na pasta do arquivo, com ele selecionado.
#[tauri::command]
pub fn mostrar_no_explorer(caminho: String) -> Result<(), String> {
    if caminho.contains('"') || !std::path::Path::new(&caminho).is_file() {
        return Err(format!("O arquivo {caminho} não existe mais."));
    }
    // O /select, precisa do caminho entre aspas colado na vírgula: daí o raw_arg.
    Command::new("explorer.exe")
        .raw_arg(format!("/select,\"{caminho}\""))
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Não consegui abrir o Explorer: {e}"))
}

/// O que o cmd lê numa linha de comando: o `&|<>^`, que juntam ou desviam comandos, as aspas, que fechariam o
/// caminho, o `%` e o `!`, que ele expande, e a quebra de linha, que termina o comando.
const ESPECIAIS_DO_CMD: &[char] = &['"', '%', '!', '&', '|', '<', '>', '^', '\r', '\n'];

/// Como abrir o VS Code no alvo (uma pasta ou um arquivo). O `code` do PATH é o `code.cmd`, que só roda pelo cmd.
/// Achado, ele roda direto, com o alvo como um argumento só: o Rust escapa os argumentos de um `.cmd` para o cmd
/// que o roda, ou recusa com erro o que não dá para escapar (seguro a partir da 1.81, que fechou a CVE-2024-43402;
/// a 1.77.2 só tinha a primeira parte). Sem ele, sobra o `cmd /C code`, em que o alvo vira texto da linha do cmd:
/// aí o caminho com um caractere que o cmd lê é recusado (uma pasta `src&calc` no docs/arquitetura.json de um
/// repositório de fora rodaria o `calc`), e o cmd não procura o `code` na pasta atual.
fn comando_do_vscode(alvo: &str, code_cmd: Option<&Path>) -> Result<Command, String> {
    if let Some(code_cmd) = code_cmd {
        let mut code = comando(code_cmd);
        code.arg(alvo);
        return Ok(code);
    }
    if alvo.contains(ESPECIAIS_DO_CMD) {
        return Err(format!(
            "Não abro {alvo} no VS Code: o caminho tem um caractere que o cmd leria como comando (as aspas ou um de %!&|<>^), e o code.cmd não está no PATH."
        ));
    }
    let mut cmd = comando("cmd");
    cmd.env(SEM_A_PASTA_ATUAL, "1").args(["/D", "/C", "code"]).arg(alvo);
    Ok(cmd)
}

/// Abre o VS Code numa pasta ou num arquivo que existe, pelo caminho completo (um caminho relativo, ou que
/// começasse com `-`, chegaria ao VS Code como uma opção).
fn abrir_no_vscode(pasta: &str) -> Result<(), String> {
    let alvo = Path::new(pasta);
    if !alvo.is_absolute() {
        return Err(format!("Não abro {pasta} no VS Code: não é um caminho completo."));
    }
    if !alvo.exists() {
        return Err(format!("{pasta} não existe."));
    }
    comando_do_vscode(pasta, achar_no_path("code.cmd").as_deref())?
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Não consegui abrir o VS Code: {e}"))
}

/// Fora da thread da janela: o `exists()` numa pasta de rede fora do ar e a busca no PATH podem demorar.
#[tauri::command]
pub async fn abrir_vscode(pasta: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || abrir_no_vscode(&pasta)).await.map_err(|e| e.to_string())?
}

/// Abre o Windows Terminal na pasta, rodando o comando se vier um (e deixando o terminal aberto
/// depois). Sem o Windows Terminal, cai para uma janela do cmd.
#[tauri::command]
pub fn abrir_terminal(pasta: String, comando_inicial: Option<String>, env: Option<Vec<(String, String)>>) -> Result<(), String> {
    let env = env.unwrap_or_default();
    let linha = comando_inicial
        .filter(|c| !c.trim().is_empty())
        .map(|c| format!("{}{}", prefixo_env(&env), c));

    let mut wt = comando("wt.exe");
    wt.args(["-d", &pasta]);
    if let Some(linha) = &linha {
        wt.args(["cmd", "/K", linha]);
    }
    if wt.spawn().is_ok() {
        return Ok(());
    }

    cmd_do_terminal(&pasta, linha.as_deref()).spawn().map(|_| ()).map_err(|e| format!("Não consegui abrir o terminal: {e}"))
}

/// A janela do cmd na pasta, sem o Windows Terminal. Sem o NoDefaultCurrentDirectoryInExePath, de propósito: a
/// linha é a do próprio app, na pasta dele, e achar um script ali (o `start.cmd`) é o certo, como no app que roda
/// pelo launcher. E o cmd de fora também lê a linha (um `&&` dela é dele), então a variável valeria para ela. O
/// `start ""` precisa chegar ao cmd com as aspas como estão: daí o raw_arg.
fn cmd_do_terminal(pasta: &str, linha: Option<&str>) -> Command {
    let mut cmd = Command::new("cmd");
    cmd.current_dir(pasta).raw_arg(match linha {
        Some(linha) => format!("/C start \"\" cmd /K {linha}"),
        None => "/C start \"\" cmd".into(),
    });
    cmd
}

/// O comando de uma conta do Claude Code (`claude`, `claude --continue`, uma função do perfil do
/// PowerShell...). Só letras, números, espaço e `-_.=`: ele vai para a linha do PowerShell, e um
/// `;` ou um `&` ali rodaria outra coisa junto.
pub fn comando_do_claude(comando: &str) -> Result<&str, String> {
    let comando = comando.trim();
    let valido = !comando.is_empty()
        && comando.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '-' | '_' | '.' | '='));
    if valido {
        Ok(comando)
    } else {
        Err(format!("Comando do Claude Code inválido: \"{comando}\". Use só letras, números, espaço e -_.="))
    }
}

/// O pedido ao Claude Code (gerar, atualizar ou corrigir o mapa da arquitetura), limpo para a linha do
/// PowerShell: só letras e números (com acento), espaço e `.,:()/-_'?`. O resto vira espaço (o `;`
/// separa os comandos do Windows Terminal; as aspas, também as curvas, que o PowerShell lê como retas,
/// fechariam o texto; `&|<>^%` o cmd leria num `claude.cmd`, e o `!` também, com a DelayedExpansion
/// ligada), e os espaços seguidos viram um.
fn pedido_seguro(pedido: &str) -> String {
    pedido
        .chars()
        .map(|c| if c.is_alphanumeric() || " .,:()/-_'?".contains(c) { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// A linha do PowerShell: o comando da conta e, se houver pedido, ele entre aspas simples (com a `'`
/// dobrada), que o `claude` recebe como a primeira mensagem da sessão.
fn linha_do_claude(comando: &str, pedido: Option<&str>) -> Result<String, String> {
    let comando = comando_do_claude(comando)?;
    let pedido = pedido.map(pedido_seguro).unwrap_or_default();
    if pedido.is_empty() {
        Ok(comando.to_string())
    } else {
        Ok(format!("{comando} '{}'", pedido.replace('\'', "''")))
    }
}

/// O caminho completo do programa, na primeira pasta do PATH que o tem.
fn achar_no_path(programa: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path).map(|pasta| pasta.join(programa)).find(|caminho| caminho.is_absolute() && caminho.is_file())
}

fn no_path(programa: &str) -> bool {
    achar_no_path(programa).is_some()
}

/// O Claude Code na pasta, com o comando da conta escolhida. Abre o PowerShell (que carrega o perfil)
/// e não o cmd: quem tem mais de uma conta costuma escolhê-la por uma função do perfil, que muda a
/// CLAUDE_CONFIG_DIR antes de chamar o `claude`. Com um pedido, a sessão já começa com ele (a função
/// do perfil precisa repassar os argumentos, com `@args`).
#[tauri::command]
pub fn abrir_claude(pasta: String, comando: String, pedido: Option<String>) -> Result<(), String> {
    let linha = linha_do_claude(&comando, pedido.as_deref())?;
    let shell = if no_path("pwsh.exe") { "pwsh.exe" } else { "powershell.exe" };

    let mut wt = self::comando("wt.exe");
    wt.args(["-d", &pasta, shell, "-NoExit", "-Command", &linha]);
    if wt.spawn().is_ok() {
        return Ok(());
    }

    cmd_do_claude(&pasta, shell, &linha).spawn().map(|_| ()).map_err(|e| format!("Não consegui abrir o Claude Code: {e}"))
}

/// O PowerShell na pasta pelo cmd, sem o Windows Terminal. O /V:OFF desliga a DelayedExpansion que o registro possa
/// ter ligado (o cmd não lê nada do pedido), e o `start` não procura o shell na pasta (um `pwsh.exe` plantado ali).
fn cmd_do_claude(pasta: &str, shell: &str, linha: &str) -> Command {
    let mut cmd = Command::new("cmd");
    cmd.current_dir(pasta).env(SEM_A_PASTA_ATUAL, "1").raw_arg(format!("/V:OFF /C start \"\" {shell} -NoExit -Command {linha}"));
    cmd
}

/// O vl.exe ao lado do executável dado, se existir, com barras `/`.
fn vl_ao_lado(exe: &Path) -> Option<String> {
    let vl = exe.parent()?.join("vl.exe");
    vl.is_file().then(|| vl.to_string_lossy().replace('\\', "/"))
}

/// O `vl` instalado com o launcher, para o pedido ao Claude Code dizer como instalar a skill.
#[tauri::command]
pub fn caminho_do_vl() -> Option<String> {
    vl_ao_lado(&std::env::current_exe().ok()?)
}

/// Encerra um processo e todos os que ele abriu (o `npm run dev` abre node, que abre o vite...).
pub fn matar_arvore(pid: u32) {
    let _ = comando("taskkill").args(["/PID", &pid.to_string(), "/T", "/F"]).output();
}

/// O que o Claude Code põe nos processos que ele abre: as marcas da sessão (CLAUDECODE, CLAUDE_PID e as
/// CLAUDE_CODE_*: CLAUDE_CODE_CHILD_SESSION, CLAUDE_CODE_SESSION_ID, o token do canal dela...) e a
/// NoDefaultCurrentDirectoryInExePath, que impede o cmd de achar um `start.cmd` na pasta do app.
fn da_sessao_do_claude(nome: &str) -> bool {
    let nome = nome.to_ascii_uppercase();
    matches!(nome.as_str(), "CLAUDECODE" | "CLAUDE_PID" | "NODEFAULTCURRENTDIRECTORYINEXEPATH") || nome.starts_with("CLAUDE_CODE_")
}

/// Se a variável está nas do usuário ou nas do sistema, no registro (o que o Explorer passa a todo
/// programa aberto pelo menu Iniciar).
fn configurada_no_windows(nome: &str) -> bool {
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RRF_RT_ANY};
    let largo = |texto: &str| texto.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let valor = largo(nome);
    [
        (HKEY_CURRENT_USER, r"Environment"),
        (HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
    ]
    .into_iter()
    .any(|(raiz, chave)| {
        let chave = largo(chave);
        use std::ptr::null_mut;
        // SAFETY: a chave e o nome são UTF-16 terminados em zero e vivem até o fim da chamada; sem
        // buffer de saída, ela só diz se o valor existe.
        unsafe { RegGetValueW(raiz, chave.as_ptr(), valor.as_ptr(), RRF_RT_ANY, null_mut(), null_mut(), null_mut()) == 0 }
    })
}

/// Aberto pelo `vl` que um Claude Code rodou, o launcher herda as marcas daquela sessão e as passa a
/// tudo que abre: o Claude Code do botão se acha filho dela (e não salva a conversa, "Transcript saving
/// is off"), os apps levam o token do canal dela, e um app que roda um script da própria pasta não o
/// acha. Daí o launcher as esquece ao abrir. Ficam as que o usuário configurou no Windows (a
/// CLAUDE_CODE_GIT_BASH_PATH, por exemplo).
pub fn esquecer_a_sessao_do_claude() {
    let marcas: Vec<String> = std::env::vars_os()
        .filter_map(|(nome, _)| nome.into_string().ok())
        .filter(|nome| da_sessao_do_claude(nome) && !configurada_no_windows(nome))
        .collect();
    for nome in marcas {
        std::env::remove_var(nome);
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn aceita_so_comandos_simples_para_o_claude() {
        assert_eq!(comando_do_claude(" claude "), Ok("claude"));
        assert_eq!(comando_do_claude("claude-trabalho --continue"), Ok("claude-trabalho --continue"));
        for perigoso in ["claude; Remove-Item x", "claude & calc", "claude | x", "$(calc)", "claude `calc`", ""] {
            assert!(comando_do_claude(perigoso).is_err(), "{perigoso}");
        }
    }

    #[test]
    fn limpa_o_pedido_ao_claude() {
        let pedido = "Confira o docs/arquitetura.json (seguindo a skill vlauncher-arquitetura): o compose_dev mudou?";
        assert_eq!(pedido_seguro(pedido), pedido);
        assert_eq!(pedido_seguro("  Atualize   a ação d'água,\tjá  "), "Atualize a ação d'água, já");
        assert_eq!(pedido_seguro("a; b & c | d \"e\" `f` $g <h> ^i %j\r\nk"), "a b c d e f g h i j k");
        // O `!`, que o cmd com a DelayedExpansion leria (`!PATH!`).
        assert_eq!(pedido_seguro("Pronto! Veja o !PATH!"), "Pronto Veja o PATH");
        // As aspas curvas (também as baixas, U+201A e U+201B), que o PowerShell lê como aspas, e o travessão.
        assert_eq!(pedido_seguro("‘um’ “dois” — três"), "um dois três");
        assert_eq!(pedido_seguro("\u{201A}baixa\u{201B} e alta"), "baixa e alta");
        assert_eq!(pedido_seguro(" ;&| "), "");
    }

    #[test]
    fn o_pedido_vai_entre_aspas_simples_depois_do_comando() {
        assert_eq!(linha_do_claude(" claude ", None), Ok("claude".to_string()));
        assert_eq!(linha_do_claude("claude-trabalho", Some("")), Ok("claude-trabalho".to_string()));
        assert_eq!(linha_do_claude("claude", Some(" ; & ")), Ok("claude".to_string()));
        assert_eq!(
            linha_do_claude("claude-trabalho --continue", Some("Confira o mapa; e o compose.")),
            Ok("claude-trabalho --continue 'Confira o mapa e o compose.'".to_string())
        );
        assert_eq!(linha_do_claude("claude", Some("o app d'água")), Ok("claude 'o app d''água'".to_string()));
        assert!(linha_do_claude("claude; calc", Some("Crie o mapa.")).is_err());
    }

    /// Os caminhos de um docs/arquitetura.json hostil (e uma pasta de verdade com `&` no nome), já dentro da
    /// pasta do app: o que o cmd leria como outro comando, como uma variável ou como o fim da linha.
    const HOSTIS: [&str; 7] = [
        r"D:\projetos\loja\src&calc",
        r#"D:\projetos\loja\x" & calc & ""#,
        r"D:\P&D\loja",
        r"D:\projetos\loja\%COMSPEC%",
        r"D:\projetos\loja\a|b^c<d>e",
        r"D:\projetos\loja\!PATH!",
        "D:\\projetos\\loja\\a\r\ncalc",
    ];

    /// O programa e os argumentos de um `Command`, sem rodá-lo.
    fn programa_e_argumentos(c: &Command) -> (String, Vec<String>) {
        (
            c.get_program().to_string_lossy().into_owned(),
            c.get_args().map(|a| a.to_string_lossy().into_owned()).collect(),
        )
    }

    /// As variáveis que o `Command` muda, sem rodá-lo.
    fn variaveis(c: &Command) -> Vec<(String, Option<String>)> {
        c.get_envs()
            .map(|(k, v)| (k.to_string_lossy().into_owned(), v.map(|v| v.to_string_lossy().into_owned())))
            .collect()
    }

    const SEM_A_PASTA: (&str, Option<&str>) = ("NoDefaultCurrentDirectoryInExePath", Some("1"));

    fn tem_sem_a_pasta(c: &Command) -> bool {
        variaveis(c).contains(&(SEM_A_PASTA.0.to_string(), SEM_A_PASTA.1.map(String::from)))
    }

    #[test]
    fn com_o_code_cmd_o_caminho_vai_como_um_argumento_so() {
        // Nada roda: só o comando é montado. O escape do .cmd é do Rust, ao rodar (ver o comando_do_vscode).
        let code_cmd = Path::new(r"C:\Ferramentas\VS Code\bin\code.cmd");
        for alvo in HOSTIS.into_iter().chain([r"D:\projetos\loja\minha pasta"]) {
            let comando = comando_do_vscode(alvo, Some(code_cmd)).unwrap();
            assert_eq!(programa_e_argumentos(&comando), (code_cmd.to_string_lossy().into_owned(), vec![alvo.to_string()]), "{alvo}");
        }
    }

    #[test]
    fn sem_o_code_cmd_recusa_o_caminho_que_o_cmd_leria() {
        for alvo in HOSTIS {
            let erro = comando_do_vscode(alvo, None).err();
            assert!(erro.is_some_and(|e| e.contains("code.cmd não está no PATH")), "{alvo:?}");
        }
        // O caminho comum passa, como um argumento do cmd (o espaço o Rust põe entre aspas).
        let comando = comando_do_vscode(r"D:\projetos\loja\minha pasta (2)", None).unwrap();
        assert_eq!(
            programa_e_argumentos(&comando),
            ("cmd".to_string(), ["/D", "/C", "code", r"D:\projetos\loja\minha pasta (2)"].map(String::from).to_vec())
        );
        // O cmd não procura o `code` na pasta atual; o code.cmd achado roda sem mudar nada.
        assert!(tem_sem_a_pasta(&comando));
        assert_eq!(variaveis(&comando_do_vscode(r"D:\x", Some(Path::new(r"C:\code.cmd"))).unwrap()), []);
    }

    #[test]
    fn as_reservas_do_cmd_nao_procuram_o_programa_na_pasta() {
        // Nada roda: só os comandos são montados.
        let pasta = r"D:\projetos\terceiros\loja";
        let claude = cmd_do_claude(pasta, "pwsh.exe", "claude 'Crie o mapa.'");
        assert!(tem_sem_a_pasta(&claude));
        assert_eq!(claude.get_current_dir(), Some(Path::new(pasta)));
        assert_eq!(programa_e_argumentos(&claude).1, ["/V:OFF /C start \"\" pwsh.exe -NoExit -Command claude 'Crie o mapa.'"]);

        // O terminal fica como era: a linha do app acha o script da própria pasta (o `start.cmd`), sem a variável.
        let terminal = cmd_do_terminal(pasta, Some("set \"PORTA=3000\" && start.cmd"));
        assert_eq!(variaveis(&terminal), []);
        assert_eq!(terminal.get_current_dir(), Some(Path::new(pasta)));
        assert_eq!(programa_e_argumentos(&terminal).1, ["/C start \"\" cmd /K set \"PORTA=3000\" && start.cmd"]);
        let so_o_terminal = cmd_do_terminal(pasta, None);
        assert_eq!(variaveis(&so_o_terminal), []);
        assert_eq!(programa_e_argumentos(&so_o_terminal).1, ["/C start \"\" cmd"]);
    }

    #[test]
    fn so_abre_no_vscode_o_caminho_completo_que_existe() {
        // As recusas vêm antes de montar o comando: nada roda.
        assert_eq!(abrir_no_vscode("src&calc"), Err("Não abro src&calc no VS Code: não é um caminho completo.".to_string()));
        assert_eq!(
            abrir_no_vscode("--install-extension"),
            Err("Não abro --install-extension no VS Code: não é um caminho completo.".to_string())
        );
        let nao_existe = std::env::temp_dir().join(format!("vlauncher-vscode-{}", std::process::id())).join(r#"x" & calc & ""#);
        let nao_existe = nao_existe.to_string_lossy().into_owned();
        assert_eq!(abrir_no_vscode(&nao_existe), Err(format!("{nao_existe} não existe.")));
    }

    #[test]
    fn acha_o_programa_no_path() {
        // O cmd está no System32, que todo PATH do Windows tem.
        let cmd = achar_no_path("cmd.exe").unwrap();
        assert!(cmd.is_absolute() && cmd.is_file(), "{cmd:?}");
        assert_eq!(achar_no_path("programa-que-nao-existe-em-lugar-nenhum.cmd"), None);
    }

    #[test]
    fn acha_o_vl_ao_lado_do_launcher() {
        let pasta = std::env::temp_dir().join(format!("vlauncher-vl-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&pasta);
        std::fs::create_dir_all(&pasta).unwrap();
        let exe = pasta.join("vlauncher.exe");
        assert_eq!(vl_ao_lado(&exe), None);
        std::fs::write(pasta.join("vl.exe"), b"").unwrap();
        assert_eq!(vl_ao_lado(&exe), Some(format!("{}/vl.exe", pasta.to_string_lossy().replace('\\', "/"))));
        let _ = std::fs::remove_dir_all(&pasta);
    }

    #[test]
    fn reconhece_as_marcas_da_sessao_do_claude() {
        for marca in [
            "CLAUDECODE",
            "CLAUDE_PID",
            "CLAUDE_CODE_CHILD_SESSION",
            "CLAUDE_CODE_SESSION_ID",
            "Claude_Code_Entrypoint",
            "NoDefaultCurrentDirectoryInExePath",
        ] {
            assert!(da_sessao_do_claude(marca), "{marca}");
        }
        // A conta (CLAUDE_CONFIG_DIR) quem escolhe é o comando do botão; o resto não é do Claude Code.
        for outra in ["CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "PATH", "CLAUDECODE_X", "MEU_CLAUDE_CODE_"] {
            assert!(!da_sessao_do_claude(outra), "{outra}");
        }
    }

    #[test]
    fn sabe_o_que_esta_configurado_no_windows() {
        assert!(configurada_no_windows("Path"));
        assert!(!configurada_no_windows("CLAUDE_CODE_NAO_EXISTE_EM_LUGAR_NENHUM"));
    }
}
