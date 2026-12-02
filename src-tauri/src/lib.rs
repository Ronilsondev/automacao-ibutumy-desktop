mod automation;
pub mod credentials;
mod excel;

use tauri::Manager;

use automation::worker::{
    AutomationManager, PrepareEvaluationRequest, SelectUnitRequest, SessionResponse,
    StartSessionRequest,
};

async fn blocking<T, F>(task: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(task)
        .await
        .map_err(|error| format!("Falha ao executar a operacao: {error}"))?
}

#[tauri::command]
fn read_excel(path: String) -> Result<excel::ExcelPreview, String> {
    excel::read_excel_file(&path)
}

#[tauri::command]
fn prepare_automation(
    students: Vec<excel::student::StudentRecord>,
) -> Result<automation::plan::AutomationPlan, String> {
    automation::plan::prepare_plan(students)
}

#[tauri::command]
async fn check_automation_environment() -> Result<serde_json::Value, String> {
    blocking(automation::worker::health_check).await
}

#[tauri::command]
async fn test_automation_browser() -> Result<serde_json::Value, String> {
    blocking(automation::worker::browser_test).await
}

#[tauri::command]
async fn test_automation_portal() -> Result<serde_json::Value, String> {
    blocking(automation::worker::portal_test).await
}

#[tauri::command]
fn save_credentials(login: String, password: String) -> Result<(), String> {
    credentials::save_credentials(&login, &password)
}

#[tauri::command]
fn credentials_status() -> Result<bool, String> {
    credentials::credentials_configured()
}

#[tauri::command]
fn delete_credentials() -> Result<(), String> {
    credentials::delete_credentials()
}

#[tauri::command]
async fn test_automation_login() -> Result<serde_json::Value, String> {
    blocking(automation::worker::login_test).await
}

#[tauri::command]
async fn inspect_authenticated_dashboard() -> Result<serde_json::Value, String> {
    blocking(automation::worker::inspect_authenticated_dashboard).await
}

// ============================================================
// SESSAO PERSISTENTE
// ============================================================

#[tauri::command]
async fn start_automation_session(
    state: tauri::State<'_, AutomationManager>,
    request: StartSessionRequest,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.start_session(request)).await
}

#[tauri::command]
async fn automation_session_status(
    state: tauri::State<'_, AutomationManager>,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.status()).await
}

#[tauri::command]
async fn select_automation_unit(
    state: tauri::State<'_, AutomationManager>,
    request: SelectUnitRequest,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.select_unit(request)).await
}

#[tauri::command]
async fn prepare_evaluation(
    state: tauri::State<'_, AutomationManager>,
    request: PrepareEvaluationRequest,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.prepare_evaluation(request)).await
}

#[tauri::command]
async fn save_evaluation(
    state: tauri::State<'_, AutomationManager>,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.save_evaluation()).await
}

#[tauri::command]
async fn cancel_evaluation(
    state: tauri::State<'_, AutomationManager>,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.cancel_evaluation()).await
}

#[tauri::command]
async fn automation_home(
    state: tauri::State<'_, AutomationManager>,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.home()).await
}

#[tauri::command]
async fn close_automation_session(
    state: tauri::State<'_, AutomationManager>,
) -> Result<SessionResponse, String> {
    let manager = state.inner().clone();

    blocking(move || manager.close_session()).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AutomationManager::default())
        .invoke_handler(tauri::generate_handler![
            read_excel,
            prepare_automation,
            check_automation_environment,
            test_automation_browser,
            test_automation_portal,
            test_automation_login,
            inspect_authenticated_dashboard,
            save_credentials,
            credentials_status,
            delete_credentials,
            start_automation_session,
            automation_session_status,
            select_automation_unit,
            prepare_evaluation,
            save_evaluation,
            cancel_evaluation,
            automation_home,
            close_automation_session
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if matches!(
            event,
            tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit
        ) {
            if let Some(manager) = app_handle.try_state::<AutomationManager>() {
                manager.shutdown();
            }
        }
    });
}
