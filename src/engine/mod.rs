//! Hybrid tax engine bridge — subprocess to Node.js colombia-tax-engine.

use crate::models::CanonicalForm210;
use anyhow::{Context, Result};
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};

fn project_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

/// Calculate taxes by piping canonical JSON to the Node engine bridge.
pub fn calculate(form: &CanonicalForm210) -> Result<serde_json::Value> {
    let root = project_root();
    let script = root.join("engine/calculate.mjs");
    let input = serde_json::to_string(form).context("Failed to serialize form")?;

    let mut child = Command::new("node")
        .arg(&script)
        .current_dir(&root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .context("Failed to spawn engine bridge (is Node.js installed?)")?;

    child
        .stdin
        .take()
        .context("Failed to open stdin")?
        .write_all(input.as_bytes())
        .context("Failed to write to engine bridge")?;

    let output = child.wait_with_output().context("Engine bridge failed")?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        anyhow::bail!("Engine calculation failed: {stderr}");
    }

    let result: serde_json::Value =
        serde_json::from_slice(&output.stdout).context("Failed to parse engine output")?;
    Ok(result)
}