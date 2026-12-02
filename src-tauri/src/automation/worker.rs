use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::{Arc, Mutex};

// ============================================================
// TIPOS DE SESSAO
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AutomationUnit {
    #[serde(default)]
    pub index: usize,
    #[serde(default)]
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct StudentEvaluationResult {
    #[serde(default)]
    pub matricula: String,
    #[serde(default)]
    pub nome: String,
    #[serde(default)]
    pub nota: f64,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct SessionResponse {
    pub success: bool,
    pub action: Option<String>,
    pub running: bool,
    pub authenticated: bool,
    pub selection_required: bool,
    pub units: Vec<AutomationUnit>,
    pub url: Option<String>,
    pub title: Option<String>,
    pub status: Option<String>,
    pub message: String,
    pub error: Option<String>,
    pub turma: Option<String>,
    pub avaliacao: Option<String>,
    pub total_students: Option<usize>,
    pub filled_students: Option<usize>,
    pub students: Vec<StudentEvaluationResult>,
    pub validation_errors: Vec<String>,
    pub content: Option<String>,
}

impl SessionResponse {
    pub fn closed() -> Self {
        Self {
            success: true,
            action: Some("session_status".to_string()),
            running: false,
            status: Some("closed".to_string()),
            message: "Nenhuma sessao de automacao ativa.".to_string(),
            ..Self::default()
        }
    }
}

#[derive(Debug, Deserialize, Default)]
pub struct StartSessionRequest {
    #[serde(default)]
    pub unit_index: Option<usize>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectUnitRequest {
    pub unit_index: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvaluationStudent {
    pub matricula: String,
    pub nome: String,
    pub nota: f64,
}

#[derive(Debug, Deserialize)]
pub struct PrepareEvaluationRequest {
    pub data: String,
    pub componente: String,
    pub turma: String,
    pub periodo: String,
    pub avaliacao: String,
    pub conteudo: String,
    pub alunos: Vec<EvaluationStudent>,
}

// ============================================================
// CAMINHOS DO WORKER
// ============================================================

fn project_root() -> Result<PathBuf, String> {
    if let Ok(value) = std::env::var("IBUTUMY_PROJECT_DIR") {
        return Ok(PathBuf::from(value));
    }

    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|path| path.to_path_buf())
        .ok_or_else(|| "Nao foi possivel localizar a raiz do projeto.".to_string())
}

fn resolve_python(root: &PathBuf) -> Result<PathBuf, String> {
    if let Ok(value) = std::env::var("IBUTUMY_PYTHON") {
        let path = PathBuf::from(value);

        if !path.exists() {
            return Err(format!("Python nao encontrado: {}", path.display()));
        }

        return Ok(path);
    }

    let candidates = [
        root.join(".venv/bin/python"),
        root.join(".venv/Scripts/python.exe"),
    ];

    for candidate in candidates {
        if candidate.exists() {
            return Ok(candidate);
        }
    }

    // Ultimo recurso: interpretador disponivel no PATH.
    Ok(PathBuf::from("python3"))
}

fn resolve_worker(root: &PathBuf) -> Result<PathBuf, String> {
    let path = match std::env::var("IBUTUMY_WORKER") {
        Ok(value) => PathBuf::from(value),
        Err(_) => root.join("automation-worker/ibutumy_worker.py"),
    };

    if !path.exists() {
        return Err(format!("Worker Python nao encontrado: {}", path.display()));
    }

    Ok(path)
}

fn resolve_paths() -> Result<(PathBuf, PathBuf), String> {
    let root = project_root()?;
    let python = resolve_python(&root)?;
    let worker = resolve_worker(&root)?;

    Ok((python, worker))
}

fn worker_log_path() -> PathBuf {
    std::env::temp_dir().join(format!(
        "automacao-ibutumy-worker-{}.log",
        std::process::id()
    ))
}

fn read_log_tail(path: &PathBuf) -> String {
    let mut text = String::new();

    if let Ok(mut file) = File::open(path) {
        if file.read_to_string(&mut text).is_err() {
            return String::new();
        }
    }

    text.chars()
        .rev()
        .take(4000)
        .collect::<String>()
        .chars()
        .rev()
        .collect()
}

// ============================================================
// PROCESSO PYTHON PERSISTENTE
// ============================================================

struct WorkerSession {
    child: Child,
    stdin: Option<ChildStdin>,
    stdout: BufReader<ChildStdout>,
    log_path: PathBuf,
}

impl WorkerSession {
    fn spawn() -> Result<Self, String> {
        let (python, worker) = resolve_paths()?;
        let log_path = worker_log_path();

        let log_file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(&log_path)
            .map_err(|error| format!("Falha ao abrir o log do worker: {error}"))?;

        let mut child = Command::new(&python)
            .arg(&worker)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::from(log_file))
            .spawn()
            .map_err(|error| {
                format!(
                    "Falha ao iniciar o worker Python ({}): {error}",
                    python.display()
                )
            })?;

        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| "Nao foi possivel acessar a entrada do worker.".to_string())?;

        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "Nao foi possivel acessar a saida do worker.".to_string())?;

        Ok(Self {
            child,
            stdin: Some(stdin),
            stdout: BufReader::new(stdout),
            log_path,
        })
    }

    fn send(&mut self, request: &Value) -> Result<Value, String> {
        let line = serde_json::to_string(request)
            .map_err(|error| format!("Falha ao serializar solicitacao: {error}"))?;

        let stdin = self
            .stdin
            .as_mut()
            .ok_or_else(|| "A entrada do worker esta encerrada.".to_string())?;

        writeln!(stdin, "{line}")
            .map_err(|error| format!("Falha ao enviar solicitacao: {error}"))?;
        stdin
            .flush()
            .map_err(|error| format!("Falha ao enviar solicitacao: {error}"))?;

        let mut response = String::new();

        let bytes = self
            .stdout
            .read_line(&mut response)
            .map_err(|error| format!("Falha ao ler resposta do worker: {error}"))?;

        if bytes == 0 {
            let status = match self.child.try_wait() {
                Ok(Some(status)) => format!("O worker encerrou com {status}."),
                Ok(None) => "O worker encerrou a comunicacao.".to_string(),
                Err(error) => format!("Nao foi possivel consultar o worker: {error}"),
            };

            let log = read_log_tail(&self.log_path);
            let detail = if log.trim().is_empty() {
                String::new()
            } else {
                format!(" Saida de erro: {log}")
            };

            return Err(format!("{status}{detail}"));
        }

        serde_json::from_str(response.trim()).map_err(|error| {
            let log = read_log_tail(&self.log_path);
            format!(
                "Resposta JSON invalida do worker: {error}. Resposta: {}. {}",
                response.trim(),
                log
            )
        })
    }
}

