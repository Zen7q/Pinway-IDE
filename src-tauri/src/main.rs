#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod mcp;
mod arduino;
mod library_import;
mod designer;
mod component_favorites;
mod designer_ai;
mod designer_photos;
mod designer_image;
mod display_lvgl;
mod web;
mod web_managed;
mod projects;
mod project_archive;
mod packs;
mod releases;
mod app_update;

use arduino::{Arduino, Monitor};
use projects::{err, Project, Result};
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, LazyLock, Mutex},
};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder, PredefinedMenuItem},
    AppHandle, Emitter, Manager, WebviewWindow,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogResult};
use tauri_plugin_opener::OpenerExt;

static TEMPLATES: LazyLock<Value> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../src/templates.json")).unwrap());

struct Session {
    project: Option<Project>,
    recent: Vec<Project>,
    recovery: Value,
}

pub struct Host {
    storage: PathBuf,
    language: Mutex<String>,
    session: Mutex<Session>,
    operation: Mutex<()>,
    monitor: Mutex<Option<Arc<Monitor>>>,
    pending_open: Mutex<Option<PathBuf>>,
    arduino: Arduino,
}

static UI_MESSAGES: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("../../src/locales/messages.json")).unwrap());
fn valid_language(value:&str)->bool {matches!(value,"en"|"uk"|"ru"|"es"|"de"|"fr"|"pt"|"pl"|"zh-CN"|"ja")}
fn tr(host:&Host,source:&str)->String {
    let language=host.language.lock().unwrap();
    let key=source.split_whitespace().collect::<Vec<_>>().join(" ");
    UI_MESSAGES.get(&key).and_then(|v|v.get(language.as_str()).or_else(||v.get("en"))).and_then(Value::as_str).unwrap_or(source).to_string()
}

fn emit(app: &AppHandle, kind: &str, data: Value) {
    let _ = app.emit_to("main", "pinway-event", json!({"type":kind,"data":data}));
}

fn text(x: &Value) -> &str {
    x.as_str().unwrap_or("")
}
fn value(x: impl serde::Serialize) -> Result<Value> {
    serde_json::to_value(x).map_err(err)
}
fn pick(path: Option<tauri_plugin_dialog::FilePath>) -> Result<Option<PathBuf>> {
    path.map(|p| p.into_path().map_err(err)).transpose()
}

// WebKit covers Tao's content view, so AppKit may never redraw that view after
// restoring its standard title bar. An explicit main-thread redraw applies the
// configured native traffic-light inset, including on the very first frame.
fn sync_window_chrome(app: &AppHandle) -> Result<()> {
    #[cfg(target_os = "macos")]
    if let Some(window) = app.get_webview_window("main") {
        let target = window.clone();
        window
            .run_on_main_thread(move || {
                if target.is_fullscreen().unwrap_or(true) {
                    return;
                }
                if let Ok(pointer) = target.ns_view() {
                    if !pointer.is_null() {
                        // Tauri owns this NSView for the lifetime of the window. AppKit
                        // operations and this borrowed reference stay on the main thread.
                        let view = unsafe { &*pointer.cast::<objc2_app_kit::NSView>() };
                        view.setNeedsDisplay(true);
                        view.display();
                    #[cfg(debug_assertions)]
                    if let Ok(pointer) = target.ns_window() {
                        use objc2_app_kit::{NSWindow, NSWindowButton};
                        let native = unsafe { &*pointer.cast::<NSWindow>() };
                        if let Some(button) = native.standardWindowButton(NSWindowButton::CloseButton) {
                            let rect = button.convertRect_toView(button.bounds(), None);
                            let center_y = native.frame().size.height - rect.origin.y - rect.size.height / 2.;
                            let report = json!({"close_button_center_from_top":center_y,"header_center_from_top":28.0});
                            if let Some(host) = target.try_state::<Host>() {
                                let path = host.storage.join("window-chrome-diagnostics.json");
                                if fs::read(&path).ok().as_deref() != serde_json::to_vec(&report).ok().as_deref() {
                                    if let Ok(data) = serde_json::to_vec(&report) { let _ = fs::write(path, data); }
                                }
                            }
                        }
                    }
                    }
                }
            })
            .map_err(err)?;
    }
    Ok(())
}

impl Host {
    fn project(&self) -> Result<Project> {
        self.session
            .lock()
            .unwrap()
            .project
            .clone()
            .ok_or("Спочатку відкрийте проєкт.".into())
    }

    fn stop_monitor(&self, app: &AppHandle) {
        let monitor = self.monitor.lock().unwrap().take();
        if let Some(monitor) = monitor {
            monitor.stop();
            emit(app, "monitor", Value::Null);
        }
    }

    fn set_project(&self, app: &AppHandle, project: Option<Project>) -> Result<Value> {
        self.stop_monitor(app);
        let mut session = self.session.lock().unwrap();
        if let Some(project) = &project {
            let mut recent = session.recent.clone();
            recent.retain(|item| item.primary != project.primary && (project.archive.is_none() || item.archive != project.archive));
            recent.insert(0, project.clone());
            recent.truncate(12);
            projects::atomic_write(
                &self.storage.join("recent.json"),
                &serde_json::to_vec(&recent).map_err(err)?,
                false,
            )?;
            session.recent = recent;
        }
        session.project = project;
        value(&session.project)
    }

    fn ports(&self, _app: &AppHandle) -> Result<Vec<Value>> {
        // Discovery can briefly omit an open USB CDC port. The monitor process
        // owns its connection; watch_monitor reports its actual exit/read error.
        self.arduino.ports()
    }

