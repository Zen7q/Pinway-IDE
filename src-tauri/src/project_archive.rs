//! Portable .pw projects: firmware, project-owned workspace documents and artwork.
use crate::projects::{self, err, Project, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
};
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};
pub fn supports(path: &Path) -> bool {
    path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("pw"))
}
const LIMIT: u64 = 128 * 1024 * 1024;
const FILE_LIMIT: u64 = 32 * 1024 * 1024;
const MANIFEST: &str = "pinway-project.json";
#[derive(Serialize, Deserialize)]
struct Manifest {
    format: String,
    name: String,
    primary: String,
    #[serde(default)]
    preferences: Value,
    #[serde(default = "code_workspace")]
    workspace: String,
}
fn code_workspace() -> String {
    "code".into()
}
fn workspace(value: &str) -> String {
    if matches!(value, "build" | "display" | "web") {
        value.into()
    } else {
        code_workspace()
    }
}
fn component(name: &str) -> bool {
    let device = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    !name.is_empty()
        && name.len() <= 180
        && !matches!(name, "." | "..")
        && !name.ends_with(['.', ' '])
        && !name
            .chars()
            .any(|c| c.is_control() || "/\\:<>\"|?*".contains(c))
        && !matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        && !(device.len() == 4
            && (device.starts_with("COM") || device.starts_with("LPT"))
            && matches!(device.as_bytes()[3], b'1'..=b'9'))
}
fn safe_relative(value: &str) -> bool {
    !value.is_empty() && value.split('/').all(component)
}
fn ignored(name: &str, metadata: bool) -> bool {
    if metadata {
        return !matches!(
            name,
            "circuit.json" | "display-lvgl.json" | "lvgl-generated.json" | "web.json" | "web-generated.json"
        );
    }
    name.starts_with('.') && name != ".pinway"
        || matches!(
            name,
            "node_modules" | "target" | "build" | "dist" | "__pycache__"
        )
        || supports(Path::new(name))
        || name.ends_with(".bak")
}
fn inventory(root: &Path) -> Result<Vec<PathBuf>> {
    fn walk(root: &Path, dir: &Path, files: &mut Vec<PathBuf>, total: &mut u64) -> Result<()> {
        for item in fs::read_dir(dir).map_err(err)? {
            let item = item.map_err(err)?;
            let name = item.file_name().to_string_lossy().into_owned();
            if ignored(&name, dir == root.join(".pinway")) {
                continue;
            }
            if !component(&name) {
                return Err("A project filename cannot be used in a portable project.".into());
            }
            let meta = fs::symlink_metadata(item.path()).map_err(err)?;
            if meta.file_type().is_symlink() {
                return Err("Portable projects cannot include symbolic links. Copy the linked files into the project first.".into());
            }
            if meta.is_dir() {
                walk(root, &item.path(), files, total)?;
            } else if meta.is_file() {
                *total = total
                    .checked_add(meta.len())
                    .ok_or("Project is too large.")?;
                if meta.len() > FILE_LIMIT || *total > LIMIT || files.len() >= 4096 {
                    return Err("Project exceeds the portable project limit (128 MB / 4,096 files / 32 MB per file).".into());
                }
                files.push(item.path());
            }
        }
        Ok(())
    }
    let mut result = Vec::new();
    walk(root, root, &mut result, &mut 0)?;
    result.sort();
    Ok(result)
}
pub fn fingerprint(path: &Path) -> Result<String> {
    let meta = fs::metadata(path).map_err(err)?;
    if !meta.is_file() || meta.len() > LIMIT {
        return Err("Choose a regular .pw project file below 128 MB.".into());
    }
    let mut file = fs::File::open(path).map_err(err)?;
    let mut digest = Sha256::new();
    let mut bytes = [0; 65536];
    loop {
        let count = file.read(&mut bytes).map_err(err)?;
        if count == 0 {
            break;
        }
        digest.update(&bytes[..count]);
    }
    Ok(format!("{:x}", digest.finalize()))
}
pub fn export(project: &Project, destination: &Path, preferences: Value, view: &str) -> Result<()> { export_impl(project,destination,preferences,view,true) }
pub fn export_new(project:&Project,destination:&Path,preferences:Value,view:&str)->Result<()> { export_impl(project,destination,preferences,view,false) }
fn export_impl(project: &Project, destination: &Path, preferences: Value, view: &str,replace:bool) -> Result<()> {
    if !supports(destination) {return Err("Use a .pw Pinway project.".into());}
    if !component(&project.name) || serde_json::to_vec(&preferences).map_err(err)?.len() > 65536 {
        return Err("Invalid project metadata.".into());
    }
    let files = inventory(&project.root)?;
    let mut aliases = HashSet::new();
    for file in &files {
        if !aliases.insert(
            file.strip_prefix(&project.root)
                .map_err(err)?
                .to_string_lossy()
                .to_lowercase(),
        ) {
            return Err(
                "Project filenames differ only by letter case. Rename them before exporting."
                    .into(),
            );
        }
    }
    let primary = project
        .primary
        .strip_prefix(&project.root)
        .map_err(err)?
        .to_str()
        .ok_or("Invalid primary filename.")?
        .replace('\\', "/");
    let manifest = Manifest {
        format: "pinway.project/1".into(),
        name: project.name.clone(),
        primary,
        preferences,
        workspace: workspace(view),
    };
    let mut temporary = tempfile::NamedTempFile::new_in(
        destination
            .parent()
            .ok_or("Choose a project destination.")?,
    )
    .map_err(err)?;
    if destination.exists() {
        temporary
            .as_file()
            .set_permissions(fs::metadata(destination).map_err(err)?.permissions())
            .map_err(err)?;
    }
    {
        let mut zip = ZipWriter::new(temporary.as_file_mut());
        let options = SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated)
            .unix_permissions(0o644);
        zip.start_file(MANIFEST, options).map_err(err)?;
        zip.write_all(&serde_json::to_vec(&manifest).map_err(err)?)
            .map_err(err)?;
        for path in files {
            let relative = path
                .strip_prefix(&project.root)
                .map_err(err)?
                .to_str()
                .ok_or("Invalid project filename.")?
                .replace('\\', "/");
            if !safe_relative(&relative) {
                return Err("Invalid project filename.".into());
            }
            zip.start_file(format!("project/{relative}"), options)
                .map_err(err)?;
            let mut file = fs::File::open(&path).map_err(err)?;
            if std::io::copy(
                &mut std::io::Read::by_ref(&mut file).take(FILE_LIMIT + 1),
                &mut zip,
            )
            .map_err(err)?
                > FILE_LIMIT
            {
                return Err("A file grew beyond the export limit. Try exporting again.".into());
            }
        }
        zip.finish().map_err(err)?;
    }
    temporary.as_file().sync_all().map_err(err)?;
    if replace { temporary.persist(destination).map_err(err)?; } else { temporary.persist_noclobber(destination).map_err(err)?; }
    Ok(())
}
pub fn open(path: &Path, storage: &Path) -> Result<Project> {
    if !supports(path) {return Err("Use a .pw Pinway project.".into());}
    let archive = fs::canonicalize(path).map_err(err)?;
    if fs::metadata(&archive).map_err(err)?.len() > LIMIT {
        return Err("The .pw project exceeds 128 MB.".into());
    }
    let hash = fingerprint(&archive)?;
    let mut zip = ZipArchive::new(fs::File::open(&archive).map_err(err)?)
        .map_err(|_| "This is not a valid Pinway .pw project.".to_string())?;
    if zip.len() > 4097 {
        return Err("The project contains too many files.".into());
    }
    let manifest: Manifest = {
        let entry = zip
            .by_name(MANIFEST)
            .map_err(|_| "The .pw project has no Pinway manifest.".to_string())?;
        if entry.size() > 65536 {
            return Err("The project manifest is too large.".into());
        }
        serde_json::from_reader(entry.take(65537))
            .map_err(|_| "Invalid Pinway project manifest.".to_string())?
    };
    if manifest.format != "pinway.project/1"
        || !component(&manifest.name)
        || !safe_relative(&manifest.primary)
        || Path::new(&manifest.primary)
            .extension()
            .and_then(|s| s.to_str())
            != Some("ino")
    {
        return Err("Unsupported Pinway project format.".into());
    }
    let mut names = HashSet::new();
    let mut total = 0;
    for i in 0..zip.len() {
        let entry = zip.by_index(i).map_err(err)?;
        let name = entry.name().trim_end_matches('/');
        if !names.insert(name.to_lowercase())
            || entry.unix_mode().is_some_and(|m| m & 0o170000 == 0o120000)
            || entry.size() > FILE_LIMIT
        {
            return Err("Duplicate, linked or oversized file in the .pw project.".into());
        }
        if name != MANIFEST
            && name != "project"
            && !name.strip_prefix("project/").is_some_and(safe_relative)
        {
            return Err("Unsafe path in the .pw project.".into());
        }
        total += entry.size();
        if total > LIMIT {
            return Err("The unpacked project exceeds 128 MB.".into());
        }
    }
    let parent = storage.join("projects");
    fs::create_dir_all(&parent).map_err(err)?;
    let staging = tempfile::Builder::new()
        .prefix("pw-")
        .tempdir_in(&parent)
        .map_err(err)?;
    let root = staging.path().join(&manifest.name);
    fs::create_dir(&root).map_err(err)?;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(err)?;
        let Some(relative) = entry.name().strip_prefix("project/").map(str::to_string) else {
            continue;
        };
        if relative.is_empty() {
            continue;
        }
        let target = root.join(&relative);
        if entry.is_dir() {
            fs::create_dir_all(&target).map_err(err)?;
            continue;
        }
        fs::create_dir_all(target.parent().ok_or("Invalid project path.")?).map_err(err)?;
        let size = entry.size();
        let mut output = fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(target)
            .map_err(err)?;
        if std::io::copy(&mut (&mut entry).take(FILE_LIMIT + 1), &mut output).map_err(err)? != size
        {
            return Err("Corrupt project entry.".into());
        }
    }
    let mut project = projects::open(&root.join(&manifest.primary))?;
    project.archive = Some(archive);
    project.archive_hash = Some(hash);
    project.preferences = manifest.preferences;
    project.workspace = Some(workspace(&manifest.workspace));
    project.contains = [("build", "circuit.json"), ("display", "display-lvgl.json"), ("web", "web.json")]
        .into_iter()
        .filter(|(_, file)| root.join(".pinway").join(file).is_file())
        .map(|(id, _)| id.to_string())
        .collect();
    let _ = staging.keep();
    Ok(project)
}
/// Save a surviving working copy when its original archive has disappeared.
pub fn save_as(project: &Project, destination: &Path, preferences: Value, view: &str) -> Result<Project> {
    export(project, destination, preferences.clone(), view)?;
    let mut result = project.clone();
    result.archive = Some(fs::canonicalize(destination).map_err(err)?);
    result.archive_hash = Some(fingerprint(destination)?);
    result.preferences = preferences;
    result.workspace = Some(workspace(view));
    result.contains = [("build", "circuit.json"), ("display", "display-lvgl.json"), ("web", "web.json")]
        .into_iter().filter(|(_, file)| project.root.join(".pinway").join(file).is_file())
        .map(|(id, _)| id.to_string()).collect();
    Ok(result)
}
pub fn save(project: &Project, preferences: Value, view: &str) -> Result<Project> {
    let path = project
        .archive
        .as_ref()
        .ok_or("Export this project as .pw first.")?;
    let original_hash = fingerprint(path).map_err(|_| {
        "Cannot read the original project file. Use Export project to save a separate copy.".to_string()
    })?;
    if project.archive_hash.as_deref() != Some(original_hash.as_str()) {
        return Err(
            "The project file changed outside Pinway. Use Export project to save a separate copy."
                .into(),
        );
    }
    export(project, path, preferences.clone(), view)?;
    let mut result = project.clone();
    result.archive_hash = Some(fingerprint(path)?);
    result.preferences = preferences;
    result.contains = [("build", "circuit.json"), ("display", "display-lvgl.json"), ("web", "web.json")]
        .into_iter()
        .filter(|(_, file)| project.root.join(".pinway").join(file).is_file())
        .map(|(id, _)| id.to_string())
        .collect();
    result.workspace = Some(workspace(view));
    Ok(result)
}
pub fn discard(project: &Project, storage: &Path) -> Result<Project> {
    let path = project
        .archive
        .as_ref()
        .ok_or("This project is not a Pinway document.")?;
    // There is no saved document to restore when its source has disappeared.
    // Keep the working copy on disk so "Don't save" can leave the project safely.
    if !path.exists() { return Ok(project.clone()); }
    let root = fs::canonicalize(&project.root).map_err(err)?;
    let managed = fs::canonicalize(storage.join("projects")).map_err(err)?;
    if !root.starts_with(&managed) {
        return Err("Only a managed Pinway working copy can be restored.".into());
    }
    let mut restored = open(path, storage)?;
    let primary = restored
        .primary
        .strip_prefix(&restored.root)
        .map_err(err)?
        .to_path_buf();
    let selected = restored
        .selected
        .strip_prefix(&restored.root)
        .map_err(err)?
        .to_path_buf();
    let stash = tempfile::Builder::new()
        .prefix("discarded-")
        .tempdir_in(&managed)
        .map_err(err)?;
    let backup = stash.path().join(&project.name);
    fs::rename(&root, &backup).map_err(err)?;
    if let Err(error) = fs::rename(&restored.root, &root) {
        let _ = fs::rename(&backup, &root);
        return Err(err(error));
    }
    let _ = stash.keep();
    restored.root = root.clone();
    restored.primary = root.join(primary);
    restored.selected = root.join(selected);
    Ok(restored)
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn portable_roundtrip_preserves_firmware_workspaces_assets_and_saves() {
        let temp = tempfile::tempdir().unwrap();
        let project =
            projects::create(temp.path(), "Demo", "void setup() {}\nvoid loop() {}\n").unwrap();
        fs::create_dir(project.root.join(".pinway")).unwrap();
        fs::create_dir(project.root.join("src")).unwrap();
        for (name, data) in [
            (
                ".pinway/circuit.json",
                r#"{"customBoards":[{"image":"data:image/png;base64,art"}]}"#,
            ),
            (".pinway/display-lvgl.json", r#"{"format":"pinway.lvstudio/1","engine":"lvgl","data":"cHJvamVjdC1hbmQtYXNzZXRz"}"#),
            (".pinway/web.json", r#"{"format":"pinway.web/1","pages":[]}"#),
            ("src/helper.h", "#define VALUE 1"),
            (".env", "secret"),
        ] {
            fs::write(project.root.join(name), data).unwrap();
        }
        let archive = temp.path().join("Example.pw");
        let prefs = json!({"board":"esp32:esp32:esp32c3"});
        export(&project, &archive, prefs.clone(), "build").unwrap();
        let storage = temp.path().join("storage");
        let imported = open(&archive, &storage).unwrap();
        assert_eq!(imported.preferences, prefs);
        assert_eq!(imported.contains, vec!["build", "display", "web"]);
        assert_eq!(fs::read(imported.root.join(".pinway/web.json")).unwrap(), fs::read(project.root.join(".pinway/web.json")).unwrap());
        assert_eq!(fs::read(imported.root.join(".pinway/display-lvgl.json")).unwrap(),fs::read(project.root.join(".pinway/display-lvgl.json")).unwrap());
        assert!(!imported.root.join(".env").exists());
        fs::write(&imported.primary, "updated firmware").unwrap();
        let saved = save(&imported, prefs.clone(), "display").unwrap();
        let reopened = open(&archive, &storage).unwrap();
        assert_eq!(
            fs::read_to_string(&reopened.primary).unwrap(),
            "updated firmware"
        );
        assert_eq!(reopened.workspace.as_deref(), Some("display"));
        assert!(save(&imported, prefs, "code").is_err());
        assert_ne!(saved.archive_hash, imported.archive_hash);
        fs::write(&reopened.primary, "discard this edit").unwrap();
        let restored = discard(&reopened, &storage).unwrap();
        assert_eq!(restored.primary, reopened.primary);
        assert_eq!(
            fs::read_to_string(&restored.primary).unwrap(),
            "updated firmware"
        );
    }
    #[test]
    fn missing_archive_can_be_saved_to_a_new_location_and_saved_again() {
        let temp = tempfile::tempdir().unwrap();
        let project = projects::create(temp.path(), "Recovered", "original firmware").unwrap();
        let old = temp.path().join("Original.pw");
        export(&project, &old, Value::Null, "code").unwrap();
        let working = open(&old, &temp.path().join("storage")).unwrap();
        assert!(supports(&old));
        fs::remove_file(&old).unwrap();
        fs::write(&working.primary, "edited firmware").unwrap();
        assert!(save(&working, Value::Null, "code").is_err());
        let preserved = discard(&working, &temp.path().join("storage")).unwrap();
        assert_eq!(preserved.root, working.root);
        assert_eq!(fs::read_to_string(&preserved.primary).unwrap(), "edited firmware");
        let destination = temp.path().join("Recovered.pw");
        let rebound = save_as(&working, &destination, Value::Null, "build").unwrap();
        assert!(!old.exists());
        assert_eq!(rebound.archive.as_ref().unwrap(), &fs::canonicalize(&destination).unwrap());
        let saved = save(&rebound, Value::Null, "code").unwrap();
        let reopened = open(saved.archive.as_ref().unwrap(), &temp.path().join("reopened")).unwrap();
        assert_eq!(fs::read_to_string(reopened.primary).unwrap(), "edited firmware");
    }
    #[test]
    fn only_pw_projects_are_supported() {
        assert!(supports(Path::new("Example.PW")));
        assert!(!supports(Path::new("Old.pv")));
        assert!(!supports(Path::new("Sketch.ino")));
        assert!(ignored("nested.pw",false));
        assert!(ignored("display.json",true));
        let temp=tempfile::tempdir().unwrap();
        let project=projects::create(temp.path(),"FormatCheck","firmware").unwrap();
        let current=temp.path().join("Current.pw");
        export(&project,&current,Value::Null,"code").unwrap();
        let old=temp.path().join("Old.pv");
        fs::copy(&current,&old).unwrap();
        assert!(open(&old,&temp.path().join("storage")).is_err());
        assert!(export(&project,&old,Value::Null,"code").is_err());
        assert_eq!(fs::read(&old).unwrap(),fs::read(&current).unwrap());
    }
    #[test]
    fn malicious_archive_cannot_escape_or_overwrite_case_aliases() {
        let temp = tempfile::tempdir().unwrap();
        for bad in [
            "project/../../escape.ino",
            "project/C:/escape.ino",
            "project/Demo.ino",
            "project/demo.ino",
            "project/NUL.txt",
        ] {
            let path = temp.path().join("Bad.pw");
            let mut zip = ZipWriter::new(fs::File::create(&path).unwrap());
            let opts = SimpleFileOptions::default();
            zip.start_file(MANIFEST, opts).unwrap();
            zip.write_all(br#"{"format":"pinway.project/1","name":"Demo","primary":"Demo.ino"}"#)
                .unwrap();
            zip.start_file("project/Demo.ino", opts).unwrap();
            zip.write_all(b"code").unwrap();
            if zip.start_file(bad, opts).is_ok() {
                zip.write_all(b"bad").unwrap();
                zip.finish().unwrap();
                assert!(open(&path, temp.path()).is_err());
            }
        }
        assert!(!temp.path().join("escape.ino").exists());
    }
}
