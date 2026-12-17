use crate::{arduino::Arduino, projects::{self, err, Result}, releases};
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}};

pub fn directory(storage: &Path, id: &str) -> Result<PathBuf> {
    if !matches!(id, "build" | "display") { return Err("Невідомий пакет вкладки.".into()); }
    Ok(storage.join("modules").join("shared").join(id))
}

pub fn installed(storage: &Path, id: &str) -> bool {
    directory(storage, id).is_ok_and(|p| p.join("workspace.js").is_file() && p.join("installed.json").is_file())
}

pub fn state(storage: &Path, arduino: &Arduino) -> Result<Value> {
    migrate(storage)?;
    arduino.prepare()?;
    let setup = fs::read(storage.join("setup.json")).ok()
        .and_then(|v| serde_json::from_slice::<Value>(&v).ok()).unwrap_or(Value::Null);
    Ok(json!({"version":releases::VERSION,"versionLabel":releases::VERSION_LABEL,"onboarded":setup["complete"] == true,
        "packs":[
            {"id":"arduino","name":"Arduino AVR","description":"Uno, Nano, Mega та інші AVR-плати","installed":true,"required":true},
            {"id":"esp32","name":"ESP32","description":"ESP32, C3, S3 та інші плати Espressif · близько 6,4 ГБ на диску","installed":arduino.has_esp(),"required":false},
            {"id":"build","name":"Pinway Build","description":"Схеми, макетні плати та PCB","installed":installed(storage,"build"),"required":false},
            {"id":"display","name":"Pinway Display","description":"Редактор інтерфейсів і бібліотеки дисплеїв · близько 271 МБ на диску","installed":installed(storage,"display"),"required":false}
        ]}))
}

pub fn module(storage: &Path, id: &str) -> Result<Value> {
    let path = directory(storage, id)?;
    if !installed(storage, id) { return Err("Спочатку встановіть пакет вкладки.".into()); }
    if id=="display"{ensure_libraries(storage,|_,_|{})?;}
    let (javascript,css)=match id {
        "build" => (include_str!("../../.toolchain/addons/build/workspace.js"),include_str!("../../.toolchain/addons/build/workspace.css")),
        "display" => (include_str!("../../.toolchain/addons/display/workspace.js"),include_str!("../../.toolchain/addons/display/workspace.css")),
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
        if installed(storage,id)||root.join(format!("{id}.disabled")).exists(){continue;}
        if let Some((_,version))=versions.iter().find(|(_,p)|p.join(id).join("installed.json").is_file()&&p.join(id).join("workspace.js").is_file()) {
            let target=directory(storage,id)?;
            fs::create_dir_all(target.parent().unwrap()).map_err(err)?;
            fs::rename(version.join(id),target).map_err(err)?;
        }
    }
    Ok(())
}

fn ensure_libraries(storage:&Path,mut progress:impl FnMut(u64,u64))->Result<()> {
    let root=directory(storage,"display")?.join("libraries");
    fs::create_dir_all(&root).map_err(err)?;
    let lock:Value=serde_json::from_str(include_str!("../../config/display-libraries.lock.json")).map_err(err)?;
    let previous:Value=fs::read(root.join("manifest.json")).ok().and_then(|b|serde_json::from_slice(&b).ok()).unwrap_or(Value::Null);
    for lib in lock["libraries"].as_array().ok_or("Invalid library catalog")? {
        let id=lib["id"].as_str().ok_or("Invalid library ID")?;
        let target=root.join(id);
        let unchanged=previous["libraries"].as_array().is_some_and(|libs|libs.iter().any(|old|old["id"]==id&&old["tree_sha256"]==lib["tree_sha256"]));
        let complete=lib["headers"].as_array().is_some_and(|headers|headers.iter().all(|h|h.as_str().is_some_and(|h|target.join(h).is_file())));
        if unchanged&&complete {continue;}
        let stage=tempfile::tempdir_in(&root).map_err(err)?;
        let archive=stage.path().join("source.zip");
        releases::download_library(lib,&archive,&mut progress)?;
        let extracted=stage.path().join("content");fs::create_dir(&extracted).map_err(err)?;
        extract(&archive,&extracted)?;
        let entries=fs::read_dir(&extracted).map_err(err)?.collect::<std::io::Result<Vec<_>>>().map_err(err)?;
        if entries.len()!=1||!entries[0].path().is_dir(){return Err("Invalid library archive".into());}
        let source=entries[0].path();
        for header in lib["headers"].as_array().unwrap(){if !source.join(header.as_str().unwrap()).is_file(){return Err("Incomplete display library".into());}}
        if target.exists(){fs::remove_dir_all(&target).map_err(err)?;}
        fs::rename(source,target).map_err(err)?;
    }
    projects::atomic_write(&root.join("manifest.json"),&serde_json::to_vec(&lock).map_err(err)?,false)
}

