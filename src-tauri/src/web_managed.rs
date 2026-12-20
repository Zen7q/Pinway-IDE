//! Compare-and-swap storage for the explicitly reviewed Web generation plan.
use crate::projects::{atomic_write,err,Result};
use serde_json::{json,Value};
use sha2::{Digest,Sha256};
use std::{collections::BTreeMap,fs,path::{Path,PathBuf}};
pub type Files=BTreeMap<String,String>;
const NAMES:[&str;8]=["index.html","panel.css","panel.js","panel.json","runtime.h","runtime.cpp","bindings.h","README.md"];
fn hash(s:&str)->String{format!("{:x}",Sha256::digest(s.as_bytes()))}
fn safe(root:&Path,rel:&str,dir:bool)->Result<PathBuf>{let p=root.join(rel);match fs::symlink_metadata(&p){Ok(m)if m.file_type().is_symlink()||dir&&!m.is_dir()||!dir&&!m.is_file()=>return Err("Небезпечний або несумісний шлях Web.".into()),Err(e)if e.kind()!=std::io::ErrorKind::NotFound=>return Err(err(e)),_=>{}}Ok(p)}
fn check_dirs(root:&Path,create:bool)->Result<()>{for rel in [".pinway","src","src/pinway_web"]{let p=safe(root,rel,true)?;if create&&!p.exists(){fs::create_dir(p).map_err(err)?;}}Ok(())}
fn checked(root:&Path,name:&str)->Result<PathBuf>{let file=name.strip_prefix("src/pinway_web/").ok_or("Некоректний шлях Web.")?;if !NAMES.contains(&file){return Err("Непідтримуваний файл Web.".into());}safe(root,name,false)}
fn read(path:&Path)->Result<Option<String>>{match fs::metadata(path){Ok(m)if m.len()>8*1024*1024=>Err("Файл Web перевищує 8 МБ.".into()),Ok(_)=>fs::read_to_string(path).map(Some).map_err(err),Err(e)if e.kind()==std::io::ErrorKind::NotFound=>Ok(None),Err(e)=>Err(err(e))}}
fn manifest(root:&Path)->Result<Value>{let path=safe(root,".pinway/web-generated.json",false)?;match read(&path)?{Some(text)=>{let value:Value=serde_json::from_str(&text).map_err(err)?;if value["format"]!="pinway.generated-web/1"{return Err("Невідомий manifest Web.".into());}Ok(value)},None=>Ok(Value::Null)}}
fn validate_files(files:&Files)->Result<()>{if files.is_empty()||files.len()>NAMES.len()||files.values().map(|s|s.len()).sum::<usize>()>8*1024*1024{return Err("Некоректний набір файлів Web.".into());}Ok(())}
pub fn preview(root:&Path,files:&Files)->Result<Value>{
 validate_files(files)?;check_dirs(root,false)?;let owned=manifest(root)?;let mut changes=Vec::new();let mut base=BTreeMap::<String,Option<String>>::new();
 for(name,next)in files{let path=checked(root,name)?;let current=read(&path)?;let digest=current.as_deref().map(hash);let manual=current.as_deref().is_some_and(|text|text!=next&&owned["files"][name].as_str()!=digest.as_deref());
  if current.as_deref()!=Some(next){changes.push(json!({"file":name,"current":current,"proposed":next,"manual":manual}));}base.insert(name.clone(),digest);
 }
 Ok(json!({"base":base,"changes":changes}))
}
pub fn apply(root:&Path,files:&Files,base:&Value,confirmed:&[String],source:&Value)->Result<Value>{
 let plan=preview(root,files)?;
 if &plan["base"]!=base{return Err("Файли змінилися після перегляду. Відкрий перегляд змін знову.".into());}
 for change in plan["changes"].as_array().unwrap(){if change["manual"]==true&&!confirmed.iter().any(|name|Some(name.as_str())==change["file"].as_str()){return Err("Ручні зміни потребують окремого підтвердження для кожного файла.".into());}}
 // Validate every output before creating directories or writing any file.
 for name in files.keys(){checked(root,name)?;}
 check_dirs(root,true)?;
 let journal=safe(root,".pinway/web-pending.json",false)?;
 let hashes:BTreeMap<_,_>=files.iter().map(|(n,s)|(n.clone(),hash(s))).collect();
 atomic_write(&journal,&serde_json::to_vec(&json!({"base":base,"next":hashes})).map_err(err)?,journal.exists())?;
 for(name,text)in files{let path=checked(root,name)?;if read(&path)?.as_deref()!=Some(text){atomic_write(&path,text.as_bytes(),path.exists())?;}}
 let path=safe(root,".pinway/web-generated.json",false)?;
 atomic_write(&path,&serde_json::to_vec_pretty(&json!({"format":"pinway.generated-web/1","files":hashes,"source":source})).map_err(err)?,path.exists())?;
 fs::remove_file(journal).map_err(err)?;
 Ok(json!({"ok":true,"files":files.keys().map(|n|root.join(n)).collect::<Vec<_>>()}))
}
#[cfg(test)]mod tests{
 use super::*;
 fn files(text:&str)->Files{Files::from([("src/pinway_web/panel.js".into(),text.into())])}
 #[test]fn preview_is_read_only_and_apply_rejects_stale_or_unconfirmed_manual_edits(){
  let t=tempfile::tempdir().unwrap();let first=files("first");let p=preview(t.path(),&first).unwrap();assert!(!t.path().join("src").exists());apply(t.path(),&first,&p["base"],&[],&Value::Null).unwrap();
  fs::write(t.path().join("src/pinway_web/panel.js"),"manual").unwrap();let next=files("next");assert!(apply(t.path(),&next,&p["base"],&[],&Value::Null).is_err());let p=preview(t.path(),&next).unwrap();assert_eq!(p["changes"][0]["manual"],true);assert!(apply(t.path(),&next,&p["base"],&[],&Value::Null).is_err());assert_eq!(fs::read_to_string(t.path().join("src/pinway_web/panel.js")).unwrap(),"manual");
  apply(t.path(),&next,&p["base"],&["src/pinway_web/panel.js".into()],&Value::Null).unwrap();assert_eq!(fs::read_to_string(t.path().join("src/pinway_web/panel.js")).unwrap(),"next");
 }
 #[test]fn rejects_unexpected_paths_before_writes(){let t=tempfile::tempdir().unwrap();for name in ["../escape","src/pinway_web/../../escape","src/pinway_web/nested/panel.js"]{assert!(preview(t.path(),&Files::from([(name.into(),"x".into())])).is_err());}assert!(!t.path().join("src").exists());}
 #[cfg(unix)]#[test]fn rejects_symlink_ancestors_and_outputs(){let t=tempfile::tempdir().unwrap();let outside=tempfile::tempdir().unwrap();std::os::unix::fs::symlink(outside.path(),t.path().join("src")).unwrap();assert!(preview(t.path(),&files("x")).is_err());}
}
