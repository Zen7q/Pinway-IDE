//! Cloudflare Workers AI image redraw. Credentials live only in the OS credential store.
use crate::{
    projects::{err, Result},
    text,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::blocking::multipart::{Form, Part};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{io::Read, time::Duration};
const MODEL: &str = "@cf/black-forest-labs/flux-2-klein-4b";
#[derive(Serialize, Deserialize)]
struct Credentials {
    account: String,
    token: String,
}
fn credential() -> Result<keyring::Entry> {
    keyring::Entry::new("dev.binio.pinway.cloudflare-workers-ai", "credentials")
        .map_err(|_| "The system credential store is unavailable.".into())
}
fn saved_credentials() -> Result<Option<Credentials>> {
    match credential()?.get_password() {
        Ok(value) => serde_json::from_str(&value).map(Some).map_err(|_| "Saved Cloudflare credentials are unreadable. Save them again.".into()),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("Cannot read saved credentials. Unlock your system keychain or enter them for this request.".into()),
    }
}
fn validate(c: &Credentials) -> Result<()> {
    if c.account.len() != 32 || !c.account.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Enter the 32-character Cloudflare Account ID, not a Zone ID or email.".into());
    }
    if c.token.len() < 20 || c.token.len() > 512 || !c.token.bytes().all(|b| b.is_ascii_graphic()) {
        return Err(
            "Enter a Cloudflare API token with Workers AI Read and Edit permissions.".into(),
        );
    }
    Ok(())
}
fn resolve(p: &Value) -> Result<Credentials> {
    let account = text(&p["accountId"]).trim();
    let token = text(&p["apiToken"]).trim();
    let saved = if account.is_empty() || token.is_empty() {
        saved_credentials()?
    } else {
        None
    };
    let c = Credentials {
        account: if account.is_empty() {
            saved
                .as_ref()
                .map(|c| c.account.clone())
                .unwrap_or_default()
        } else {
            account.into()
        },
        token: if token.is_empty() {
            saved.as_ref().map(|c| c.token.clone()).unwrap_or_default()
        } else {
            token.into()
        },
    };
    validate(&c)?;
    Ok(c)
}
pub fn credentials(p: &Value) -> Result<Value> {
    match text(&p["op"]) {
        "photoAiStatus" => Ok(match saved_credentials()? {
            Some(c) => json!({"saved":true,"accountId":c.account}),
            None => json!({"saved":false}),
        }),
        "photoAiSaveCredentials" => {
            let c = resolve(p)?;
            credential()?
                .set_password(&serde_json::to_string(&c).map_err(err)?)
                .map_err(|_| {
                    "Could not save Cloudflare credentials in the system credential store."
                        .to_string()
                })?;
            Ok(json!({"saved":true,"accountId":c.account}))
        }
        "photoAiDeleteCredentials" => {
            match credential()?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => (),
                Err(_) => return Err("Could not remove saved Cloudflare credentials.".into()),
            }
            Ok(json!({"saved":false}))
        }
        _ => Err("Unknown Cloudflare credential action.".into()),
    }
}
fn request(image: &str) -> Result<Form> {
    crate::designer_photos::validate_asset(image, 12_000_000, 512)?;
    let (prefix, data) = image.split_once(',').ok_or("Invalid source photo.")?;
    let mime = prefix
        .strip_prefix("data:")
        .and_then(|s| s.strip_suffix(";base64"))
        .ok_or("Invalid photo format.")?;
    let part = Part::bytes(STANDARD.decode(data).map_err(err)?)
        .file_name(if mime == "image/png" {
            "component.png"
        } else {
            "component.jpg"
        })
        .mime_str(mime)
        .map_err(err)?;
    Ok(Form::new().text("prompt","Redraw the electronic board, sensor, module or component in the reference image 0 as a clean, accurate Fritzing-style breadboard component illustration. Orthographic TOP VIEW, flat 2D vector-like technical drawing. Reconstruct the PCB outline, USB/power sockets, shielded radio module, chips, buttons, mounting holes, capacitors and both rows of gold pin pads in their correct relative positions. Use crisp outlines and restrained flat colours, with readable original markings only where legible. Preserve the exact physical board model and visible pin count; do not invent pins, labels or decorative parts. Use gray metal for sockets so no physical component merges into the white background. Remove perspective, photographic lighting, texture, shadows, reflections and surroundings. Isolate exactly ONE component, fully visible with a small margin, on a perfectly uniform pure-white background (#FFFFFF) for automatic transparent cutout. Do not draw a checkerboard. Return only the finished board illustration. The result is visual artwork, not an electrical pinout.")
        .text("width","1024").text("height","1024").part("input_image_0",part))
}
fn output(value: &Value) -> Result<Value> {
    let encoded = value["result"]["image"]
        .as_str()
        .or_else(|| value["image"].as_str())
        .ok_or("Cloudflare returned no illustration. Try another photo.")?;
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|_| "Cloudflare returned an unreadable image.".to_string())?;
    let mime = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        "image/png"
    } else if bytes.starts_with(&[0xff, 0xd8]) {
        "image/jpeg"
    } else {
        return Err("Cloudflare returned an unsupported image format.".into());
    };
    let image = format!("data:{mime};base64,{encoded}");
    crate::designer_photos::validate_asset(&image, 12_000_000, 4096)?;
    Ok(json!({"image":image,"generated":true}))
}
fn api_error(status: u16, value: &Value, token: &str) -> String {
    let message = text(&value["errors"][0]["message"]).replace(token, "[redacted]");
    let detail = message
        .lines()
        .next()
        .unwrap_or("")
        .chars()
        .take(400)
        .collect::<String>();
    let hint = match status {
        401 | 403 => "Check the Account ID and API token's Workers AI Read and Edit permissions.",
        429 => "Workers AI quota or rate limit reached. Check your Cloudflare usage.",
        _ => "Try again or check Workers AI access in Cloudflare.",
    };
    format!(
        "Cloudflare ({status}): {} {hint}",
        if detail.is_empty() {
            "Image generation failed."
        } else {
            &detail
        }
    )
}
pub fn generate(p: &Value) -> Result<Value> {
    let c = resolve(p)?;
    let body = request(text(&p["image"]))?;
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(240))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(err)?;
    let response = client
        .post(format!(
            "https://api.cloudflare.com/client/v4/accounts/{}/ai/run/{MODEL}",
            c.account
        ))
        .bearer_auth(&c.token)
        .multipart(body)
        .send()
        .map_err(|_| {
            "Cloudflare could not be reached. Check your connection and try again.".to_string()
        })?;
    let status = response.status();
    let mut bytes = Vec::new();
    response
        .take(if status.is_success() {
            24_000_001
        } else {
            16_384
        })
        .read_to_end(&mut bytes)
        .map_err(err)?;
    if bytes.len() > 24_000_000 {
        return Err("Cloudflare returned an image that is too large.".into());
    }
    let value: Value = serde_json::from_slice(&bytes)
        .map_err(|_| format!("Cloudflare returned an unreadable response (HTTP {status})."))?;
    if !status.is_success() || value["success"] == false {
        return Err(api_error(status.as_u16(), &value, &c.token));
    }
    output(&value)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reference_upload_image_response_and_safe_errors() {
        let image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=";
        let form = request(image).unwrap();
        let mut body = reqwest::blocking::Client::new()
            .post("http://localhost")
            .multipart(form)
            .build()
            .unwrap();

        // Multipart builder must generate a boundary; the request is not JSON.
        assert!(body.headers()["content-type"]
            .to_str()
            .unwrap()
            .starts_with("multipart/form-data; boundary="));
        let upload = body.body_mut().as_mut().unwrap().buffer().unwrap();
        let upload_text = String::from_utf8_lossy(upload);
        assert!(upload_text.contains("name=\"input_image_0\""));
        assert!(upload_text.contains("name=\"prompt\""));
        assert!(upload.windows(8).any(|b| b == b"\x89PNG\r\n\x1a\n"));
        let data = image.split_once(',').unwrap().1;
        assert_eq!(
            output(&json!({"success":true,"result":{"image":data}})).unwrap()["image"],
            image
        );
        assert!(output(&json!({"result":{}})).is_err());
        assert!(request("https://example.com/board.jpg").is_err());
        let token = "secretExampleToken1234567890";
        let error = api_error(
            429,
            &json!({"errors":[{"message":format!("Quota for {token}")}]}),
            token,
        );
        assert!(error.contains("quota"));
        assert!(!error.contains(token));
        assert!(validate(&Credentials {
            account: "bad/account".into(),
            token: token.into()
        })
        .is_err());
    }
}
