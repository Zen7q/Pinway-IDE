//! Project-owned LV Studio bundle and guarded LVGL source generation.
use crate::projects::{atomic_write, err, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    path::{Path, PathBuf},
};
const LIMIT: usize = 24 * 1024 * 1024;
fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
fn safe(root: &Path, rel: &str, create: bool) -> Result<PathBuf> {
    let mut path = root.to_path_buf();
    let parts: Vec<_> = rel.split('/').collect();
    for (i, name) in parts.iter().enumerate() {
        if name.is_empty()
            || *name == "."
            || *name == ".."
            || name
                .chars()
                .any(|c| c.is_control() || "\\:<>\"|?*".contains(c))
        {
            return Err("Invalid LVGL path.".into());
        }
        path.push(name);
        let dir = i + 1 < parts.len();
        match fs::symlink_metadata(&path) {
            Ok(m) if m.file_type().is_symlink() || dir && !m.is_dir() || !dir && !m.is_file() => {
                return Err("Unsafe LVGL project path.".into())
            }
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(err(e)),
            Err(_) if dir && create => fs::create_dir(&path).map_err(err)?,
            _ => {}
        }
    }
    Ok(path)
}
fn read(root: &Path, name: &str) -> Result<Value> {
    let p = safe(root, name, false)?;
    if !p.exists() {
        return Ok(Value::Null);
    }
    if fs::metadata(&p).map_err(err)?.len() > 32 * 1024 * 1024 {
        return Err("LVGL document exceeds 32 MB.".into());
    }
    serde_json::from_slice(&fs::read(p).map_err(err)?).map_err(err)
}
pub fn load(root: &Path) -> Result<Value> {
    read(root, ".pinway/display-lvgl.json")
}
pub fn save(root: &Path, doc: &Value, base: &Value) -> Result<()> {
    if doc["format"] != "pinway.lvstudio/1"
        || !matches!(doc["engine"].as_str(), Some("lvgl" | "classic"))
    {
        return Err("Invalid LVGL document.".into());
    }
    let data = doc["data"].as_str().ok_or("Missing LVGL bundle.")?;
    if data.len() > LIMIT * 4 / 3 + 4 || STANDARD.decode(data).map_err(err)?.len() > LIMIT {
        return Err("LVGL project exceeds 24 MB.".into());
    }
    if &load(root)? != base {
        return Err("Display changed on disk. Reopen the project before saving.".into());
    }
    let bytes=serde_json::to_vec(doc).map_err(err)?;
    if bytes.len()>32*1024*1024{return Err("LVGL document exceeds 32 MB.".into());}
    let p = safe(root, ".pinway/display-lvgl.json", true)?;
    atomic_write(&p, &bytes, p.exists())
}
pub fn generate(root: &Path, input: &Value) -> Result<Value> {
    let list = input["files"]
        .as_array()
        .filter(|v| !v.is_empty() && v.len() <= 1024)
        .ok_or("Invalid LVGL output.")?;
    let owned = read(root, ".pinway/lvgl-generated.json")?;
    let mut files = BTreeMap::new();
    let mut conflicts = Vec::new();
    let mut total = 0;
    let mut preserve = HashSet::new();
    for file in list {
        let rel = file["path"].as_str().ok_or("Invalid LVGL filename.")?;
        if !["c", "cpp", "h", "hpp", "txt", "md", "json", "bin", "png", "jpg", "jpeg", "gif", "bmp", "webp", "ttf", "otf"]
            .iter()
            .any(|ext| rel.ends_with(&format!(".{ext}")))
        {
            return Err("Unsupported LVGL output file.".into());
        }
        let name = format!("src/pinway_lvgl/{rel}");
        let path = safe(root, &name, false)?;
        let bytes = STANDARD
            .decode(file["content"].as_str().ok_or("Missing output data.")?)
            .map_err(err)?;
        total += bytes.len();
        if total > LIMIT {
            return Err("LVGL output exceeds 24 MB.".into());
        }
        if path.exists() {
            let old = fs::read(&path).map_err(err)?;
            if file["overwrite"] == false {
                preserve.insert(name);
                continue;
            }
            if old != bytes && owned["files"][&name].as_str() != Some(hash(&old).as_str()) {
                conflicts.push(name.clone());
            }
        }
        if files.insert(name, bytes).is_some() {
            return Err("Duplicate LVGL output path.".into());
        }
    }
    if !conflicts.is_empty() {
        return Ok(json!({"ok":false,"conflicts":conflicts}));
    }
    // Validate stale files before touching outputs. Never remove a user's edited file.
    let mut stale = Vec::new();
    if let Some(old) = owned["files"].as_object() {
        for (name, digest) in old {
            if files.contains_key(name)
                || preserve.contains(name)
                || !name.starts_with("src/pinway_lvgl/")
            {
                continue;
            }
            let path = safe(root, name, false)?;
            if path.exists()
                && digest.as_str() == Some(hash(&fs::read(&path).map_err(err)?).as_str())
            {
                stale.push(path);
            }
        }
    }
    let mut hashes = BTreeMap::new();
    for (name, bytes) in &files {
        let path = safe(root, name, true)?;
        atomic_write(&path, bytes, path.exists())?;
        hashes.insert(name.clone(), hash(bytes));
    }
    for path in stale {
        fs::remove_file(path).map_err(err)?;
    }
    let manifest = safe(root, ".pinway/lvgl-generated.json", true)?;
    atomic_write(
        &manifest,
        &serde_json::to_vec(&json!({"format":"pinway.lvgl-generated/1","files":hashes}))
            .map_err(err)?,
        manifest.exists(),
    )?;
    Ok(
        json!({"ok":true,"files":files.keys().map(|n|root.join(n)).collect::<Vec<_>>(),"entry":root.join("src/pinway_lvgl/ui.c")}),
    )
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bundle_conflicts_and_generation() {
        let t = tempfile::tempdir().unwrap();
        let d = json!({"format":"pinway.lvstudio/1","engine":"lvgl","data":STANDARD.encode("{}")});
        save(t.path(), &d, &Value::Null).unwrap();
        assert_eq!(load(t.path()).unwrap(), d);
        assert!(save(t.path(), &d, &Value::Null).is_err());
        let p = json!({"files":[{"path":"ui.c","content":STANDARD.encode("/* LVGL */"),"overwrite":true}]});
        assert_eq!(generate(t.path(), &p).unwrap()["ok"], true);
        fs::write(t.path().join("src/pinway_lvgl/ui.c"), "manual").unwrap();
        assert_eq!(generate(t.path(), &p).unwrap()["ok"], false);
        assert_eq!(
            fs::read_to_string(t.path().join("src/pinway_lvgl/ui.c")).unwrap(),
            "manual"
        );
    }
    #[test]
    fn traversal_is_rejected() {
        let t = tempfile::tempdir().unwrap();
        let p = json!({"files":[{"path":"../../../escape.c","content":"","overwrite":true}]});
        assert!(generate(t.path(), &p).is_err());
        assert!(!t.path().join("src").exists());
    }
    #[test]
    fn user_event_files_survive_regeneration() {
        let t = tempfile::tempdir().unwrap();
        let p = json!({"files":[{"path":"ui_events.c","content":STANDARD.encode("stub"),"overwrite":false},{"path":"screens/home.c","content":STANDARD.encode("screen"),"overwrite":true}]});
        generate(t.path(), &p).unwrap();
        generate(t.path(), &p).unwrap();
        assert_eq!(
            fs::read_to_string(t.path().join("src/pinway_lvgl/ui_events.c")).unwrap(),
            "stub"
        );
        fs::write(t.path().join("src/pinway_lvgl/ui_events.c"), "my handlers").unwrap();
        generate(t.path(), &p).unwrap();
        assert_eq!(
            fs::read_to_string(t.path().join("src/pinway_lvgl/ui_events.c")).unwrap(),
            "my handlers"
        );
    }
    #[cfg(unix)]
    #[test]
    fn symlink_ancestors_are_rejected() {
        let t = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path(), t.path().join("src")).unwrap();
        let p = json!({"files":[{"path":"ui.c","content":"","overwrite":true}]});
        assert!(generate(t.path(), &p).is_err());
    }
}
