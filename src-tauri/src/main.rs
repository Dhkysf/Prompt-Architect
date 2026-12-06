// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod http;
mod secrets;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(http::HttpClient::new())
        .manage(secrets::SecretsState::new_keyring())
        .invoke_handler(tauri::generate_handler![
            http::http_request,
            secrets::secrets_load,
            secrets::secret_set,
            secrets::secret_delete
        ])
        .run(tauri::generate_context!())
        .expect("error while running Prompt Architect");
}
