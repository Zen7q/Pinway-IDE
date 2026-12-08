//! Local photo-board assets: picked by the user, normalized in the editor, embedded in projects.
use crate::{
    designer::Terminal,
    projects::{self, err, Result},
    text,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{fs, path::Path};
use tauri::{AppHandle, Manager};
#[cfg(not(target_os = "macos"))]
use tauri_plugin_dialog::DialogExt;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PhotoBoard {
    pub id: String,
    pub name: String,
    pub width: f64,
    pub height: f64,
    pub image: String,
    pub thumbnail: String,
    pub pins: Vec<Terminal>,
}
fn dimensions(bytes: &[u8]) -> Option<(u32, u32, &'static str)> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") && bytes.len() >= 24 && &bytes[12..16] == b"IHDR" {
        return Some((
            u32::from_be_bytes(bytes[16..20].try_into().ok()?),
            u32::from_be_bytes(bytes[20..24].try_into().ok()?),
            "image/png",
        ));
    }
    if bytes.starts_with(&[0xff, 0xd8]) {
        let mut i = 2;
        while i + 3 < bytes.len() {
            if bytes[i] != 0xff {
                return None;
            }
            while i < bytes.len() && bytes[i] == 0xff {
                i += 1;
            }
            let marker = *bytes.get(i)?;
            i += 1;
            if marker == 0xd9 || marker == 0xda {
                return None;
            }
            if marker == 0x01 || (0xd0..=0xd7).contains(&marker) {
                continue;
            }
            let len = u16::from_be_bytes([*bytes.get(i)?, *bytes.get(i + 1)?]) as usize;
            if len < 2 || i + len > bytes.len() {
                return None;
            }
            if [0xc0, 0xc1, 0xc2].contains(&marker) && len >= 8 {
                return Some((
                    u16::from_be_bytes([bytes[i + 5], bytes[i + 6]]) as u32,
                    u16::from_be_bytes([bytes[i + 3], bytes[i + 4]]) as u32,
                    "image/jpeg",
                ));
            }
            i += len;
        }
    }
    None
}
pub(crate) fn validate_asset(value: &str, max_bytes: usize, max_side: u32) -> Result<()> {
    if value.len() > max_bytes * 4 / 3 + 100 {
        return Err("Photo asset is too large.".into());
    }
    let (prefix, encoded) = value.split_once(',').ok_or("Invalid photo asset.")?;
    if !["data:image/png;base64", "data:image/jpeg;base64"].contains(&prefix) {
        return Err("Only local PNG and JPEG images are supported.".into());
    }
    let bytes = STANDARD.decode(encoded).map_err(err)?;
    let (w, h, mime) = dimensions(&bytes).ok_or("Invalid image header.")?;
    if bytes.len() > max_bytes
        || w == 0
        || h == 0
        || w > max_side
        || h > max_side
        || prefix != format!("data:{mime};base64")
    {
        return Err("Invalid image size or format.".into());
    }
    Ok(())
}
pub fn validate_boards(boards: &[PhotoBoard]) -> Result<()> {
    if boards.len() > 24 {
        return Err("The photo-board limit is 24.".into());
    }
    let mut ids = std::collections::HashSet::new();
    for b in boards {
        if !b.id.starts_with("photo-")
            || b.id.len() > 80
            || !b.id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
            || !ids.insert(&b.id)
            || b.name.trim().is_empty()
            || b.name.chars().count() > 100
            || ![b.width, b.height]
                .iter()
                .all(|v| v.is_finite() && *v >= 10. && *v <= 2000.)
            || b.pins.len() > 120
        {
            return Err("Invalid photo-board definition.".into());
        }
        validate_asset(&b.image, 800_000, 1200)?;
        validate_asset(&b.thumbnail, 100_000, 256)?;
        let mut pins = std::collections::HashSet::new();
        for p in &b.pins {
            if p.id.trim().is_empty()
                || p.id.chars().count() > 40
                || p.label.chars().count() > 40
                || p.label.chars().any(char::is_control)
                || !pins.insert(&p.id)
                || p.bus.len() > 40
                || !p.x.is_finite()
                || !p.y.is_finite()
                || p.x < 0.
                || p.y < 0.
                || p.x > b.width
                || p.y > b.height
            {
                return Err("Invalid photo-board contacts.".into());
            }
        }
    }
    if serde_json::to_vec(boards).map_err(err)?.len() > 6_000_000 {
        return Err("Photo library exceeds 6 MB. Use smaller images.".into());
    }
    Ok(())
}
fn read_library(path: &Path) -> Result<Vec<PhotoBoard>> {
    if !path.exists() {
        return Ok(vec![]);
    }
    if fs::metadata(path).map_err(err)?.len() > 6_000_000 {
        return Err("Photo library is too large.".into());
    }
    let boards: Vec<PhotoBoard> =
        serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)?;
    validate_boards(&boards)?;
    Ok(boards)
}
// A fresh panel avoids inherited file-type/delegate state from sketch dialogs.
#[cfg(target_os = "macos")]
fn pick_photo(app: &AppHandle) -> Result<Option<std::path::PathBuf>> {
    let (send, receive) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        use objc2::MainThreadMarker;
        use objc2_app_kit::NSOpenPanel;
        use objc2_foundation::NSString;
        let Some(mtm) = MainThreadMarker::new() else {
            let _ = send.send(None);
            return;
        };
        let panel = NSOpenPanel::new(mtm);
        panel.setTitle(Some(&NSString::from_str(
            "Import board photo · PNG or JPEG",
        )));
        panel.setCanChooseDirectories(false);
        panel.setCanChooseFiles(true);
        panel.setAllowsMultipleSelection(false);
        panel.setCanCreateDirectories(false);
        panel.setAllowsOtherFileTypes(true);
        #[allow(deprecated)]
        panel.setAllowedFileTypes(None);
        let path = if panel.runModal() == 1 {
            panel
                .URL()
                .and_then(|url| url.path())
                .map(|path| std::path::PathBuf::from(path.to_string()))
        } else {
            None
        };
        let _ = send.send(path);
    })
    .map_err(err)?;
    receive.recv().map_err(err)
}
#[cfg(not(target_os = "macos"))]
fn pick_photo(app: &AppHandle) -> Result<Option<std::path::PathBuf>> {
    crate::pick(
        app.dialog()
            .file()
            .set_title("Import board photo · PNG or JPEG")
            .add_filter("Board photos", &["png", "jpg", "jpeg"])
            .blocking_pick_file(),
    )
}