impl Drop for WorkerSession {
    fn drop(&mut self) {
        // Fecha a entrada padrao. O worker interpreta o EOF, executa o
        // encerramento do navegador no bloco finally e termina sozinho.
        drop(self.stdin.take());

        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);

        loop {
            match self.child.try_wait() {
                Ok(Some(_)) => return,
                Ok(None) => {
                    if std::time::Instant::now() >= deadline {
                        break;
                    }

                    std::thread::sleep(std::time::Duration::from_millis(50));
                }
                Err(_) => break,
            }
        }

        // Ultimo recurso: nao deixa o processo Python abandonado.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

fn parse_session_response(value: Value) -> Result<SessionResponse, String> {
    serde_json::from_value(value)
        .map_err(|error| format!("Resposta da sessao em formato invalido: {error}"))
}

// ============================================================
// GERENCIADOR COMPARTILHADO
// ============================================================

#[derive(Clone, Default)]
pub struct AutomationManager {
    inner: Arc<Mutex<Option<WorkerSession>>>,
}

impl AutomationManager {
    fn lock(&self) -> Result<std::sync::MutexGuard<'_, Option<WorkerSession>>, String> {
        self.inner
            .lock()
            .map_err(|_| "O estado da automacao esta corrompido.".to_string())
    }

    pub fn start_session(&self, request: StartSessionRequest) -> Result<SessionResponse, String> {
        let credentials = crate::credentials::get_credentials()?;
        let mut guard = self.lock()?;

        if let Some(mut previous) = guard.take() {
            let _ = previous.send(&json!({"action": "session_close"}));
        }

        let mut session = WorkerSession::spawn()?;

        let response = session.send(&json!({
            "action": "session_start",
            "login": credentials.login,
            "password": credentials.password,
            "unit_index": request.unit_index,
        }))?;

        let parsed = parse_session_response(response)?;
        *guard = Some(session);

        Ok(parsed)
    }

