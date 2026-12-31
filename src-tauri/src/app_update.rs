//! Stage a verified installer before exiting; the helper only swaps after this PID exits.
use crate::projects::{err,Result};
use std::path::Path;

pub fn automatic_updates_supported() -> bool {
    !cfg!(debug_assertions) && cfg!(any(target_os="macos",target_os="windows"))
        && std::env::var_os("PINWAY_USER_DATA").is_none()
}

pub fn remember_attempt(storage:&Path,installer:&Path)->Result<()> {
    let version=installer.parent().and_then(|p|p.file_name()).and_then(|s|s.to_str()).ok_or("Invalid update version")?;
    semver::Version::parse(version).map_err(err)?;
    let data=serde_json::json!({"from":crate::releases::VERSION,"to":version});
    crate::projects::atomic_write(&storage.join("updates/attempt.json"),&serde_json::to_vec(&data).map_err(err)?,false)
}

pub fn blocked_version(storage:&Path)->Option<String> {
    let file=storage.join("updates/attempt.json");
    let data:serde_json::Value=std::fs::read(&file).ok().and_then(|b|serde_json::from_slice(&b).ok())?;
    if data["from"]==crate::releases::VERSION {return data["to"].as_str().map(str::to_string);}
    let _=std::fs::remove_file(file);
    None
}

pub fn clear_attempt(storage:&Path) {let _=std::fs::remove_file(storage.join("updates/attempt.json"));}

// Preserve a Finder/file-association open request across the updater restart.
pub fn remember_open(storage:&Path,path:Option<&Path>)->Result<()> {
    let file=storage.join("updates/reopen.json");
    if let Some(path)=path {
        std::fs::create_dir_all(file.parent().unwrap()).map_err(err)?;
        crate::projects::atomic_write(&file,&serde_json::to_vec(path).map_err(err)?,false)?;
    }
    Ok(())
}

pub fn take_open(storage:&Path)->Option<std::path::PathBuf> {
    let file=storage.join("updates/reopen.json");
    let path:Option<std::path::PathBuf>=std::fs::read(&file).ok().and_then(|data|serde_json::from_slice(&data).ok());
    let _=std::fs::remove_file(file);
    path.filter(|p|crate::project_archive::supports(p)||p.extension().is_some_and(|s|s.eq_ignore_ascii_case("ino")))
}

#[cfg(target_os="macos")]
fn run(command:&str,args:&[&std::ffi::OsStr])->Result<()> {
    let output=std::process::Command::new(command).args(args).output().map_err(err)?;
    if !output.status.success(){return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());}
    Ok(())
}

#[cfg(target_os="macos")]
pub fn launch(installer:&Path,storage:&Path)->Result<()> {
    use std::{fs,ffi::OsStr,process::{Command,Stdio}};
    let executable=std::env::current_exe().map_err(err)?;
    let target=executable.ancestors().find(|p|p.extension()==Some(OsStr::new("app"))).ok_or("Run the installed Pinway IDE application to update it.")?;
    if target.starts_with("/Volumes") {return Err("Move Pinway IDE to Applications once before using automatic updates.".into());}
    let parent=target.parent().ok_or("Invalid application location")?;
    let stage=tempfile::Builder::new().prefix(".pinway-update-").tempdir_in(parent)
        .map_err(|_|"Pinway cannot write to its installation folder. Move it to a writable Applications folder and retry.".to_string())?;
    let mount=stage.path().join("mount");fs::create_dir(&mount).map_err(err)?;
    run("/usr/bin/hdiutil",&[OsStr::new("attach"),installer.as_os_str(),OsStr::new("-readonly"),OsStr::new("-nobrowse"),OsStr::new("-mountpoint"),mount.as_os_str()])?;
    let source=mount.join("Pinway IDE.app");
    let replacement=stage.path().join("new.app");
    let staged=(||{
        run("/usr/bin/codesign",&[OsStr::new("--verify"),OsStr::new("--deep"),OsStr::new("--strict"),source.as_os_str()])?;
        let plist=source.join("Contents/Info.plist");
        let identity=Command::new("/usr/libexec/PlistBuddy").args([OsStr::new("-c"),OsStr::new("Print :CFBundleIdentifier"),plist.as_os_str()]).output().map_err(err)?;
        if !identity.status.success()||String::from_utf8_lossy(&identity.stdout).trim()!="dev.binio.pinway.tauri"{return Err("The update is not a Pinway IDE application.".into());}
        let version=Command::new("/usr/libexec/PlistBuddy").args([OsStr::new("-c"),OsStr::new("Print :CFBundleShortVersionString"),plist.as_os_str()]).output().map_err(err)?;
        let candidate=semver::Version::parse(String::from_utf8_lossy(&version.stdout).trim()).map_err(err)?;
        if !version.status.success()||candidate<=semver::Version::parse(crate::releases::VERSION).map_err(err)?{return Err("The installer does not contain a newer Pinway version.".into());}
        run("/usr/bin/ditto",&[source.as_os_str(),replacement.as_os_str()])
    })();
    let detached=run("/usr/bin/hdiutil",&[OsStr::new("detach"),mount.as_os_str()]);
    staged?;detached?;
    let helper=stage.path().join("apply.sh");fs::write(&helper,include_str!("app_update.sh")).map_err(err)?;
    let log_dir=storage.join("updates");fs::create_dir_all(&log_dir).map_err(err)?;
    let log=log_dir.join("last-update.log");
    let mut command=Command::new("/usr/bin/nohup");
    command.arg("/bin/sh").arg(&helper).arg(std::process::id().to_string()).arg(target).arg(stage.path()).arg(&log).arg(installer)
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    command.spawn().map_err(err)?;
    // The detached helper owns and cleans this directory after the swap.
    let _=stage.keep();
    Ok(())
}