pub fn dispatch(app: &AppHandle, p: &Value) -> Result<Value> {
    let path = app.state::<crate::Host>().storage.join("photo-boards.json");
    match text(&p["op"]) {
        "photoLibrary" => Ok(json!(read_library(&path)?)),
        "photoImport" => {
            let Some(file) = pick_photo(app)? else {
                return Ok(Value::Null);
            };
            if fs::metadata(&file).map_err(err)?.len() > 12_000_000 {
                return Err("Choose a photo smaller than 12 MB.".into());
            }
            let bytes = fs::read(&file).map_err(err)?;
            let (w, h, mime) = dimensions(&bytes).ok_or("Choose a valid PNG or JPEG photo.")?;
            if w == 0 || h == 0 || w > 12000 || h > 12000 || (w as u64 * h as u64) > 36_000_000 {
                return Err("Photo resolution must be below 36 megapixels.".into());
            }
            Ok(
                json!({"name":file.file_stem().unwrap_or_default().to_string_lossy(),"image":format!("data:{mime};base64,{}",STANDARD.encode(bytes))}),
            )
        }
        "photoDelete" => {
            let mut boards = read_library(&path)?;
            boards.retain(|board| board.id != text(&p["id"]));
            projects::atomic_write(
                &path,
                &serde_json::to_vec(&boards).map_err(err)?,
                path.exists(),
            )?;
            Ok(json!(boards))
        }
        "photoSave" => {
            let board: PhotoBoard = serde_json::from_value(p["board"].clone()).map_err(err)?;
            validate_boards(std::slice::from_ref(&board))?;
            let mut boards = read_library(&path)?;
            boards.retain(|b| b.id != board.id);
            boards.push(board);
            validate_boards(&boards)?;
            projects::atomic_write(
                &path,
                &serde_json::to_vec(&boards).map_err(err)?,
                path.exists(),
            )?;
            Ok(json!(boards))
        }
        _ => Err("Unknown photo operation.".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    pub fn board() -> PhotoBoard {
        let image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=".to_string();
        PhotoBoard {
            id: "photo-test".into(),
            name: "My board".into(),
            width: 100.,
            height: 50.,
            image: image.clone(),
            thumbnail: image,
            pins: vec![Terminal {
                id: "GND".into(),
                label: String::new(),
                x: 10.,
                y: 20.,
                bus: "".into(),
            }],
        }
    }
    #[test]
    fn assets_reject_external_svg_and_bad_coordinates() {
        let mut b = board();
        assert!(validate_boards(&[b.clone()]).is_ok());
        b.image = "https://example.com/board.png".into();
        assert!(validate_boards(&[b.clone()]).is_err());
        b.image = "data:image/svg+xml;base64,PHN2Zy8+".into();
        assert!(validate_boards(&[b.clone()]).is_err());
        b = board();
        b.pins[0].x = f64::NAN;
        assert!(validate_boards(&[b]).is_err());
    }
    #[test]
    fn duplicate_pin_labels_keep_distinct_stable_ids() {
        let mut b=board();b.pins[0].label="GND".into();
        let mut second=b.pins[0].clone();second.id="pin-other-ground".into();second.x=30.;b.pins.push(second);
        assert!(validate_boards(&[b.clone()]).is_ok());
        let saved:PhotoBoard=serde_json::from_slice(&serde_json::to_vec(&b).unwrap()).unwrap();
        assert_eq!(saved.pins[0].label,saved.pins[1].label);
        assert_ne!(saved.pins[0].id,saved.pins[1].id);
        b.pins[1].id=b.pins[0].id.clone();assert!(validate_boards(&[b]).is_err());
    }
    #[test]
    fn library_roundtrip_preserves_photo_and_contacts() {
        let b = board();
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("photos.json");
        fs::write(&file, serde_json::to_vec(&vec![b.clone()]).unwrap()).unwrap();
        let saved = read_library(&file).unwrap();
        assert_eq!(saved[0].image, b.image);
        assert_eq!(saved[0].pins[0].id, "GND");
    }
}

#[cfg(test)]
mod circuit_tests {
    use crate::designer::{Circuit, Contact, Link, Part, Point, Pose};
    use std::collections::BTreeMap;
    #[test]
    fn portable_photo_board_wires_survive_serialization_without_other_views() {
        let photo = super::tests::board();
        let poses = || {
            ["breadboard", "schematic", "pcb"]
                .into_iter()
                .map(|m| {
                    (
                        m.to_string(),
                        Pose {
                            x: 100.,
                            y: 100.,
                            angle: 0,
                        },
                    )
                })
                .collect()
        };
        let part = |id: &str| Part {
            uid: id.into(),
            kind: photo.id.clone(),
            label: id.into(),
            value: 1000.,
            tint: "#abcdef".into(),
            poses: poses(),
        };
        let c = Circuit {
            format: "pinway.design/1".into(),
            board: Point { x: 600., y: 400. },
            parts: vec![part("a"), part("b"), part("c")],
            links: vec![
                Link {
                    uid: "ab".into(),
                    a: Contact {
                        part: "a".into(),
                        pin: "GND".into(),
                    },
                    b: Contact {
                        part: "b".into(),
                        pin: "GND".into(),
                    },
                    tint: "#abcdef".into(),
                },
                Link {
                    uid: "ac".into(),
                    a: Contact {
                        part: "a".into(),
                        pin: "GND".into(),
                    },
                    b: Contact {
                        part: "c".into(),
                        pin: "GND".into(),
                    },
                    tint: "#abcdef".into(),
                },
            ],
            routing: BTreeMap::new(),
            custom_boards: vec![photo],
        };
        crate::designer::validate(&c).unwrap();
        let loaded: Circuit = serde_json::from_slice(&serde_json::to_vec(&c).unwrap()).unwrap();
        crate::designer::validate(&loaded).unwrap();
        assert_eq!(
            crate::designer::networks(&loaded)
                .iter()
                .filter(|n| n.len() == 3)
                .count(),
            1
        );
        let def = crate::designer::circuit_definitions(&loaded).pop().unwrap();
        assert_eq!(def.shapes["breadboard"].terminals.len(), 1);
        for mode in ["schematic", "pcb"] {
            assert_eq!(def.shapes[mode].width, 0.);
            assert!(def.shapes[mode].terminals.is_empty());
        }
        let mut broken = loaded.clone();
        broken.custom_boards.clear();
        assert!(crate::designer::validate(&broken).is_err());
        broken = loaded;
        broken.links[0].a.pin = "unknown".into();
        assert!(crate::designer::validate(&broken).is_err());
    }
}
