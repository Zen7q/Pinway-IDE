//! Stage local Arduino libraries without following links or replacing user files.
use crate::projects::{err, Result};
use std::{
    collections::HashSet,
    fs,
    io::Read,
    path::{Component, Path},
};
use tempfile::NamedTempFile;
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};
const LIMIT: u64 = 128 * 1024 * 1024;
const FILES: usize = 4096;

fn safe_name(name: &str) -> bool {
    !name.is_empty()
        && !name.contains(['\\', ':'])
        && Path::new(name)
            .components()
            .all(|p| matches!(p, Component::Normal(_)))
}

pub fn stage(source: &Path) -> Result<NamedTempFile> {
    let mut output = NamedTempFile::new().map_err(err)?;
    if source.is_dir() {
        let root = source
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or("Invalid library folder name.")?;
        let name: String = root
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        let mut writer = ZipWriter::new(output.as_file_mut());
        let mut total = 0;
        let mut count = 0;
        let mut header = false;
        folder(
            source,
            &name,
            &mut writer,
            &mut total,
            &mut count,
            &mut header,
            0,
        )?;
        if !header {
            return Err("Select an Arduino library folder containing .h or .hpp files.".into());
        }
        writer.finish().map_err(err)?;
    } else {
        if !source
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("zip"))
        {
            return Err("Select an Arduino library ZIP file.".into());
        }
        let file = fs::File::open(source).map_err(err)?;
        if file.metadata().map_err(err)?.len() > LIMIT {
            return Err("The library exceeds 128 MB.".into());
        }
        std::io::copy(&mut file.take(LIMIT + 1), output.as_file_mut()).map_err(err)?;
    }
    validate(output.path())?;
    Ok(output)
}

fn folder(
    root: &Path,
    prefix: &str,
    writer: &mut ZipWriter<&mut fs::File>,
    total: &mut u64,
    count: &mut usize,
    header: &mut bool,
    depth: usize,
) -> Result<()> {
    if depth > 32 {
        return Err("The library contains too many nested folders.".into());
    }
    for item in fs::read_dir(root).map_err(err)? {
        let item = item.map_err(err)?;
        let name = item.file_name();
        let name = name.to_str().ok_or("Invalid library filename.")?;
        if name.starts_with('.') || name == "__MACOSX" {
            continue;
        }
        if !safe_name(name) {
            return Err("Invalid library filename.".into());
        }
        let kind = item.file_type().map_err(err)?;
        let path = item.path();
        let relative = format!("{prefix}/{name}");
        if kind.is_dir() {
            folder(&path, &relative, writer, total, count, header, depth + 1)?;
        } else if kind.is_file() {
            let mut input = fs::File::open(&path).map_err(err)?;
            *total += input.metadata().map_err(err)?.len();
            *count += 1;
            if *total > LIMIT || *count > FILES {
                return Err("The library exceeds 128 MB or 4096 files.".into());
            }
            *header |= path
                .extension()
                .is_some_and(|s| s.eq_ignore_ascii_case("h") || s.eq_ignore_ascii_case("hpp"));
            writer
                .start_file(
                    relative,
                    SimpleFileOptions::default()
                        .compression_method(zip::CompressionMethod::Deflated),
                )
                .map_err(err)?;
            let copied = std::io::copy(&mut Read::by_ref(&mut input).take(LIMIT + 1), writer)
                .map_err(err)?;
            if copied > LIMIT {
                return Err("The library exceeds 128 MB.".into());
            }
        } else {
            return Err("Linked files are not supported in local libraries.".into());
        }
    }
    Ok(())
}

fn validate(path: &Path) -> Result<()> {
    let mut archive = ZipArchive::new(fs::File::open(path).map_err(err)?)
        .map_err(|_| "Invalid library ZIP file.".to_string())?;
    if archive.len() > FILES {
        return Err("The library contains too many files.".into());
    }
    let mut names = HashSet::new();
    let mut total = 0u64;
    let mut header = false;
    for i in 0..archive.len() {
        let entry = archive.by_index(i).map_err(err)?;
        let name = entry.name().trim_end_matches('/');
        if !safe_name(name)
            || !names.insert(name.to_lowercase())
            || entry.unix_mode().is_some_and(|m| m & 0o170000 == 0o120000)
        {
            return Err("Unsafe or duplicate path in library ZIP.".into());
        }
        total = total
            .checked_add(entry.size())
            .ok_or("The library is too large.")?;
        if total > LIMIT {
            return Err("The library exceeds 128 MB.".into());
        }
        header |= Path::new(name)
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("h") || s.eq_ignore_ascii_case("hpp"));
    }
    if !header {
        return Err("This ZIP does not contain Arduino library headers.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    #[test]
    fn folder_is_staged_without_modifying_source() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir(dir.path().join("src")).unwrap();
        fs::write(dir.path().join("src/Test.h"), "#pragma once").unwrap();
        let archive = stage(dir.path()).unwrap();
        assert!(validate(archive.path()).is_ok());
        assert!(dir.path().join("src/Test.h").is_file());
    }
    #[test]
    fn invalid_folder_and_zip_are_rejected() {
        let dir = tempfile::tempdir().unwrap();
        assert!(stage(dir.path()).is_err());
        let file = dir.path().join("broken.zip");
        fs::write(&file, "not zip").unwrap();
        assert!(stage(&file).is_err());
    }
    #[test]
    fn traversal_and_duplicate_paths_are_rejected() {
        for names in [["../Test.h", "Lib/Test.h"], ["Lib/Test.h", "lib/test.h"]] {
            let mut file = NamedTempFile::new().unwrap();
            {
                let mut zip = ZipWriter::new(file.as_file_mut());
                for name in names {
                    zip.start_file(name, SimpleFileOptions::default()).unwrap();
                    zip.write_all(b"#pragma once").unwrap();
                }
                zip.finish().unwrap();
            }
            assert!(validate(file.path()).is_err());
        }
    }
    #[cfg(unix)]
    #[test]
    fn folder_links_are_rejected() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("Test.h"), "test").unwrap();
        std::os::unix::fs::symlink("Test.h", dir.path().join("Link.h")).unwrap();
        assert!(stage(dir.path()).is_err());
    }
}