    fn port(&self, app: &AppHandle, address: &str) -> Result<Value> {
        self.ports(app)?
            .into_iter()
            .find(|port| text(&port["address"]) == address)
            .ok_or("Виберіть підключений порт у Tools.".into())
    }
}

fn open_project(path:&Path,storage:&Path)->Result<Project> {
    if project_archive::supports(path){project_archive::open(path,storage)}else{projects::open(path)}
}
fn queue_open(app:&AppHandle,path:PathBuf) {
    if !(project_archive::supports(&path)||path.extension().is_some_and(|s|s.eq_ignore_ascii_case("ino"))){return;}
    if let Some(host)=app.try_state::<Host>() {
        *host.pending_open.lock().unwrap()=Some(path);emit(app,"openProject",Value::Null);
    }
}
fn remember_archive(host:&Host,project:Project)->Result<Value> {
    let mut session=host.session.lock().unwrap();
    let previous=session.project.as_ref().map(|p|p.primary.clone());
    for recent in &mut session.recent {if recent.primary==project.primary||previous.as_ref()==Some(&recent.primary){*recent=project.clone();}}
    session.project=Some(project.clone());
    projects::atomic_write(&host.storage.join("recent.json"),&serde_json::to_vec(&session.recent).map_err(err)?,false)?;
    value(project)
}

fn build(host: &Host, app: &AppHandle, payload: &Value) -> Result<Value> {
    let project = host.project()?;
    let board = text(&payload["board"]);
    let args = arduino::board_arguments(board, &payload["options"])?;
    let upload = payload["upload"].as_bool().unwrap_or(false);
    let port = text(&payload["port"]);
    let device = if upload {
        host.port(app, port)?
    } else {
        Value::Null
    };
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    if !std::process::Command::new("/usr/bin/arch")
        .args(["-x86_64", "/usr/bin/true"])
        .status()
        .is_ok_and(|s| s.success())
    {
        return Err("Arduino ctags потребує Rosetta 2.".into());
    }
    let dir = tempfile::tempdir().map_err(err)?;
    let workspace = fs::canonicalize(dir.path()).map_err(err)?;
    let staged = projects::stage(&project, &workspace)?;
    if web_managed::status(&project.root)?["applied"]==true {web_managed::prepare(&project.root,&staged.directory,board)?;}
    let output = workspace.join("output");
    let sketch = staged.directory.to_string_lossy().into_owned();
    emit(app, "console", json!(format!("› Компіляція: {board}\n")));
    let mut compile = vec!["compile".into()];
    if let Some(libraries)=host.arduino.display_libraries() {
        compile.extend(["--libraries".into(),libraries.to_string_lossy().into_owned()]);
    }
    compile.extend(args.iter().cloned());
    compile.extend([
        "--build-path".into(),
        output.to_string_lossy().into_owned(),
        sketch.clone(),
    ]);
    let result = host.arduino.run(&compile, 600, Some(app.clone()))?;
    let diagnostics = projects::diagnostics(
        &format!("{}\n{}", result.stderr, result.stdout),
        &project,
        &staged,
    );
    let finish =
        |ok: bool, message: &str| json!({"ok":ok,"diagnostics":diagnostics,"message":message});
    if !result.ok {
        let message = if result.stderr.contains("No such file or directory") {
            "Не знайдено заголовок. Перевірте назву й встановіть потрібну бібліотеку на вкладці «Бібліотеки» зліва."
        } else {
            "Компіляція не вдалася. Перегляньте консоль."
        };
        return Ok(finish(false, message));
    }
    if !upload {
        return Ok(finish(true, "Компіляція успішна."));
    }
    if host
        .monitor
        .lock()
        .unwrap()
        .as_ref()
        .is_some_and(|monitor| monitor.port == port)
    {
        emit(
            app,
            "serial",
            json!("\nМонітор закрито перед завантаженням.\n"),
        );
        host.stop_monitor(app);
    }
    if !host
        .ports(app)?
        .iter()
        .any(|item| arduino::same_serial_device(item, &device))
    {
        return Ok(finish(
            false,
            "Плату від’єднано. Підключіть її й повторіть.",
        ));
    }
    emit(app, "console", json!(format!("\n› Завантаження: {port}\n")));
    let mut upload = vec!["upload".into()];
    upload.extend(args);
    upload.extend([
        "--port".into(),
        port.into(),
        "--input-dir".into(),
        output.to_string_lossy().into_owned(),
        sketch,
    ]);
    let result = host.arduino.run(&upload, 180, Some(app.clone()))?;
    if result.ok {
        Ok(finish(true, "Прошивку завантажено."))
    } else if !host
        .ports(app)
        .is_ok_and(|ports| ports.iter().any(|item| arduino::same_serial_device(item, &device)))
    {
        Ok(finish(
            false,
            "Плату від’єднано. Підключіть її й повторіть.",
        ))
    } else {
        Ok(finish(
            false,
            "Завантаження не вдалося. Перевірте порт, профіль і бутлоадер.",
        ))
    }
}

