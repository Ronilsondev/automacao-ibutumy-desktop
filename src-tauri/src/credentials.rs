use keyring::Entry;
use serde::{Deserialize, Serialize};

const SERVICE_NAME: &str = "automacao-ibutumy";
const CREDENTIALS_ACCOUNT: &str = "credentials";

#[derive(Serialize, Deserialize)]
pub struct StoredCredentials {
    pub login: String,
    pub password: String,
}

fn credentials_entry() -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, CREDENTIALS_ACCOUNT)
        .map_err(|error| format!("Erro ao acessar o gerenciador de credenciais: {error}"))
}

/// Salva as credenciais no gerenciador seguro do sistema.
pub fn save_credentials(login: &str, password: &str) -> Result<(), String> {
    if login.trim().is_empty() || password.is_empty() {
        return Err("Login e senha são obrigatórios.".to_string());
    }

    let credentials = StoredCredentials {
        login: login.trim().to_string(),
        password: password.to_string(),
    };

    let serialized = serde_json::to_string(&credentials)
        .map_err(|error| format!("Erro ao preparar credenciais: {error}"))?;

    credentials_entry()?
        .set_password(&serialized)
        .map_err(|error| format!("Erro ao salvar credenciais: {error}"))
}

/// Recupera as credenciais para uso interno da automação.
pub fn get_credentials() -> Result<StoredCredentials, String> {
    let serialized = credentials_entry()?
        .get_password()
        .map_err(|error| format!("Erro ao recuperar credenciais: {error}"))?;

    serde_json::from_str(&serialized)
        .map_err(|error| format!("Erro ao interpretar credenciais: {error}"))
}

/// Verifica se existem credenciais armazenadas.
pub fn credentials_configured() -> Result<bool, String> {
    match credentials_entry()?.get_password() {
        Ok(_) => Ok(true),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(error) => Err(format!("Erro ao verificar credenciais: {error}")),
    }
}

/// Remove as credenciais armazenadas.
pub fn delete_credentials() -> Result<(), String> {
    match credentials_entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(format!("Erro ao remover credenciais: {error}")),
    }
}
