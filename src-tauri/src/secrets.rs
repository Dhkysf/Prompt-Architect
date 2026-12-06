use std::collections::HashMap;
use std::sync::{Arc, Mutex};

pub const SERVICE_NAME: &str = "com.promptarchitect.desktop";
pub const MAX_KEY_LEN: usize = 512;
pub const MAX_LOAD_IDS: usize = 64;

pub fn validate_id(id: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 32 {
        return Err("Invalid secret id length.".into());
    }
    if !id
        .bytes()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_' || b == b'-')
    {
        return Err("Invalid secret id format.".into());
    }
    Ok(())
}

pub fn validate_key(key: &str) -> Result<(), String> {
    if key.len() > MAX_KEY_LEN {
        return Err("Secret exceeds maximum length of 512 bytes.".into());
    }
    Ok(())
}

pub trait SecretStore: Send {
    fn get(&self, id: &str) -> Result<Option<String>, String>;
    fn set(&self, id: &str, key: &str) -> Result<(), String>;
    fn delete(&self, id: &str) -> Result<(), String>;
}

pub struct WindowsKeyringStore;

impl SecretStore for WindowsKeyringStore {
    fn get(&self, id: &str) -> Result<Option<String>, String> {
        let entry = keyring::Entry::new(SERVICE_NAME, id)
            .map_err(|_| "Failed to open credential entry.".to_string())?;
        match entry.get_password() {
            Ok(val) => Ok(Some(val)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err("Failed to read secret.".into()),
        }
    }

    fn set(&self, id: &str, key: &str) -> Result<(), String> {
        let entry = keyring::Entry::new(SERVICE_NAME, id)
            .map_err(|_| "Failed to open credential entry.".to_string())?;
        entry
            .set_password(key)
            .map_err(|_| "Failed to save secret.".into())
    }

    fn delete(&self, id: &str) -> Result<(), String> {
        let entry = keyring::Entry::new(SERVICE_NAME, id)
            .map_err(|_| "Failed to open credential entry.".to_string())?;
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err("Failed to delete secret.".into()),
        }
    }
}

pub struct SecretsState(pub Arc<Mutex<Box<dyn SecretStore>>>);

impl SecretsState {
    pub fn new_keyring() -> Self {
        Self(Arc::new(Mutex::new(Box::new(WindowsKeyringStore))))
    }
}

pub fn load_from_store(
    store: &dyn SecretStore,
    ids: &[String],
) -> Result<HashMap<String, String>, String> {
    if ids.len() > MAX_LOAD_IDS {
        return Err("Too many secret ids requested.".into());
    }
    let mut out = HashMap::new();
    for id in ids {
        validate_id(id)?;
        if let Some(val) = store.get(id)? {
            out.insert(id.clone(), val);
        }
    }
    Ok(out)
}

pub fn set_in_store(store: &dyn SecretStore, id: &str, key: &str) -> Result<(), String> {
    validate_id(id)?;
    validate_key(key)?;
    store.set(id, key)
}

pub fn delete_from_store(store: &dyn SecretStore, id: &str) -> Result<(), String> {
    validate_id(id)?;
    store.delete(id)
}

#[tauri::command]
pub async fn secrets_load(
    state: tauri::State<'_, SecretsState>,
    ids: Vec<String>,
) -> Result<HashMap<String, String>, String> {
    let store = Arc::clone(&state.0);
    tokio::task::spawn_blocking(move || {
        let guard = store
            .lock()
            .map_err(|_| "Secret store lock poisoned.".to_string())?;
        load_from_store(guard.as_ref(), &ids)
    })
    .await
    .map_err(|_| "Secret load task failed.".to_string())?
}

#[tauri::command]
pub async fn secret_set(
    state: tauri::State<'_, SecretsState>,
    id: String,
    key: String,
) -> Result<(), String> {
    let store = Arc::clone(&state.0);
    tokio::task::spawn_blocking(move || {
        let guard = store
            .lock()
            .map_err(|_| "Secret store lock poisoned.".to_string())?;
        set_in_store(guard.as_ref(), &id, &key)
    })
    .await
    .map_err(|_| "Secret save task failed.".to_string())?
}

#[tauri::command]
pub async fn secret_delete(
    state: tauri::State<'_, SecretsState>,
    id: String,
) -> Result<(), String> {
    let store = Arc::clone(&state.0);
    tokio::task::spawn_blocking(move || {
        let guard = store
            .lock()
            .map_err(|_| "Secret store lock poisoned.".to_string())?;
        delete_from_store(guard.as_ref(), &id)
    })
    .await
    .map_err(|_| "Secret delete task failed.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct FakeSecretStore {
        map: RefCell<HashMap<String, String>>,
    }

    impl SecretStore for FakeSecretStore {
        fn get(&self, id: &str) -> Result<Option<String>, String> {
            Ok(self.map.borrow().get(id).cloned())
        }

        fn set(&self, id: &str, key: &str) -> Result<(), String> {
            self.map
                .borrow_mut()
                .insert(id.to_string(), key.to_string());
            Ok(())
        }

        fn delete(&self, id: &str) -> Result<(), String> {
            self.map.borrow_mut().remove(id);
            Ok(())
        }
    }

    #[test]
    fn id_validation_accepts_valid_and_rejects_invalid() {
        assert!(validate_id("gemini").is_ok());
        assert!(validate_id("a").is_ok());
        assert!(validate_id("a_b-0123456789012345678901234567").is_ok());

        for bad in ["", "Gemini", "a.b", "a/b", "a b", "é", &"a".repeat(33)] {
            assert!(validate_id(bad).is_err(), "expected invalid id: {bad}");
        }
    }

    #[test]
    fn key_validation_enforces_max_length() {
        assert!(validate_key("").is_ok());
        assert!(validate_key(&"x".repeat(MAX_KEY_LEN)).is_ok());
        assert!(validate_key(&"x".repeat(MAX_KEY_LEN + 1)).is_err());
    }

    #[test]
    fn fake_store_round_trip_and_idempotent_delete() {
        let store = FakeSecretStore::default();
        let ids = vec!["gemini".to_string(), "openai".to_string()];

        let empty = load_from_store(&store, &ids).unwrap();
        assert!(empty.is_empty());

        set_in_store(&store, "gemini", "k-gem").unwrap();
        let loaded = load_from_store(&store, &ids).unwrap();
        assert_eq!(loaded.get("gemini").map(String::as_str), Some("k-gem"));
        assert!(!loaded.contains_key("openai"));

        delete_from_store(&store, "gemini").unwrap();
        delete_from_store(&store, "gemini").unwrap();
        assert!(load_from_store(&store, &ids).unwrap().is_empty());

        assert!(set_in_store(&store, "BAD", "k").is_err());
        assert!(set_in_store(&store, "gemini", &"k".repeat(MAX_KEY_LEN + 1)).is_err());
    }
}