fn dispatch(app: &AppHandle, window: &WebviewWindow, action: &str, p: Value) -> Result<Value> {
    let host = app.state::<Host>();
    let cli = &host.arduino;
    let _guard = if matches!(
        action,
        "agentOpen" | "agentExport" | "agentTrash" | "projectExport" | "projectArchiveSave" | "projectArchiveDiscard" | "openPending" | "create"
            | "select"
            | "close"
            | "reopen"
            | "createEntry"
            | "build"
            | "web"
            | "probe"
            | "install"
            | "refreshLibraries"
            | "serialOpen"
            | "packInstall"
            | "packRemove"
            | "updateInstall"
    ) {
        Some(
            host.operation
                .try_lock()
                .map_err(|_| "Зачекайте, поки поточна операція завершиться.")?,
        )
    } else {
        None
    };
    match action {
        "language" => {
            let locale=text(&p);if !valid_language(locale){return Err("Unsupported language".into());}
            projects::atomic_write(&host.storage.join("locale.json"),&serde_json::to_vec(locale).map_err(err)?,false)?;
            *host.language.lock().unwrap()=locale.to_string();
            install_menu(app).map_err(err)?;Ok(Value::Null)
        }
        #[cfg(windows)]
        "applicationMenu" => {
            let x = p["x"].as_f64().filter(|v| v.is_finite()).unwrap_or(12.0).clamp(0.0, 16384.0);
            let y = p["y"].as_f64().filter(|v| v.is_finite()).unwrap_or(48.0).clamp(0.0, 16384.0);
            let menu = app.menu().ok_or("Меню ще не готове.")?;
            window.popup_menu_at(&menu, tauri::LogicalPosition::new(x, y)).map_err(err)?;
            Ok(Value::Null)
        }
        "syncChrome" => {
            sync_window_chrome(app)?;
            Ok(Value::Null)
        }
        "designer" => {
            if !packs::installed(&host.storage, "build") { return Err("Спочатку встановіть Pinway Build у налаштуваннях.".into()); }
            designer::dispatch(app, p)
        },
        "packs" => packs::state(&host.storage, cli),
        "packModule" => packs::module(&host.storage, text(&p)),
        "finishSetup" => { packs::finish_setup(&host.storage)?; Ok(Value::Null) },
        "packInstall" | "packRemove" => {
            let id = text(&p);
            if !matches!(id, "esp32" | "esp8266" | "build" | "display") { return Err("Цей пакет змінити неможливо.".into()); }
            host.stop_monitor(app);
            let install = action == "packInstall";
            emit(app, "packProgress", json!({"id":id,"message":if install {"Встановлення…"} else {"Видалення…"}}));
            if id == "esp32" {
                cli.change_esp(install, app)?;
            } else if id=="esp8266" {
                cli.change_esp8266(install,app)?;
            } else if install {
                packs::install(&host.storage, id, |received, total| emit(app, "packProgress",
                    json!({"id":id,"received":received,"total":total})))?;
            } else {
                packs::remove(&host.storage, id)?;
            }
            packs::state(&host.storage, cli)
        },
        "updateCheck" => if p["startup"] == true {releases::startup_latest()} else {releases::latest()},
        "updateInstall" => {
            let installer = releases::installer(&host.storage, |received, total| emit(app, "updateProgress",
                json!({"received":received,"total":total})))?;
            app_update::remember_open(&host.storage,host.pending_open.lock().unwrap().as_deref())?;
            app_update::remember_attempt(&host.storage,&installer)?;
            if let Err(error)=app_update::launch(&installer,&host.storage) {
                let _=app_update::take_open(&host.storage);
                app_update::clear_attempt(&host.storage);
                return Err(error);
            }
            app.exit(0);
            Ok(Value::Null)
        },
        "web" => {
            let project = host.project()?;
            if p["root"].as_str() != project.root.to_str() {
                return Err("Активний проєкт змінився. Web не записано в інший проєкт.".into());
            }
            match p["op"].as_str() {
                Some("load") => web::load(&project.root),
                Some("status") => web_managed::status(&project.root),
                Some("save") => {
                    web::save(&project.root, &p["document"], &p["base"])?;
                    Ok(Value::Null)
                }
                Some("preview") | Some("apply") => {
                    if p["source"] != web::load(&project.root)? {
                        return Err("Макет Web змінився. Збережи його й повтори застосування.".into());
                    }
                    let files:web_managed::Files=serde_json::from_value(p["files"].clone()).map_err(err)?;
                    if files.keys().any(|name|name.ends_with(".ino")&&Some(name.as_str())!=project.primary.file_name().and_then(|s|s.to_str())) {return Err("Web може інтегрувати лише головний скетч активного проєкту.".into());}
                    if p["op"] == "preview" {web_managed::preview(&project.root,&files)} else {
                        let confirmed:Vec<String>=serde_json::from_value(p["confirmed"].clone()).map_err(err)?;
                        web_managed::apply(&project.root,&files,&p["base"],&confirmed,&p["source"],text(&p["board"]))
                    }
                }
                _ => Err("Невідома дія Web.".into()),
            }
        }
        "displayLvgl" => {
            let project=host.project()?;
            if p["root"].as_str()!=project.root.to_str(){return Err("Active project changed.".into());}
            match p["op"].as_str(){
                Some("load")=>display_lvgl::load(&project.root),
                Some("save")=>{display_lvgl::save(&project.root,&p["document"],&p["base"])?;Ok(Value::Null)},
                Some("generate")=>display_lvgl::generate(&project.root,&p),
                Some("document")=>display_lvgl::document(&p),
                _=>Err("Unknown LVGL operation.".into())
            }
        }
        "agentTrash" => {
            let project=host.project()?;
            let path=projects::removable_entry(&project,Path::new(text(&p["path"])))?;
            if !path.is_file()||fs::read_to_string(&path).map_err(err)?!=text(&p["base"]) {return Err("File changed on disk or is not a text file.".into());}
            mcp::trash_file(&path)?;Ok(json!(true))
        },
        "mcpStatus" => Ok(app.state::<mcp::Bridge>().status()),
        "mcpSet" => app.state::<mcp::Bridge>().configure(app, p.as_bool().ok_or("Missing MCP state")?),
        "mcpReply" => { app.state::<mcp::Bridge>().reply(&p); Ok(Value::Null) },
        "mcpActive" => Ok(json!(app.state::<mcp::Bridge>().active(text(&p)))),
        "agentOpen" => host.set_project(app,Some(open_project(Path::new(text(&p)),&host.storage)?)),
        "agentExport" => {
            let project=host.project()?;
            let path=Path::new(text(&p["path"]));
            if path.exists() {return Err("Export destination already exists. Choose a new .pw path.".into());}
            project_archive::export_new(&project,path,p["preferences"].clone(),text(&p["workspace"]))?;
            Ok(json!({"path":path}))
        },
        "state" => {
            let session = host.session.lock().unwrap();
            let templates: Vec<_> = TEMPLATES
                .as_object()
                .unwrap()
                .iter()
                .map(|(id, template)| json!({"id":id,"name":template["name"]}))
                .collect();
            Ok(
                json!({"project":session.project,"recent":session.recent,"recovery":session.recovery,
                "profiles":arduino::array(&arduino::profiles()).iter().filter(|p| cli.has_esp() || !text(&p["id"]).starts_with("esp32:")).collect::<Vec<_>>(),"templates":templates}),
            )
        }
        "rememberSession" => {
            let mut session = host.session.lock().unwrap();
            let primary = session
                .project
                .as_ref()
                .map(|project| project.primary.to_string_lossy());
            if p.get("primary").and_then(Value::as_str) == primary.as_deref() {
                projects::atomic_write(
                    &host.storage.join("recovery.json"),
                    &serde_json::to_vec(&p).map_err(err)?,
                    false,
                )?;
                session.recovery = p;
            }
            Ok(Value::Null)
        }
        "prepare" => {
            cli.prepare()?;
            Ok(Value::Null)
        }
        "zoom" => {
            let percent = p
                .as_u64()
                .filter(|n| (70..=150).contains(n))
                .ok_or("Недопустимий масштаб.")?;
            window.set_zoom(percent as f64 / 100.0 * 0.9).map_err(err)?;
            Ok(Value::Null)
        }
        "catalog" => {
            let result = cli.json(&["board", "listall"])?;
            value(
                arduino::array(&result["boards"])
                    .iter()
                    .filter(|x| arduino::supported(text(&x["fqbn"])))
                    .map(|x| json!({"id":x["fqbn"],"name":x["name"]}))
                    .collect::<Vec<_>>(),
            )
        }
        "chooseFolder" => value(pick(app.dialog().file().blocking_pick_folder())?),
        "select" => match pick(
            app.dialog()
                .file()
                .add_filter(tr(&host,"Pinway project or Arduino sketch"), &["pw", "ino"])
                .set_title(tr(&host,"Open project · .pw or .ino"))
                .blocking_pick_file(),
        )? {
            Some(file) => host.set_project(app, Some(open_project(&file,&host.storage)?)),
            None => Ok(Value::Null),
        },
        "hasPendingOpen" => value(host.pending_open.lock().unwrap().is_some()),
        "openPending" => {
            let path=host.pending_open.lock().unwrap().take();
            match path {Some(path)=>host.set_project(app,Some(open_project(&path,&host.storage)?)),None=>Ok(Value::Null)}
        },
        "projectExport" => {
            let project=host.project()?;
            let Some(path)=pick(app.dialog().file().add_filter(tr(&host,"Pinway project"), &["pw"]).set_title(tr(&host,"Export project")).set_file_name(format!("{}.pw",project.name)).blocking_save_file())? else{return Ok(Value::Null);};
            if !path.extension().is_some_and(|s|s.eq_ignore_ascii_case("pw")){return Err("Choose a .pw filename.".into());}
            let same=project.archive.as_ref().is_some_and(|existing| existing==&path || fs::canonicalize(&path).is_ok_and(|p|p==*existing));
            let saved=if same {
                let saved=project_archive::save(&project,p["preferences"].clone(),text(&p["workspace"]))?;
                Some(remember_archive(&host,saved)?)
            }else{project_archive::export(&project,&path,p["preferences"].clone(),text(&p["workspace"]))?;None};
            Ok(json!({"path":path,"project":saved}))
        },
        "projectArchiveDiscard" => {
            let project=project_archive::discard(&host.project()?,&host.storage)?;remember_archive(&host,project)
        },
        "projectArchiveSave" => {
            let project=host.project()?;
            if project.archive.is_none(){return Ok(Value::Null);}
            let saved = match project_archive::save(&project,p["preferences"].clone(),text(&p["workspace"])) {
                Ok(saved) => saved,
                Err(original_error) if p["recoverMissing"].as_bool() == Some(true) => {
                    let Some(path) = pick(app.dialog().file().add_filter(tr(&host,"Pinway project"), &["pw"])
                        .set_title(tr(&host,"Save project — choose a new .pw location"))
                        .set_file_name(format!("{}.pw", project.name)).blocking_save_file())?
                        else { return Ok(json!({"cancelled":true})); };
                    if !path.extension().is_some_and(|s| s.eq_ignore_ascii_case("pw")) {
                        return Err("Choose a .pw filename.".into());
                    }
                    let same = project.archive.as_ref().is_some_and(|existing|
                        existing == &path || fs::canonicalize(&path).is_ok_and(|p| p == *existing));
                    if same && path.exists() { return Err(original_error); }
                    project_archive::save_as(&project, &path, p["preferences"].clone(), text(&p["workspace"]))?
                }
                Err(error) => return Err(error),
            };
            remember_archive(&host,saved)
        },
        "create" => {
            let key = p["template"].as_str().unwrap_or("serial");
            let code = TEMPLATES[key]["code"]
                .as_str()
                .ok_or("Виберіть шаблон скетчу.")?;
            host.set_project(
                app,
                Some(projects::create(
                    Path::new(text(&p["parent"])),
                    text(&p["name"]),
                    code,
                )?),
            )
        }
        "reopen" => {
            let item = host
                .session
                .lock()
                .unwrap()
                .recent
                .iter()
                .find(|x| x.primary == Path::new(text(&p)))
                .cloned()
                .ok_or("У списку немає цього проєкту.")?;
            let opened=projects::open(&item.selected).or_else(|_|projects::open(&item.primary));
            let mut project=match opened {Ok(project)=>project,Err(error)=>{
                if let Some(path)=&item.archive {return host.set_project(app,Some(project_archive::open(path,&host.storage)?));}
                return Err(error);
            }};
            project.archive=item.archive;project.archive_hash=item.archive_hash;project.preferences=item.preferences;project.workspace=item.workspace;project.contains=item.contains;
            host.set_project(app,Some(project))
        }
        "recentAction" => {
            let item = host.session.lock().unwrap().recent.iter()
                .find(|item| item.primary == Path::new(text(&p["primary"])))
                .cloned().ok_or("Project is no longer in the recent list.")?;
            let action = text(&p["action"]);
            if action == "reveal" {
                let path = item.archive.as_ref().unwrap_or(&item.primary);
                app.opener().reveal_item_in_dir(path).map_err(err)?;
                return Ok(Value::Null);
            }
            if !matches!(action, "forget" | "trash") { return Err("Unknown project action.".into()); }
            if action == "trash" {
                // Management is exposed on Home; never delete an open project's files.
                if host.session.lock().unwrap().project.is_some() {
                    return Err("Close the current project before moving it to Trash.".into());
                }
                let path = projects::recent_target(&item)?;
                let home = app.path().home_dir().map_err(err)?;
                if path == home || home.starts_with(&path) ||
                    ["Desktop", "Documents", "Downloads", "Pictures", "Music", "Movies", "Library"]
                        .iter().any(|name| path == home.join(name)) {
                    return Err("This folder cannot be moved to Trash from Pinway.".into());
                }
                let message = format!("{}\n\n{}\n\n{}", tr(&host,"Move this project to Trash?"), path.display(), tr(&host,"You can restore it from the system Trash."));
                if !app.dialog().message(message).title("Pinway IDE").parent(window)
                    .buttons(MessageDialogButtons::OkCancelCustom(tr(&host,"До Кошика"),tr(&host,"Скасувати"))).blocking_show() {
                    return Ok(Value::Null);
                }
                trash::delete(projects::recent_target(&item)?).map_err(err)?;
            }
            let mut session = host.session.lock().unwrap();
            let recent: Vec<_> = session.recent.iter().filter(|other|
                other.primary != item.primary && !(item.archive.is_some() && other.archive == item.archive)
            ).cloned().collect();
            projects::atomic_write(&host.storage.join("recent.json"), &serde_json::to_vec(&recent).map_err(err)?, false)?;
            session.recent = recent;
            value(&session.recent)
        }
        "close" => host.set_project(app, None),
        "projectFiles" => value(projects::files(&host.project()?.root)?),
        "children" => value(projects::entries(&projects::checked(
            &host.project()?,
            Path::new(text(&p)),
            true,
        )?)?),
        "createEntry" => projects::create_entry(
            &host.project()?,
            Path::new(text(&p["parent"])),
            text(&p["name"]),
            p["folder"].as_bool().unwrap_or(false),
        ),
        "renameEntry" => {
            let current=host.project()?;
            if let Some(base)=p["base"].as_str(){let path=projects::checked(&current,Path::new(text(&p["path"])),false)?;if fs::read_to_string(path).map_err(err)?!=base{return Err("File changed on disk.".into());}}
            let (updated,path)=projects::rename_entry(&current,Path::new(text(&p["path"])),text(&p["name"]))?;
            if let Err(message)=remember_archive(&host,updated.clone()) { emit(app,"console",json!(format!("\nНе вдалося оновити список проєктів: {message}\n"))); }
            Ok(json!({"path":path,"project":updated}))
        }
        "trashEntry" => {
            let project=host.project()?;
            let path=projects::removable_entry(&project,Path::new(text(&p)))?;
            if !app.dialog().message(tr(&host,"Перемістити «{}» до Кошика? Його можна відновити з Кошика системи.").replacen("{}",&path.file_name().unwrap_or_default().to_string_lossy(),1))
                .title("Pinway IDE").parent(window).buttons(MessageDialogButtons::OkCancelCustom(tr(&host,"До Кошика"),tr(&host,"Скасувати"))).blocking_show() { return Ok(json!(false)); }
            trash::delete(projects::removable_entry(&project,&path)?).map_err(err)?;
            Ok(json!(true))
        }
        "revealEntry" => {
            let path=projects::mutable_entry(&host.project()?,Path::new(text(&p)))?;
            app.opener().reveal_item_in_dir(path).map_err(err)?;Ok(Value::Null)
        }
        "read" => value(
            fs::read_to_string(projects::checked(
                &host.project()?,
                Path::new(text(&p)),
                false,
            )?)
            .map_err(err)?,
        ),
        "write" => {
            let content = text(&p["content"]);
            if content.len() > 4 * 1024 * 1024 {
                return Err("Файл перевищує 4 МБ.".into());
            }
            let target = projects::checked(&host.project()?, Path::new(text(&p["file"])), false)?;
            projects::atomic_write(&target, content.as_bytes(), true)?;
            Ok(Value::Null)
        }
        "reveal" => {
            app.opener()
                .reveal_item_in_dir(&host.project()?.primary)
                .map_err(err)?;
            Ok(Value::Null)
        }
        "projectLink" => {
            let url=match text(&p) {
                "website"=>"https://pinway.a-binio.dev",
                "repository"=>"https://github.com/Zen7q/Pinway-IDE",
                "issues"=>"https://github.com/Zen7q/Pinway-IDE/issues",
                _=>return Err("Посилання недоступне.".into())
            };
            app.opener().open_url(url,None::<&str>).map_err(err)?;Ok(Value::Null)
        }
        "pinoutSource" => {
            let url = tauri::Url::parse(text(&p)).map_err(err)?;
            if url.scheme() != "https"
                || !matches!(
                    url.host_str(),
                    Some("docs.arduino.cc" | "docs.espressif.com")
                )
            {
                return Err("Документація недоступна.".into());
            }
            app.opener()
                .open_url(url.as_str(), None::<&str>)
                .map_err(err)?;
            Ok(Value::Null)
        }
        "saveError" => {
            app.dialog().message(tr(&host,"Проєкт не закрито: не вдалося зберегти зміни. {} ").replacen("{}",text(&p),1))
                .title(tr(&host,"Pinway IDE — Помилка збереження")).parent(window).blocking_show();
            Ok(Value::Null)
        }
        "dirtyPrompt" => {
            let result = app
                .dialog()
                .message(tr(&host,"Зберегти зміни в проєкті?"))
                .parent(window)
                .title("Pinway IDE")
                .buttons(MessageDialogButtons::YesNoCancelCustom(
                    tr(&host,"Зберегти"),
                    tr(&host,"Не зберігати"),
                    tr(&host,"Скасувати"),
                ))
                .blocking_show_with_result();
            Ok(json!(match result {
                MessageDialogResult::Yes | MessageDialogResult::Ok => 0,
                MessageDialogResult::No => 1,
                MessageDialogResult::Custom(label) if label == tr(&host,"Зберегти") => 0,
                MessageDialogResult::Custom(label) if label == tr(&host,"Не зберігати") => 1,
                _ => 2,
            }))
        }
        "quit" => {
            host.stop_monitor(app);
            if p.as_bool() == Some(true) {
                app.exit(0);
            } else {
                window.destroy().map_err(err)?;
            }
            Ok(Value::Null)
        }
        "ports" => value(host.ports(app)?),
        "details" if arduino::supported(text(&p)) => Ok(cli
            .json(&["board", "details", "--fqbn", text(&p)])?
            .get("config_options")
            .cloned()
            .unwrap_or(json!([]))),
        "probe" => {
            let port = host.port(app, text(&p))?;
            if host
                .monitor
                .lock()
                .unwrap()
                .as_ref()
                .is_some_and(|m| m.port == text(&p))
            {
                host.stop_monitor(app);
            }
            cli.probe(&port, app)
        }
        "build" => build(&host, app, &p),
        "installed" => {
            let result = cli.json(&["lib", "list"])?;
            let mut entries: serde_json::Map<_, _> = arduino::array(&result["installed_libraries"])
                .iter()
                .map(|x| {
                    (
                        text(&x["library"]["name"]).to_string(),
                        x["library"]["version"].clone(),
                    )
                })
                .collect();
            entries.extend(cli.bundled_versions()?);
            Ok(Value::Object(entries))
        }
        "search" => {
            let name = text(&p).trim();
            if name.is_empty() || name.len() > 120 {
                return Ok(json!([]));
            }
            let query = format!("name:{}", serde_json::to_string(name).map_err(err)?);
            let result = cli.json(&["lib", "search", &query])?;
            let mut entries = arduino::array(&result["libraries"]).to_vec();
            entries.sort_by_key(|x| {
                (
                    !text(&x["name"]).eq_ignore_ascii_case(name),
                    text(&x["name"]).to_lowercase(),
                )
            });
            value(
                entries
                    .iter()
                    .take(60)
                    .map(|x| {
                        json!({"name":x["name"],"version":x["latest"]["version"],
                "description":x["latest"]["sentence"],"author":x["latest"]["author"]})
                    })
                    .collect::<Vec<_>>(),
            )
        }
        "libraryFolder"=>{
            let folder=host.storage.join("Sketchbook/libraries");fs::create_dir_all(&folder).map_err(err)?;
            app.opener().open_path(folder.to_string_lossy().into_owned(),None::<&str>).map_err(err)?;Ok(Value::Null)
        }
        "upgradeLibraries"=>{
            let result=cli.run(&["lib".into(),"upgrade".into()],600,Some(app.clone()))?;
            if !result.ok{return Err(arduino::message(&result));}Ok(Value::Null)
        }
        "importLibrary" => {
            let dialog=app.dialog().file();
            let selected=match text(&p) {
                "zip"=>dialog.add_filter("Arduino library ZIP", &["zip"]).blocking_pick_file(),
                "folder"=>dialog.blocking_pick_folder(),
                _=>return Err("Select ZIP or folder.".into()),
            };
            let Some(path)=pick(selected)? else{return Ok(Value::Bool(false));};
            let archive=library_import::stage(&path)?;
            cli.install_local_library(archive.path(),app)?;
            Ok(Value::Bool(true))
        }
        "refreshLibraries" | "install" => {
            let mut args = vec!["lib".into()];
            if action == "install" {
                let name = text(&p);
                if name.is_empty() || name.starts_with('-') || name.len() > 120 {
                    return Err("Некоректна назва.".into());
                }
                args.extend(["install".into(), name.into()]);
                emit(
                    app,
                    "console",
                    json!(format!("› Встановлення бібліотеки: {name}\n")),
                );
            } else {
                args.push("update-index".into());
                emit(app, "console", json!("› Оновлення індексу бібліотек…\n"));
            }
            let result = cli.run(&args, if action=="refreshLibraries"{30}else{120}, Some(app.clone()))?;
            if !result.ok {
                return Err(arduino::message(&result));
            }
            Ok(Value::Null)
        }
        "serialOpen" => {
            let port = text(&p["port"]);
            let baud = p["baud"]
                .as_u64()
                .filter(|n| (300..=2000000).contains(n))
                .ok_or("Непідтримувана швидкість.")?;
            host.port(app, port)?;
            host.stop_monitor(app);
            let monitor = cli.monitor(port, baud, app)?;
            *host.monitor.lock().unwrap() = Some(monitor.clone());
            emit(app, "monitor", json!({"port":port}));
            arduino::watch_monitor(app.clone(), monitor);
            Ok(Value::Null)
        }
        "serialClose" => {
            host.stop_monitor(app);
            Ok(Value::Null)
        }
        "serialSend" => {
            let monitor = host
                .monitor
                .lock()
                .unwrap()
                .clone()
                .filter(|m| m.port == text(&p["port"]))
                .ok_or("Спочатку відкрийте послідовний порт.")?;
            let command = text(&p["text"]);
            if command.is_empty()
                || command.len() > 4096
                || command.bytes().any(|b| b < 32 && !matches!(b, 9 | 10 | 13))
            {
                return Err("Введіть текст команди до 4096 байтів.".into());
            }
            monitor.write(command)?;
            Ok(Value::Null)
        }
        _ => Err("Дія недоступна.".into()),
    }
}