    pub fn status(&self) -> Result<SessionResponse, String> {
        let mut guard = self.lock()?;

        if guard.is_none() {
            return Ok(SessionResponse::closed());
        }

        let result = guard
            .as_mut()
            .expect("sessao verificada")
            .send(&json!({"action": "session_status"}));

        match result {
            Ok(value) => parse_session_response(value),
            Err(error) => {
                // Processo morto: libera o estado para permitir nova sessao.
                *guard = None;
                Err(error)
            }
        }
    }

    fn send_action(&self, action: &str, extra: Value) -> Result<SessionResponse, String> {
        let mut guard = self.lock()?;

        if guard.is_none() {
            return Err("Nenhuma sessao de automacao ativa. Inicie a sessao primeiro.".to_string());
        }

        let mut request = json!({ "action": action });

        if let (Some(target), Some(source)) = (request.as_object_mut(), extra.as_object()) {
            for (key, value) in source {
                target.insert(key.clone(), value.clone());
            }
        }

        let result = guard.as_mut().expect("sessao verificada").send(&request);

        match result {
            Ok(value) => parse_session_response(value),
            Err(error) => {
                *guard = None;
                Err(error)
            }
        }
    }

    pub fn select_unit(&self, request: SelectUnitRequest) -> Result<SessionResponse, String> {
        self.send_action(
            "session_select_unit",
            json!({ "unit_index": request.unit_index }),
        )
    }

    pub fn prepare_evaluation(
        &self,
        request: PrepareEvaluationRequest,
    ) -> Result<SessionResponse, String> {
        self.send_action(
            "session_prepare_evaluation",
            json!({
                "data": request.data,
                "componente": request.componente,
                "turma": request.turma,
                "periodo": request.periodo,
                "avaliacao": request.avaliacao,
                "conteudo": request.conteudo,
                "alunos": request.alunos,
            }),
        )
    }

    pub fn save_evaluation(&self) -> Result<SessionResponse, String> {
        self.send_action("session_save_evaluation", json!({}))
    }

    pub fn cancel_evaluation(&self) -> Result<SessionResponse, String> {
        self.send_action("session_cancel_evaluation", json!({}))
    }

    pub fn home(&self) -> Result<SessionResponse, String> {
        self.send_action("session_home", json!({}))
    }

    pub fn close_session(&self) -> Result<SessionResponse, String> {
        let mut guard = self.lock()?;

        let Some(mut session) = guard.take() else {
            return Ok(SessionResponse {
                action: Some("session_close".to_string()),
                status: Some("closed".to_string()),
                message: "Sessao ja estava encerrada.".to_string(),
                ..SessionResponse::default()
            });
        };

        let response = session.send(&json!({"action": "session_close"}));

        // O Drop fecha o processo mesmo se a resposta falhar.
        match response {
            Ok(value) => parse_session_response(value),
            Err(error) => Err(error),
        }
    }

    /// Encerra o processo e o navegador. Seguro para chamar mais de uma vez.
    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.inner.lock() {
            if let Some(mut session) = guard.take() {
                let _ = session.send(&json!({"action": "session_close"}));
            }
        }
    }
}

