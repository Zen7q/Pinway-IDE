//! User-triggered Gemini image redraw. Credentials and requests are never persisted.
use crate::{
    projects::{err, Result},
    text,
};
use serde_json::{json, Value};
use std::{io::Read, time::Duration};
const ENDPOINT: &str = "https://generativelanguage.googleapis.com/v1beta/interactions";
const MODEL: &str = "gemini-nano-banana-2.1";
fn request(image: &str) -> Result<Value> {
    crate::designer_photos::validate_asset(image, 12_000_000, 12000)?;
    let (prefix, data) = image.split_once(',').ok_or("Invalid source photo.")?;
    let mime = prefix
        .strip_prefix("data:")
        .and_then(|s| s.strip_suffix(";base64"))
        .ok_or("Invalid photo format.")?;
    Ok(json!({"model":MODEL,"store":false,"input":[
        {"type":"text","text":"Redraw the electronic development board in the attached photo as a clean, accurate Fritzing-style breadboard component illustration. Orthographic TOP VIEW, flat 2D vector-like technical drawing. Reconstruct the PCB outline, USB/power sockets, shielded radio module, chips, buttons, mounting holes, capacitors and both rows of gold pin pads in their correct relative positions. Use crisp outlines and restrained flat colours, with readable original markings only where legible. Preserve the exact physical board model and visible pin count; do not invent pins, labels or decorative parts. Use gray metal for sockets so no physical component merges into the white background. Remove perspective, photographic lighting, texture, shadows, reflections and surroundings. Isolate exactly ONE board, fully visible with a small margin, on a perfectly uniform pure-white background (#FFFFFF) for automatic transparent cutout. Do not draw a checkerboard. Return only the finished board illustration. The result is visual artwork, not an electrical pinout."},
        {"type":"image","mime_type":mime,"data":data}
    ],"response_format":{"type":"image","mime_type":"image/png","image_size":"1K","aspect_ratio":"1:1"}}))
}
fn output(value: &Value) -> Result<Value> {
    let image=value.get("output_image").filter(|v|v.get("data").is_some()).or_else(||{
        value.get("steps")?.as_array()?.iter().filter(|s|text(&s["type"])=="model_output")
            .filter_map(|s|s.get("content")?.as_array()).flatten().find(|c|text(&c["type"])=="image"&&c["data"].is_string())
    }).ok_or("Gemini returned no illustration. Try a clearer photo or check image-generation access for your API key.")?;
    let mime = image
        .get("mime_type")
        .and_then(Value::as_str)
        .unwrap_or("image/png");
    if !["image/png", "image/jpeg"].contains(&mime) {
        return Err("Gemini returned an unsupported image format.".into());
    }
    let data = format!("data:{mime};base64,{}", text(&image["data"]));
    crate::designer_photos::validate_asset(&data, 12_000_000, 4096)?;
    Ok(json!({"image":data,"generated":true}))
}
pub fn generate(p: &Value) -> Result<Value> {
    let key = text(&p["apiKey"]).trim();
    if key.len() < 20 || key.len() > 512 || !key.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("Enter a valid Gemini API key from Google AI Studio.".into());
    }
    let body = request(text(&p["image"]))?;
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(240))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(err)?;
    let response = client
        .post(ENDPOINT)
        .header("x-goog-api-key", key)
        .header("Api-Revision", "2026-05-20")
        .json(&body)
        .send()
        .map_err(|_| {
            "Gemini could not be reached. Check your connection and try again.".to_string()
        })?;
    let status = response.status();
    if !status.is_success() {
        return Err(match status.as_u16(){401|403=>"Gemini rejected the API key or image-generation access. Check your key, project and billing in Google AI Studio.",429=>"Gemini quota was reached. Check your API quota and billing, then try again.",_=>"Gemini could not generate this illustration. Check model access or try another photo."}.into());
    }
    let mut bytes = Vec::new();
    response
        .take(24_000_001)
        .read_to_end(&mut bytes)
        .map_err(err)?;
    if bytes.len() > 24_000_000 {
        return Err("Gemini returned an image that is too large.".into());
    }
    output(
        &serde_json::from_slice(&bytes)
            .map_err(|_| "Gemini returned an unreadable response.".to_string())?,
    )
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stateless_request_and_image_response() {
        let image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=";
        let body = request(image).unwrap();
        assert_eq!(body["store"], false);
        assert!(body.get("apiKey").is_none());
        let data = image.split_once(',').unwrap().1;
        let result=output(&json!({"steps":[{"type":"model_output","content":[{"type":"image","mime_type":"image/png","data":data}]}]})).unwrap();
        assert_eq!(result["image"], image);
        assert!(output(
            &json!({"steps":[{"type":"model_output","content":[{"type":"text","text":"Sorry"}]}]})
        )
        .is_err());
        assert!(request("https://example.com/board.jpg").is_err());
    }
}
