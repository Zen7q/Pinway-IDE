//! Private, opt-in local bridge. MCP itself runs over stdio in the bundled client.
use crate::projects::{atomic_write, err, Result};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::Read,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    time::Duration,
};
use tauri::{AppHandle, Manager};
const LIMIT: usize = 36 * 1024 * 1024;
type Reply = std::result::Result<Value, String>;
struct Running {
    stop: Arc<AtomicBool>,
    endpoint: String,
}
pub struct Bridge {
    storage: PathBuf,
    running: Mutex<Option<Running>>,
    pending: Mutex<HashMap<String, mpsc::Sender<Reply>>>,
}
impl Bridge {
    pub fn new(storage: PathBuf) -> Self {
        Self {
            storage,
            running: Mutex::new(None),
            pending: Mutex::new(HashMap::new()),
        }
    }
    pub fn status(&self) -> Value {
        json!({"enabled":self.running.lock().unwrap().is_some(),"configured":self.storage.join("mcp-enabled").exists()})
    }
    pub fn active(&self, id: &str) -> bool {
        self.running.lock().unwrap().is_some() && self.pending.lock().unwrap().contains_key(id)
    }
    fn register(&self, id: String, tx: mpsc::Sender<Reply>, flag: &AtomicBool) -> bool {
        let running = self.running.lock().unwrap();
        if running.is_none() || flag.load(Ordering::Acquire) {
            return false;
        }
        self.pending.lock().unwrap().insert(id, tx);
        true
    }
    fn stop(&self) -> Result<()> {
        if let Some(r) = self.running.lock().unwrap().take() {
            r.stop.store(true, Ordering::Release);
        }
        for (_, tx) in self.pending.lock().unwrap().drain() {
            let _ = tx.send(Err("MCP access was disabled.".into()));
        }
        for name in ["mcp-enabled", "mcp-connection.json"] {
            let p = self.storage.join(name);
            if p.exists() {
                std::fs::remove_file(p).map_err(err)?;
            }
        }
        Ok(())
    }
    pub fn reply(&self, p: &Value) {
        if let Some(tx) = self
            .pending
            .lock()
            .unwrap()
            .remove(p["id"].as_str().unwrap_or(""))
        {
            let result = if let Some(e) = p["error"].as_str() {
                Err(e.to_owned())
            } else {
                Ok(p["result"].clone())
            };
            let _ = tx.send(result);
        }
    }
    fn persist_connection(&self, endpoint: &str, token: &str) -> Result<()> {
        let connection = self.storage.join("mcp-connection.json");
        // Create privately before atomic replacement (umask is not sufficient).
        let mut private = tempfile::NamedTempFile::new_in(&self.storage).map_err(err)?;
        use std::io::Write;
        private
            .write_all(
                &serde_json::to_vec(&json!({"endpoint":endpoint,"token":token})).map_err(err)?,
            )
            .map_err(err)?;
        private.persist(&connection).map_err(err)?;
        atomic_write(&self.storage.join("mcp-enabled"), b"1", false)?;
        Ok(())
    }
    pub fn configure(&self, app: &AppHandle, enabled: bool) -> Result<Value> {
        if !enabled {
            self.stop()?;
            return Ok(json!({"enabled":false}));
        }
        let mut running = self.running.lock().unwrap();
        if running.is_none() {
            let server = tiny_http::Server::http("127.0.0.1:0").map_err(err)?;
            let endpoint = format!("http://{}/tools", server.server_addr());
            let mut bytes = [0u8; 32];
            getrandom::fill(&mut bytes).map_err(err)?;
            let token = bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
            self.persist_connection(&endpoint, &token)?;
            let stop = Arc::new(AtomicBool::new(false));
            let flag = stop.clone();
            let handle = app.clone();
            let server_endpoint = endpoint.clone();
            std::thread::spawn(move || {
                let mut serial = 0u64;
                while !flag.load(Ordering::Acquire) {
                    let Some(mut request) = server
                        .recv_timeout(Duration::from_millis(200))
                        .ok()
                        .flatten()
                    else {
                        continue;
                    };
                    if flag.load(Ordering::Acquire) {
                        break;
                    }
                    let header = |key: &'static str| {
                        request
                            .headers()
                            .iter()
                            .find(|h| h.field.equiv(key))
                            .map(|h| h.value.as_str())
                    };
                    let authorized =
                        header("Authorization") == Some(format!("Bearer {token}").as_str());
                    let local_host = header("Host")
                        .is_some_and(|v| format!("http://{v}/tools") == server_endpoint);
                    if !authorized || !local_host || header("Origin").is_some() {
                        let _ = request.respond(tiny_http::Response::empty(403));
                        continue;
                    }
                    if request.method() != &tiny_http::Method::Post || request.url() != "/tools" {
                        let _ = request.respond(tiny_http::Response::empty(404));
                        continue;
                    }
                    if request.body_length().is_none_or(|n| n > LIMIT) {
                        let _ = request.respond(tiny_http::Response::empty(413));
                        continue;
                    }
                    let mut body = Vec::new();
                    if request
                        .as_reader()
                        .take((LIMIT + 1) as u64)
                        .read_to_end(&mut body)
                        .is_err()
                        || body.len() > LIMIT
                    {
                        let _ = request.respond(tiny_http::Response::empty(413));
                        continue;
                    }
                    let payload = match serde_json::from_slice::<Value>(&body) {
                        Ok(p) if p["name"].is_string() && p["arguments"].is_object() => p,
                        _ => {
                            let _ = request.respond(tiny_http::Response::empty(400));
                            continue;
                        }
                    };
                    serial += 1;
                    let id = format!("{token}-{serial}");
                    let (tx, rx) = mpsc::channel();
                    let bridge = handle.state::<Bridge>();
                    if !bridge.register(id.clone(), tx, &flag) {
                        let _ = request.respond(tiny_http::Response::empty(403));
                        continue;
                    }
                    crate::emit(
                        &handle,
                        "mcpRequest",
                        json!({"id":id,"name":payload["name"],"arguments":payload["arguments"]}),
                    );
                    let response = match rx.recv_timeout(Duration::from_secs(120)) {
                        Ok(Ok(result)) => json!({"result":result}),
                        Ok(Err(error)) => json!({"error":error}),
                        Err(_) => {
                            json!({"error":"Pinway did not respond in 120 seconds. Read state before retrying; an operation may have finished."})
                        }
                    };
                    bridge.pending.lock().unwrap().remove(&id);
                    let _ = request.respond(
                        tiny_http::Response::from_string(response.to_string()).with_header(
                            tiny_http::Header::from_bytes("Content-Type", "application/json")
                                .unwrap(),
                        ),
                    );
                }
            });
            *running = Some(Running { stop, endpoint });
        }
        let resource = app
            .path()
            .resource_dir()
            .map_err(err)?
            .join("mcp/pinway-mcp.cjs");
        #[cfg(debug_assertions)]
        let resource = if resource.exists() {
            resource
        } else {
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../dist/mcp/pinway-mcp.cjs")
        };
        Ok(
            json!({"enabled":true,"endpoint":running.as_ref().unwrap().endpoint,"configuration":{"mcpServers":{"pinway":{"command":"node","args":[resource],"env":{"PINWAY_MCP_CONNECTION":self.storage.join("mcp-connection.json")}}}}}),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn first_enable_creates_private_connection_and_can_be_enabled_again() {
        let temp = tempfile::tempdir().unwrap();
        let bridge = Bridge::new(temp.path().to_owned());
        assert!(!temp.path().join("mcp-enabled").exists());
        bridge
            .persist_connection("http://127.0.0.1:1234/tools", "first-test-token")
            .unwrap();
        assert_eq!(
            std::fs::read(temp.path().join("mcp-enabled")).unwrap(),
            b"1"
        );
        assert_eq!(bridge.status()["configured"], true);
        let path = temp.path().join("mcp-connection.json");
        let first: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(first["token"], "first-test-token");
        bridge
            .persist_connection("http://127.0.0.1:5678/tools", "second-test-token")
            .unwrap();
        let second: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(second["endpoint"], "http://127.0.0.1:5678/tools");
        assert_eq!(second["token"], "second-test-token");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        bridge.stop().unwrap();
        assert!(!temp.path().join("mcp-enabled").exists());
        bridge
            .persist_connection("http://127.0.0.1:1234/tools", "third-test-token")
            .unwrap();
        assert_eq!(bridge.status()["configured"], true);
    }
    #[test]
    fn disabling_disconnects_pending_clients_and_removes_credentials() {
        let temp = tempfile::tempdir().unwrap();
        let bridge = Bridge::new(temp.path().to_owned());
        let flag = Arc::new(AtomicBool::new(false));
        *bridge.running.lock().unwrap() = Some(Running {
            stop: flag.clone(),
            endpoint: "http://127.0.0.1:1/tools".into(),
        });
        for name in ["mcp-enabled", "mcp-connection.json"] {
            std::fs::write(temp.path().join(name), "test").unwrap();
        }
        let (tx, rx) = mpsc::channel();
        assert!(bridge.register("request".into(), tx, &flag));
        assert!(bridge.active("request"));
        bridge.stop().unwrap();
        assert!(rx.recv().unwrap().is_err());
        assert!(flag.load(Ordering::Acquire));
        assert!(!bridge.active("request"));
        assert!(!temp.path().join("mcp-connection.json").exists());
        let (tx, _) = mpsc::channel();
        assert!(!bridge.register("late".into(), tx, &flag));
    }
}

/// Avoid Finder automation/permission prompts for local agent file operations.
pub fn trash_file(path: &std::path::Path) -> Result<()> {
    #[cfg(target_os = "macos")]
    {
        use trash::macos::{DeleteMethod, TrashContextExtMacos};
        let mut context = trash::TrashContext::default();
        context.set_delete_method(DeleteMethod::NsFileManager);
        context.delete(path).map_err(err)
    }
    #[cfg(not(target_os = "macos"))]
    {
        trash::delete(path).map_err(err)
    }
}
#[cfg(test)]
mod trash_tests {
    #[test]
    fn agent_trash_does_not_require_finder() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pinway-disposable-mcp-test.txt");
        std::fs::write(&path, "Disposable MCP test file").unwrap();
        super::trash_file(&path).unwrap();
        assert!(!path.exists());
    }
}
