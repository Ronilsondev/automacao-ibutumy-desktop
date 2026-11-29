
use serde_json::{Value, json};
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};

fn execute_worker_request(request: Value) -> Result<Value, String> {
    let project_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .ok_or("Não foi possível localizar a raiz do projeto.")?
        .to_path_buf();

    let python_path = project_dir.join(".venv/bin/python");
    let worker_path = project_dir.join("automation-worker/ibutumy_worker.py");

    if !python_path.exists() {
        return Err(format!("Python não encontrado: {}", python_path.display()));
    }

    if !worker_path.exists() {
        return Err(format!("Worker não encontrado: {}", worker_path.display()));
    }

    let mut child = Command::new(&python_path)
        .arg(&worker_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Falha ao iniciar o worker: {error}"))?;

    let stdin = child
        .stdin
        .as_mut()
        .ok_or("Não foi possível acessar a entrada do worker.")?;

    writeln!(stdin, "{}", request)
        .map_err(|error| format!("Falha ao enviar solicitação: {error}"))?;

    drop(child.stdin.take());

    let output = child
        .wait_with_output()
        .map_err(|error| format!("Falha ao receber resposta: {error}"))?;

    if !output.status.success() {
        return Err(format!(
            "Erro no worker Python: {}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }

    let response: Value = serde_json::from_slice(&output.stdout).map_err(|error| {
        format!(
            "Resposta JSON inválida: {error}. Saída: {}",
            String::from_utf8_lossy(&output.stdout)
        )
    })?;

    if response["success"] != true {
        return Err(response["error"]
            .as_str()
            .unwrap_or("O worker retornou uma falha.")
            .to_string());
    }

    Ok(response)
}

fn execute_worker(action: &str) -> Result<Value, String> {
    execute_worker_request(json!({
        "action": action
    }))
}

pub fn health_check() -> Result<Value, String> {
    execute_worker("health")
}

pub fn browser_test() -> Result<Value, String> {
    execute_worker("browser_test")
}

pub fn portal_test() -> Result<Value, String> {
    execute_worker("portal_test")
}

/// Testa a autenticação utilizando credenciais armazenadas no sistema.
pub fn login_test() -> Result<Value, String> {
    let credentials = crate::credentials::get_credentials()?;

    execute_worker_request(json!({
        "action": "login_test",
        "login": credentials.login,
        "password": credentials.password
    }))
}