fn extract(archive: &Path, destination: &Path) -> Result<()> {
    let mut zip = zip::ZipArchive::new(fs::File::open(archive).map_err(err)?).map_err(err)?;
    let mut total = 0u64;
    if zip.len() > 30000 { return Err("У пакеті забагато файлів.".into()); }
    for index in 0..zip.len() {
        let mut entry = zip.by_index(index).map_err(err)?;
        let relative = entry.enclosed_name().ok_or("Небезпечний шлях у пакеті.")?;
        if entry.unix_mode().is_some_and(|mode| mode & 0o170000 == 0o120000) {
            return Err("Посилання у пакетах не підтримуються.".into());
        }
        total = total.checked_add(entry.size()).ok_or("Завеликий пакет.")?;
        if total > 512 * 1024 * 1024 { return Err("Розпакований пакет перевищує 512 МБ.".into()); }
        let target = destination.join(relative);
        if entry.is_dir() { fs::create_dir_all(target).map_err(err)?; continue; }
        fs::create_dir_all(target.parent().ok_or("Некоректний шлях.")?).map_err(err)?;
        let mut file = fs::File::create(target).map_err(err)?;
        std::io::copy(&mut entry, &mut file).map_err(err)?;
    }
    Ok(())
}

pub fn install(storage: &Path, id: &str, mut progress: impl FnMut(u64, u64)) -> Result<()> {
    let target = directory(storage, id)?;
    let disabled=storage.join(format!("modules/{id}.disabled"));
    if disabled.exists(){fs::remove_file(disabled).map_err(err)?;}
    if installed(storage, id) { return Ok(()); }
    fs::create_dir_all(&target).map_err(err)?;
    if id=="display" { ensure_libraries(storage,&mut progress)?; }
    projects::atomic_write(&target.join("workspace.js"),b"// Workspace bundled with Pinway IDE",false)?;
    projects::atomic_write(&target.join("installed.json"),b"{\"shared\":true}",false)?;
    Ok(())
}

pub fn remove(storage: &Path, id: &str) -> Result<()> {
    let path = directory(storage, id)?;
    projects::atomic_write(&storage.join(format!("modules/{id}.disabled")),b"",false)?;
    if path.exists() { fs::remove_dir_all(path).map_err(err)?; }
    Ok(())
}

pub fn finish_setup(storage: &Path) -> Result<()> {
    projects::atomic_write(&storage.join("setup.json"), b"{\"complete\":true}", false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use zip::write::SimpleFileOptions;
    use std::io::Write;
    #[test]
    fn unknown_packages_cannot_escape_storage() {
        for id in ["..", "../display", "esp32", "", "code"] { assert!(directory(Path::new("/tmp"), id).is_err()); }
    }
    #[test]
    fn extraction_rejects_traversal() {
        let temp = tempfile::tempdir().unwrap();
        let archive = temp.path().join("test.zip");
        let mut zip = zip::ZipWriter::new(fs::File::create(&archive).unwrap());
        zip.start_file("../outside", SimpleFileOptions::default()).unwrap();
        zip.write_all(b"bad").unwrap(); zip.finish().unwrap();
        let destination = temp.path().join("stage"); fs::create_dir(&destination).unwrap();
        assert!(extract(&archive, &destination).is_err());
        assert!(!temp.path().join("outside").exists());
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
    fn migration_keeps_libraries_and_removal_stays_removed() {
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
        remove(storage,"build").unwrap();migrate(storage).unwrap();
        assert!(!installed(storage,"build"));
        assert!(installed(storage,"display"));
    }
}