#[tauri::command]
async fn pinway(window: WebviewWindow, action: String, payload: Value) -> Result<Value> {
    if window.label() != "main" {
        return Err("Дія недоступна.".into());
    }
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || dispatch(&app, &window, &action, payload))
        .await
        .map_err(err)?
}

fn menu(app: &AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    let host=app.state::<Host>();
    let item = |id, label:&str, shortcut| {
        MenuItemBuilder::with_id(id, tr(&host,label))
            .accelerator(shortcut)
            .build(app)
    };
    let application = SubmenuBuilder::new(app, tr(&host,"Pinway IDE"))
        .item(&item("settings", "Налаштування…", "CmdOrCtrl+,")?)
        .item(&MenuItemBuilder::with_id("updates", tr(&host,"Перевірити оновлення…")).build(app)?)
        .separator()
        .item(&PredefinedMenuItem::hide(app,Some(&tr(&host,"Hide Pinway IDE")))?)
        .item(&PredefinedMenuItem::hide_others(app,Some(&tr(&host,"Hide Others")))?)
        .item(&PredefinedMenuItem::show_all(app,Some(&tr(&host,"Show All")))?)
        .separator()
        .item(&item("quit", "Вийти з Pinway IDE", "CmdOrCtrl+Q")?)
        .build()?;
    let file = SubmenuBuilder::new(app, tr(&host,"Файл"))
        .item(&item("new", "Новий проєкт", "CmdOrCtrl+N")?)
        .item(&item("open", "Відкрити проєкт (.pw / .ino)…", "CmdOrCtrl+O")?)
        .item(&item("quickOpen", "Швидко відкрити файл", "CmdOrCtrl+P")?)
        .item(&item("save", "Зберегти", "CmdOrCtrl+S")?)
        .item(&item("exportProject", "Експортувати проєкт (.pw)…", "CmdOrCtrl+Shift+E")?)
        .item(&item("close", "Закрити проєкт", "CmdOrCtrl+Shift+W")?)
        .item(&item("closeTab", "Закрити вкладку", "CmdOrCtrl+W")?)
        .item(&MenuItemBuilder::with_id("window", tr(&host,"Закрити вікно")).build(app)?)
        .build()?;
    let edit = SubmenuBuilder::new(app, tr(&host,"Редагування"))
        .item(&PredefinedMenuItem::undo(app,Some(&tr(&host,"Undo")))?)
        .item(&PredefinedMenuItem::redo(app,Some(&tr(&host,"Redo")))?)
        .separator()
        .item(&PredefinedMenuItem::cut(app,Some(&tr(&host,"Cut")))?)
        .item(&PredefinedMenuItem::copy(app,Some(&tr(&host,"Copy")))?)
        .item(&PredefinedMenuItem::paste(app,Some(&tr(&host,"Paste")))?)
        .item(&PredefinedMenuItem::select_all(app,Some(&tr(&host,"Select All")))?)
        .build()?;
    let view = SubmenuBuilder::new(app, tr(&host,"Вигляд"))
        .item(&item("zoomIn", "Збільшити масштаб", "CmdOrCtrl+=")?)
        .item(&item("zoomOut", "Зменшити масштаб", "CmdOrCtrl+-")?)
        .item(&item("zoomReset", "Фактичний розмір", "CmdOrCtrl+0")?)
        .build()?;
    let display_group = |label: &str, entries: &[(&str, &str)]| -> tauri::Result<_> {
        let mut group = SubmenuBuilder::new(app, label);
        for (id, title) in entries {
            group = group.item(&MenuItemBuilder::with_id(format!("display:{id}"), *title).build(app)?);
        }
        group.build()
    };
    let widgets = display_group("Widgets", &[
        ("undo", "Undo widget edit"), ("redo", "Redo widget edit"),
        ("cut", "Cut"), ("copy", "Copy"), ("paste", "Paste"),
        ("duplicate", "Duplicate"), ("delete", "Delete"), ("selectAll", "Select all"),
        ("front", "Bring to front"), ("back", "Send to back"),
    ])?;
    let canvas = display_group("Canvas", &[
        ("fit", "Fit to window"), ("actual", "Actual size"),
        ("screen", "New screen"), ("shared", "Shared layer"),
    ])?;
    let display = display_group("Display", &[
        ("generate", "Generate code in Pinway Code"),
        ("display", "Display & device…"), ("hardware", "Hardware…"), ("theme", "Display theme…"),
        ("run", "Run / stop preview"), ("validate", "Check for problems"),
        ("shortcuts", "Keyboard shortcuts"), ("about", "About the display engine"),
    ])?;
    display.append(&PredefinedMenuItem::separator(app)?)?;
    display.append(&widgets)?;
    display.append(&canvas)?;
    MenuBuilder::new(app)
        .items(&[&application, &file, &edit, &view, &display])
        .build()
}

