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
        || doc["engine"] != "lvgl"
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

/// Read/replace the JSON inside a live editor snapshot, retaining embedded assets.
/// No archive entries are ever extracted to the host filesystem.
pub fn document(input:&Value)->Result<Value>{
 use std::io::{Cursor,Read,Write};
 let encoded=input["data"].as_str().ok_or("Missing Display snapshot")?;
 if encoded.len()>LIMIT*4/3+4{return Err("Display snapshot exceeds 24 MB".into());}
 let bytes=STANDARD.decode(encoded).map_err(err)?;
 let mut entries=Vec::new();
 if bytes.starts_with(b"PK\x03\x04"){
  let mut archive=zip::ZipArchive::new(Cursor::new(&bytes)).map_err(err)?;
  if archive.len()>1024{return Err("Too many Display assets".into());}
  let mut total=0;let mut names=HashSet::new();
  for i in 0..archive.len(){let mut entry=archive.by_index(i).map_err(err)?;
   if entry.is_dir(){continue;}
   let name=entry.name().to_string();
   if entry.enclosed_name().is_none()||name.contains('\\')||!names.insert(name.clone())||entry.size()>LIMIT as u64{return Err("Unsafe Display asset".into());}
   let mut data=Vec::new();entry.by_ref().take((LIMIT+1)as u64).read_to_end(&mut data).map_err(err)?;total+=data.len();if total>LIMIT{return Err("Display assets exceed 24 MB".into());}entries.push((name,data));
  }
 }else{entries.push(("display.lvstudio".to_owned(),bytes));}
 let projects:Vec<usize>=entries.iter().enumerate().filter(|(_,e)|!e.0.contains('/')&&e.0.ends_with(".lvstudio")).map(|(i,_)|i).collect();
 if projects.len()!=1{return Err("Expected one LV Studio project".into());}
 let index=projects[0];let original:Value=serde_json::from_slice(&entries[index].1).map_err(err)?;
 let Some(next)=input.get("document")else{return Ok(original)};
 if !next.is_object()||!next["screens"].is_array()||!next["name"].is_string(){return Err("Invalid LV Studio document".into());}
 entries[index].1=serde_json::to_vec(next).map_err(err)?;
 let result=if entries.len()==1{entries.remove(0).1}else{
  let mut writer=zip::ZipWriter::new(Cursor::new(Vec::new()));
  for(name,data)in entries{writer.start_file(name,zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated)).map_err(err)?;writer.write_all(&data).map_err(err)?;}
  writer.finish().map_err(err)?.into_inner()
 };
 if result.len()>LIMIT{return Err("Display document exceeds 24 MB".into());}
 Ok(json!({"data":STANDARD.encode(result)}))
}

#[cfg(test)]
mod automation_tests{
 use super::*;
 #[test]fn live_document_roundtrip_and_invalid_payload(){
  let original=json!({"format":1,"name":"Panel","screens":[]});let data=STANDARD.encode(serde_json::to_vec(&original).unwrap());
  assert_eq!(document(&json!({"data":data})).unwrap(),original);
  let replacement=json!({"format":1,"name":"New","screens":[{"id":1,"kind":"screen","name":"home"}]});
  let packed=document(&json!({"data":data,"document":replacement})).unwrap();assert_eq!(document(&packed).unwrap(),replacement);
  assert!(document(&json!({"data":data,"document":{}})).is_err());
 }
 #[test]fn replacement_keeps_embedded_assets_and_rejects_zip_aliases(){
  use std::io::{Cursor,Write};let mut zip=zip::ZipWriter::new(Cursor::new(Vec::new()));
  for(name,data)in [("panel.lvstudio",b"{\"name\":\"Panel\",\"screens\":[]}".as_slice()),("assets/pixel.bin",b"image")]{zip.start_file(name,zip::write::SimpleFileOptions::default()).unwrap();zip.write_all(data).unwrap();}
  let data=STANDARD.encode(zip.finish().unwrap().into_inner());let next=json!({"name":"Changed","screens":[]});let result=document(&json!({"data":data,"document":next})).unwrap();
  let decoded=STANDARD.decode(result["data"].as_str().unwrap()).unwrap();let mut zip=zip::ZipArchive::new(Cursor::new(decoded)).unwrap();let mut asset=String::new();use std::io::Read;zip.by_name("assets/pixel.bin").unwrap().read_to_string(&mut asset).unwrap();assert_eq!(asset,"image");assert_eq!(document(&result).unwrap(),next);
 }
}