#[cfg(target_os="windows")]
pub fn launch(installer:&Path,_storage:&Path)->Result<()> {
    use std::os::windows::process::CommandExt;
    // Tauri NSIS passive update preserves app data and restarts the installed app.
    std::process::Command::new(installer).args(["/P","/UPDATE","/R"])
        .creation_flags(0x00000008).spawn().map_err(err)?;
    Ok(())
}

#[cfg(not(any(target_os="macos",target_os="windows")))]
pub fn launch(_installer:&Path,_storage:&Path)->Result<()> {
    Err("Automatic installation is currently supported on macOS and Windows. Use your system package manager on Linux.".into())
}

#[cfg(all(test,unix))]
mod tests {
    #[test]
    fn helper_swaps_and_rolls_back_without_touching_user_data(){
        use std::{fs,process::Command};
        for failure in [false,true] {
            let temp=tempfile::tempdir().unwrap();let root=temp.path();
            let target=root.join("Pinway QA.app");let stage=root.join("stage");
            fs::create_dir_all(&target).unwrap();fs::create_dir(&stage).unwrap();
            fs::write(target.join("version"),"old").unwrap();
            fs::create_dir(stage.join("new.app")).unwrap();fs::write(stage.join("new.app/version"),"new").unwrap();
            let user=root.join("user-project.pw");fs::write(&user,b"keep").unwrap();
            let launcher=root.join("launch");
            fs::write(&launcher,if failure {"#!/bin/sh\nexit 1\n"}else{"#!/bin/sh\nexit 0\n"}).unwrap();
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&launcher,fs::Permissions::from_mode(0o700)).unwrap();
            let script=root.join("apply.sh");
            fs::write(&script,include_str!("app_update.sh").replace("/usr/bin/open",&format!("'{}'",launcher.display()))).unwrap();
            let result=Command::new("/bin/sh").arg(script).arg("2147483647").arg(&target).arg(&stage).arg(root.join("log")).status().unwrap();
            assert_eq!(result.success(),!failure);
            assert_eq!(fs::read_to_string(target.join("version")).unwrap(),if failure{"old"}else{"new"});
            assert!(!stage.exists());assert_eq!(fs::read(user).unwrap(),b"keep");
        }
    }
}

#[cfg(test)]
mod state_tests {
    use super::*;
    #[test]
    fn pending_project_survives_restart_and_is_consumed_once() {
        let temp=tempfile::tempdir().unwrap();let root=temp.path();
        let project=root.join("Мій проєкт.pw");
        std::fs::write(root.join("recovery.json"),b"keep recovery").unwrap();
        remember_open(root,Some(&project)).unwrap();
        assert_eq!(take_open(root),Some(project));assert_eq!(take_open(root),None);
        assert_eq!(std::fs::read(root.join("recovery.json")).unwrap(),b"keep recovery");
        remember_open(root,Some(&root.join("invalid.txt"))).unwrap();assert_eq!(take_open(root),None);
    }
    #[test]
    fn unchanged_version_after_attempt_blocks_automatic_retry_but_new_version_clears_it() {
        let temp=tempfile::tempdir().unwrap();let root=temp.path();std::fs::create_dir(root.join("updates")).unwrap();
        remember_attempt(root,&root.join("updates/99.0.0/installer.dmg")).unwrap();
        assert_eq!(blocked_version(root),Some("99.0.0".into()));
        let file=root.join("updates/attempt.json");
        std::fs::write(&file,serde_json::to_vec(&serde_json::json!({"from":"0.0.1","to":crate::releases::VERSION})).unwrap()).unwrap();
        assert_eq!(blocked_version(root),None);assert!(!file.exists());
    }
}
