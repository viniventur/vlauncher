//! O que o launcher pede ao Windows: rodar um programa sem piscar janela de console, abrir pastas,
//! o VS Code, o Windows Terminal e o navegador.

use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

/// Processo sem janela de console (sem isso, cada git ou taskkill pisca um cmd na tela).
pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;
/// Grupo de processos próprio: o Ctrl+C de um app não chega aos outros.
pub const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;

/// Um `Command` que não abre janela de console.
pub fn comando(programa: &str) -> Command {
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

#[tauri::command]
pub fn abrir_vscode(pasta: String) -> Result<(), String> {
    // O `code` do PATH é um .cmd: precisa do cmd para rodar.
    comando("cmd")
        .args(["/D", "/C", "code", &pasta])
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Não consegui abrir o VS Code: {e}"))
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

    // O `start ""` precisa chegar ao cmd com as aspas como estão: daí o raw_arg.
    let mut cmd = Command::new("cmd");
    cmd.current_dir(&pasta).raw_arg(match &linha {
        Some(linha) => format!("/C start \"\" cmd /K {linha}"),
        None => "/C start \"\" cmd".into(),
    });
    cmd.spawn().map(|_| ()).map_err(|e| format!("Não consegui abrir o terminal: {e}"))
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

fn no_path(programa: &str) -> bool {
    std::env::var_os("PATH").is_some_and(|path| std::env::split_paths(&path).any(|pasta| pasta.join(programa).is_file()))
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

    // O /V:OFF desliga a DelayedExpansion que o registro possa ter ligado: o cmd não lê nada do pedido.
    let mut cmd = Command::new("cmd");
    cmd.current_dir(&pasta).raw_arg(format!("/V:OFF /C start \"\" {shell} -NoExit -Command {linha}"));
    cmd.spawn().map(|_| ()).map_err(|e| format!("Não consegui abrir o Claude Code: {e}"))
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
