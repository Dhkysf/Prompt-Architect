fn main() {
    let attributes =
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
            "http_request",
            "secrets_load",
            "secret_set",
            "secret_delete",
        ]));
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
