use crate::{arduino::Arduino, projects::{self, err, Result}, releases};
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}};

pub fn directory(storage: &Path, id: &str) -> Result<PathBuf> {
    if !matches!(id, "build" | "display" | "web") { return Err("Невідомий пакет вкладки.".into()); }
    Ok(storage.join("modules").join("shared").join(id))
}

pub fn installed(_storage: &Path, id: &str) -> bool {
    matches!(id, "build" | "display" | "web")
}

pub fn state(storage: &Path, arduino: &Arduino) -> Result<Value> {
    migrate(storage)?;
    arduino.prepare()?;
    let setup = fs::read(storage.join("setup.json")).ok()
        .and_then(|v| serde_json::from_slice::<Value>(&v).ok()).unwrap_or(Value::Null);
    Ok(json!({"version":releases::VERSION,"versionLabel":releases::VERSION_LABEL,"onboarded":setup["complete"] == true,
        "automaticUpdatesSupported":crate::app_update::automatic_updates_supported(),
        "blockedAutomaticVersion":crate::app_update::blocked_version(storage),
        "packs":[
            {"id":"arduino","name":"Arduino AVR","description":"Uno, Nano, Mega та інші AVR-плати","installed":true,"required":true},
            {"id":"esp32","name":"ESP32","description":"ESP32, C3, S3 та інші плати Espressif · близько 6,4 ГБ на диску","installed":arduino.has_esp(),"required":false},
            {"id":"esp8266","name":"ESP8266","description":"ESP8266, NodeMCU, Wemos D1 mini · мережеві плати з обмеженою RAM","installed":arduino.has_esp8266(),"required":false}
        ]}))
}

pub fn module(storage: &Path, id: &str) -> Result<Value> {
    let path = directory(storage, id)?;
    let (javascript,css)=match id {
        "build" => (include_str!("../../.toolchain/addons/build/workspace.js"),include_str!("../../.toolchain/addons/build/workspace.css")),
        "display" => (include_str!("../../.toolchain/addons/display/workspace.js"),include_str!("../../.toolchain/addons/display/workspace.css")),
        "web" => (include_str!("../../.toolchain/addons/web/workspace.js"),include_str!("../../.toolchain/addons/web/workspace.css")),
        _ => return Err("Unknown workspace".into())
    };
    let _=path;
    Ok(json!({"javascript":javascript,"css":css}))
}

// Upgrade the location once; keep large libraries rather than copying each release.
fn migrate(storage:&Path)->Result<()> {
    let root=storage.join("modules");
    if !root.is_dir(){return Ok(());}
    let mut versions=fs::read_dir(&root).map_err(err)?.filter_map(|e|e.ok()).filter_map(|e|{
        let version=semver::Version::parse(&e.file_name().to_string_lossy()).ok()?;
        Some((version,e.path()))
    }).collect::<Vec<_>>();
    versions.sort_by(|a,b|b.0.cmp(&a.0));
    for id in ["build","display"] {
        if directory(storage,id)?.join("installed.json").is_file(){continue;}
        if let Some((_,version))=versions.iter().find(|(_,p)|p.join(id).join("installed.json").is_file()&&p.join(id).join("workspace.js").is_file()) {
            let target=directory(storage,id)?;
            fs::create_dir_all(target.parent().unwrap()).map_err(err)?;
            fs::rename(version.join(id),target).map_err(err)?;
        }
    }
    Ok(())
}

pub fn install(storage: &Path, id: &str, mut progress: impl FnMut(u64, u64)) -> Result<()> {
    let _ = (&mut progress, directory(storage, id)?);
    Ok(())
}

pub fn remove(storage: &Path, id: &str) -> Result<()> {
    let _ = directory(storage, id)?;
    Err("Pinway Build і Pinway Display входять до складу IDE.".into())
}

pub fn finish_setup(storage: &Path) -> Result<()> {
    projects::atomic_write(&storage.join("setup.json"), b"{\"complete\":true}", false)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn unknown_packages_cannot_escape_storage() {
        for id in ["..", "../display", "esp32", "", "code"] { assert!(directory(Path::new("/tmp"), id).is_err()); }
    }
    #[test]
    fn bundled_workspaces_need_no_install_marker() {
        let temp = tempfile::tempdir().unwrap();
        for id in ["build", "display"] {
            assert!(installed(temp.path(), id));
            let workspace = module(temp.path(), id).unwrap();
            assert!(workspace["javascript"].as_str().is_some_and(|source| !source.is_empty()));
            assert!(workspace["css"].as_str().is_some_and(|source| !source.is_empty()));
            assert!(remove(temp.path(), id).is_err());
        }
    }
    #[test]
    fn setup_is_persisted_atomically() {
        let temp = tempfile::tempdir().unwrap(); finish_setup(temp.path()).unwrap();
        let value: Value = serde_json::from_slice(&fs::read(temp.path().join("setup.json")).unwrap()).unwrap();
        assert_eq!(value["complete"], true);
    }
}

#[cfg(test)]
mod persistence_tests {
    use super::*;
    #[test]
    fn migration_keeps_existing_libraries_and_workspaces_stay_bundled() {
        let temp=tempfile::tempdir().unwrap();let storage=temp.path();
        for version in ["0.3.9","0.4.0"] {
            for id in ["build","display"] {
                let root=storage.join("modules").join(version).join(id);
                fs::create_dir_all(root.join("libraries")).unwrap();
                fs::write(root.join("workspace.js"),version).unwrap();
                fs::write(root.join("installed.json"),"{}").unwrap();
                fs::write(root.join("libraries/keep"),b"driver").unwrap();
            }
        }
        migrate(storage).unwrap();migrate(storage).unwrap();
        for id in ["build","display"] {
            assert!(installed(storage,id));
            assert_eq!(fs::read_to_string(directory(storage,id).unwrap().join("workspace.js")).unwrap(),"0.4.0");
            assert_eq!(fs::read(directory(storage,id).unwrap().join("libraries/keep")).unwrap(),b"driver");
        }
        assert!(remove(storage,"build").is_err());migrate(storage).unwrap();
        assert!(installed(storage,"build"));
        assert!(installed(storage,"display"));
    }
}
