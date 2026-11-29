
mod automation;
mod excel;
pub mod credentials;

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
fn check_automation_environment() -> Result<serde_json::Value, String> {
    automation::worker::health_check()
}

#[tauri::command]
fn test_automation_browser() -> Result<serde_json::Value, String> {
    automation::worker::browser_test()
}

#[tauri::command]
fn test_automation_portal() -> Result<serde_json::Value, String> {
    automation::worker::portal_test()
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
fn test_automation_login() -> Result<serde_json::Value, String> {
    automation::worker::login_test()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            read_excel,
            prepare_automation,
            check_automation_environment,
            test_automation_browser,
            test_automation_portal,
            test_automation_login,
            save_credentials,
            credentials_status,
            delete_credentials
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
