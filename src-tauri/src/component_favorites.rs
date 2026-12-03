//! Personal Build library preferences, separate from project documents.
use crate::{projects, Result};
use std::{collections::BTreeSet, fs, io::ErrorKind, path::Path, sync::Mutex};
static ACCESS: Mutex<()> = Mutex::new(());
fn valid(id:&str)->bool { !id.is_empty() && id.len()<=160 && id.bytes().all(|c|c.is_ascii_alphanumeric()||b"-_:./".contains(&c)) }
fn load(path:&Path)->Result<BTreeSet<String>> {
    match fs::read(path) {
        Ok(bytes)=>{
            let ids:BTreeSet<String>=serde_json::from_slice(&bytes).map_err(projects::err)?;
            if ids.len()>1024||ids.iter().any(|id|!valid(id)){return Err("Invalid component favorites file".into());}
            Ok(ids)
        },
        Err(e) if e.kind()==ErrorKind::NotFound=>Ok(BTreeSet::new()),
        Err(e)=>Err(projects::err(e))
    }
}
pub fn read(storage:&Path)->Result<BTreeSet<String>> {let _lock=ACCESS.lock().unwrap();load(&storage.join("build-favorites.json"))}
pub fn set(storage:&Path,id:&str,enabled:bool)->Result<BTreeSet<String>> {
    if !valid(id){return Err("Invalid component identifier".into());}
    let _lock=ACCESS.lock().unwrap();let path=storage.join("build-favorites.json");let mut ids=load(&path)?;
    if enabled {ids.insert(id.into());}else{ids.remove(id);}
    if ids.len()>1024{return Err("Favorite component limit reached".into());}
    projects::atomic_write(&path,&serde_json::to_vec(&ids).map_err(projects::err)?,false)?;Ok(ids)
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn favorites_persist_across_projects_and_invalid_updates_preserve_the_file(){
  let dir=tempfile::tempdir().unwrap();assert!(read(dir.path()).unwrap().is_empty());
  set(dir.path(),"board-esp32-c3-supermini",true).unwrap();
  set(dir.path(),"photo:custom-1",true).unwrap();set(dir.path(),"board-esp32-c3-supermini",true).unwrap();
  assert_eq!(read(dir.path()).unwrap().len(),2);
  assert!(set(dir.path(),"bad\nidentifier",true).is_err());assert_eq!(read(dir.path()).unwrap().len(),2);
  let ids=set(dir.path(),"photo:custom-1",false).unwrap();assert_eq!(ids.len(),1);
  assert!(ids.contains("board-esp32-c3-supermini"));
 }
}
