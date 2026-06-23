//! CLI entry points — TUI, web delegation, engine bridge.

use anyhow::{Context, Result};
use clap::Subcommand;
use std::path::PathBuf;
use std::process::Command;

#[derive(Subcommand)]
pub enum Command {
    /// Interactive TUI wizard (ratatui)
    Tui,
    /// Start local web server (Node.js)
    Web,
    /// Node.js interactive CLI wizard
    Cli,
    /// Run with dummy demonstration data
    Demo,
    /// Calculate from canonical JSON file
    Calculate {
        /// Path to canonical JSON
        #[arg(short, long)]
        file: Option<PathBuf>,
    },
}

fn project_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

/// Launch Node.js interactive wizard.
pub fn run_node_cli() -> Result<()> {
    let root = project_root();
    let status = Command::new("node")
        .arg(root.join("cli/wizard.mjs"))
        .current_dir(&root)
        .status()
        .context("Failed to launch Node.js CLI wizard")?;
    if !status.success() {
        anyhow::bail!("CLI wizard exited with status {status}");
    }
    Ok(())
}

/// Delegate web server to Node.js (HTML wizard + API).
pub fn run_web_server() -> Result<()> {
    let root = project_root();
    eprintln!("Starting ColRenta-RS web server at http://127.0.0.1:3847");
    let status = Command::new("node")
        .arg(root.join("server.mjs"))
        .current_dir(&root)
        .status()
        .context("Failed to launch web server")?;
    if !status.success() {
        anyhow::bail!("Web server exited with status {status}");
    }
    Ok(())
}

/// Run engine bridge with demo data.
pub fn run_demo() -> Result<()> {
    let root = project_root();
    let status = Command::new("node")
        .args([root.join("engine/calculate.mjs").to_str().unwrap(), "--demo"])
        .current_dir(&root)
        .status()
        .context("Failed to run demo calculation")?;
    if !status.success() {
        anyhow::bail!("Demo calculation failed");
    }
    Ok(())
}

/// Pipe canonical JSON through Node engine bridge.
pub fn run_calculate(file: Option<PathBuf>) -> Result<()> {
    let root = project_root();
    let script = root.join("engine/calculate.mjs");
    let mut cmd = Command::new("node");
    cmd.arg(&script).current_dir(&root);
    if let Some(path) = file {
        cmd.args(["--file", path.to_str().context("Invalid path")?]);
    }
    let status = cmd.status().context("Failed to run calculation")?;
    if !status.success() {
        anyhow::bail!("Calculation failed");
    }
    Ok(())
}

/// Ratatui TUI wizard — delegates to Node CLI when TTY is limited.
pub fn run_tui() -> Result<()> {
    // Full ratatui implementation in ui/tui.rs; fallback to Node CLI for compatibility.
    if std::env::var("COLRENTA_FORCE_NODE").is_ok() {
        return run_node_cli();
    }

    match crate::ui::tui::run() {
        Ok(()) => Ok(()),
        Err(e) => {
            eprintln!("TUI error ({e}), falling back to Node.js CLI wizard…");
            run_node_cli()
        }
    }
}

pub mod ui {
    pub mod tui;
}