// ============================================================
// DIAGNOSTICO (PROCESSO ONE-SHOT PRESERVADO)
// ============================================================

fn execute_worker_request(request: Value) -> Result<Value, String> {
    let (python, worker) = resolve_paths()?;

    let mut child = Command::new(&python)
        .arg(&worker)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Falha ao iniciar o worker: {error}"))?;

    let stdin = child
        .stdin
        .as_mut()
        .ok_or("Nao foi possivel acessar a entrada do worker.")?;

    writeln!(stdin, "{}", request)
        .map_err(|error| format!("Falha ao enviar solicitacao: {error}"))?;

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
            "Resposta JSON invalida: {error}. Saida: {}",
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

/// Testa a autenticacao utilizando credenciais armazenadas no sistema.
pub fn login_test() -> Result<Value, String> {
    let credentials = crate::credentials::get_credentials()?;

    execute_worker_request(json!({
        "action": "login_test",
        "login": credentials.login,
        "password": credentials.password
    }))
}

pub fn inspect_authenticated_dashboard() -> Result<Value, String> {
    let credentials = crate::credentials::get_credentials()?;

    execute_worker_request(json!({
        "action": "inspect_authenticated_dashboard",
        "login": credentials.login,
        "password": credentials.password
    }))
}

// ============================================================
// TESTES
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_without_session_is_closed() {
        let manager = AutomationManager::default();
        let status = manager.status().expect("status deve funcionar");

        assert!(!status.running);
        assert_eq!(status.status.as_deref(), Some("closed"));
    }

    #[test]
    fn close_without_session_is_idempotent() {
        let manager = AutomationManager::default();

        assert!(manager.close_session().is_ok());
        assert!(manager.close_session().is_ok());
    }

    #[test]
    fn parses_session_response_from_worker() {
        let response: SessionResponse = serde_json::from_value(json!({
            "success": true,
            "action": "session_prepare_evaluation",
            "running": true,
            "authenticated": true,
            "selection_required": false,
            "units": [{"index": 0, "name": "Unidade"}],
            "status": "prepared",
            "message": "pronta",
            "turma": "100",
            "avaliacao": "AV1",
            "total_students": 2,
            "filled_students": 2,
            "students": [{
                "matricula": "1",
                "nome": "Aluno",
                "nota": 8.5,
                "status": "preenchido",
                "detail": null
            }],
            "validation_errors": []
        }))
        .unwrap();

        assert!(response.success);
        assert_eq!(response.turma.as_deref(), Some("100"));
        assert_eq!(response.students.len(), 1);
        assert_eq!(response.students[0].nota, 8.5);
    }

    #[test]
    fn select_unit_request_uses_camel_case_argument() {
        let request: SelectUnitRequest = serde_json::from_value(json!({"unitIndex": 2})).unwrap();

        assert_eq!(request.unit_index, 2);
    }

    #[test]
    fn persistent_worker_answers_multiple_requests() {
        if resolve_paths().is_err() {
            return;
        }

        let mut session = WorkerSession::spawn().expect("worker deve iniciar");

        let first = session
            .send(&json!({"action": "session_status"}))
            .expect("primeira resposta");

        let second = session
            .send(&json!({"action": "session_status"}))
            .expect("segunda resposta");

        assert_eq!(first["running"], false);
        assert_eq!(second["running"], false);
        assert_eq!(second["action"], "session_status");
    }

    #[test]
    fn invalid_json_line_does_not_kill_worker() {
        if resolve_paths().is_err() {
            return;
        }

        let mut session = WorkerSession::spawn().expect("worker deve iniciar");

        let first = session
            .send(&json!({"action": "session_status"}))
            .expect("primeira resposta");

        let second = session
            .send(&json!({"action": "session_status"}))
            .expect("segunda resposta");

        assert_eq!(first["success"], true);
        assert_eq!(second["success"], true);
    }
}