fn install_menu(app: &AppHandle) -> tauri::Result<()> {
    app.set_menu(menu(app)?)?;
    // Keep the native menu and its accelerators, expose it from our header button.
    #[cfg(windows)]
    if let Some(window) = app.get_webview_window("main") { window.hide_menu()?; }
    Ok(())
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            for arg in args.into_iter().skip(1){let path=PathBuf::from(arg);queue_open(app,if path.is_absolute(){path}else{PathBuf::from(&cwd).join(path)});}
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let storage = std::env::var_os("PINWAY_USER_DATA")
                .map(PathBuf::from)
                .unwrap_or(app.path().app_data_dir()?);
            fs::create_dir_all(&storage)?;
            #[cfg(target_os = "macos")]
            if std::env::var_os("PINWAY_USER_DATA").is_none() {
                if let Some(parent) = storage.parent() {
                    let legacy = parent.join("Pinway IDE");
                    for file in ["recent.json", "recovery.json"] {
                        if !storage.join(file).exists() && legacy.join(file).is_file() {
                            fs::copy(legacy.join(file), storage.join(file))?;
                        }
                    }
                    if !storage.join("Sketchbook").exists() && legacy.join("Sketchbook").is_dir() {
                        projects::copy_tree(
                            &legacy.join("Sketchbook"),
                            &storage.join("Sketchbook"),
                            false,
                        )
                        .map_err(std::io::Error::other)?;
                    }
                }
            }
            let runtime = app.path().resource_dir()?.join("arduino");
            #[cfg(debug_assertions)]
            let runtime = if runtime.is_dir() {
                runtime
            } else {
                PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.toolchain/runtime")
            };
            let recent = fs::read(storage.join("recent.json"))
                .ok()
                .and_then(|b| serde_json::from_slice(&b).ok())
                .unwrap_or_default();
            let recovery = fs::read(storage.join("recovery.json"))
                .ok()
                .and_then(|b| serde_json::from_slice(&b).ok())
                .unwrap_or_default();
            let language=fs::read(storage.join("locale.json")).ok().and_then(|b|serde_json::from_slice::<String>(&b).ok()).filter(|v|valid_language(v)).unwrap_or_else(||"en".into());
            app.manage(mcp::Bridge::new(storage.clone()));
            let resumed_open = app_update::take_open(&storage);
            app.manage(Host {
                language:Mutex::new(language),
                arduino: Arduino::new(runtime, storage.clone()),
                storage,
                session: Mutex::new(Session {
                    project: None,
                    recent,
                    recovery,
                }),
                operation: Mutex::new(()),
                monitor: Mutex::new(None),
                pending_open: Mutex::new(std::env::args_os().skip(1).map(PathBuf::from).find(|p|project_archive::supports(p)||p.extension().is_some_and(|s|s.eq_ignore_ascii_case("ino"))).or(resumed_open)),
            });
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                window.set_decorations(false)?;
            }
            install_menu(app.handle())?;
            Ok(())
        })
        .on_page_load(|webview, page| {
            if webview.label() != "main" || page.event() != tauri::webview::PageLoadEvent::Finished
            {
                return;
            }
            let window = webview.window();
            if matches!(window.is_visible(), Ok(false)) {
                if let Err(error) = window.show() {
                    eprintln!("Не вдалося показати вікно: {error}");
                }
            }
            if let Err(error) = sync_window_chrome(window.app_handle()) {
                eprintln!("Window chrome: {error}");
            }
        })
        .on_menu_event(|app, event| emit(app, "shortcut", json!(event.id().as_ref())))
        .on_window_event(|window, event| {
            if matches!(
                event,
                tauri::WindowEvent::Resized(_)
                    | tauri::WindowEvent::Focused(true)
                    | tauri::WindowEvent::ScaleFactorChanged { .. }
            ) {
                if let Err(error) = sync_window_chrome(window.app_handle()) {
                    eprintln!("Window chrome: {error}");
                }
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                emit(window.app_handle(), "shortcut", json!("window"));
            }
        })
        .invoke_handler(tauri::generate_handler![pinway])
        .build(tauri::generate_context!())
        .expect("Не вдалося запустити Pinway IDE");
    app.run(|app, event| {
        #[cfg(target_os="macos")]
        if let tauri::RunEvent::Opened { ref urls }=event {for url in urls {if let Ok(path)=url.to_file_path(){queue_open(app,path);}}}

        if let tauri::RunEvent::ExitRequested {
            api, code: None, ..
        } = event
        {
            if app.get_webview_window("main").is_some() {
                api.prevent_exit();
                emit(app, "shortcut", json!("quit"));
            }
        }
    });
}
