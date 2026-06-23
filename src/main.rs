//! ColRenta-RS — Local Colombian income tax declaration (Formulario 210).
//!
//! Run modes:
//!   colrenta tui          — Interactive terminal wizard (ratatui)
//!   colrenta web          — Delegates to Node.js web server
//!   colrenta demo         — Run calculation with dummy data via engine bridge
//!   colrenta calculate    — Pipe canonical JSON to tax engine

mod cli;
mod engine;
mod models;

use anyhow::Result;
use clap::Parser;

#[derive(Parser)]
#[command(name = "colrenta", version = "1.0.0", about = "ColRenta-RS — Declaración local Formulario 210")]
struct Args {
    #[command(subcommand)]
    command: Option<cli::Command>,
}

fn main() -> Result<()> {
    let args = Args::parse();
    match args.command.unwrap_or(cli::Command::Tui) {
        cli::Command::Tui => cli::run_tui(),
        cli::Command::Web => cli::run_web_server(),
        cli::Command::Demo => cli::run_demo(),
        cli::Command::Calculate { file } => cli::run_calculate(file),
        cli::Command::Cli => cli::run_node_cli(),
    }
}