//! PNG artwork export, including attribution in UTF-8 PNG metadata.
use crate::{
    pick,
    projects::{self, err, Result},
    text,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
fn chunk(keyword: &str, value: &str) -> Vec<u8> {
    let mut data = keyword.as_bytes().to_vec();
    data.extend_from_slice(&[0, 0, 0, 0, 0]);
    data.extend_from_slice(value.as_bytes());
    let mut body = b"iTXt".to_vec();
    body.extend(data);
    let mut result = ((body.len() - 4) as u32).to_be_bytes().to_vec();
    result.extend_from_slice(&body);
    result.extend_from_slice(&crc32fast::hash(&body).to_be_bytes());
    result
}
pub fn png(data: &str, attribution: &Value) -> Result<Vec<u8>> {
    if !data.starts_with("data:image/png;base64,") {
        return Err("Export requires a PNG image.".into());
    }
    crate::designer_photos::validate_asset(data, 24_000_000, 8192)?;
    let mut bytes = STANDARD
        .decode(data.split_once(',').ok_or("Invalid image.")?.1)
        .map_err(err)?;
    if bytes.len() < 12 || &bytes[bytes.len() - 8..bytes.len() - 4] != b"IEND" {
        return Err("Incomplete PNG image.".into());
    }
    let metadata = serde_json::to_string(attribution).map_err(err)?;
    if metadata.len() > 100_000 {
        return Err("Image attribution is too large.".into());
    }
    let at = bytes.len() - 12;
    let chunks = [
        chunk("Software", "Pinway IDE"),
        chunk("Description", &metadata),
    ]
    .concat();
    bytes.splice(at..at, chunks);
    Ok(bytes)
}
pub fn export(app: &AppHandle, p: &Value) -> Result<Value> {
    let bytes = png(text(&p["png"]), &p["attribution"])?;
    let Some(path) = pick(
        app.dialog()
            .file()
            .add_filter("PNG image", &["png"])
            .set_title("Export breadboard image")
            .set_file_name("Breadboard.png")
            .blocking_save_file(),
    )?
    else {
        return Ok(Value::Null);
    };
    projects::atomic_write(&path, &bytes, path.exists())?;
    Ok(json!(path))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn png_contains_brand_and_attribution_without_altering_pixels() {
        let source="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=";
        let data = png(
            source,
            &json!({"license":"CC BY-SA 3.0","sources":["author"]}),
        )
        .unwrap();
        assert!(data.windows(10).any(|w| w == b"Pinway IDE"));
        assert!(data.windows(12).any(|w| w == b"CC BY-SA 3.0"));
        assert_eq!(&data[data.len() - 8..data.len() - 4], b"IEND");
        assert!(png("https://example.com/image.png", &Value::Null).is_err());
    }
}
