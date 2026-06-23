//! Ratatui-based TUI wizard for Formulario 210.
//!
//! Provides launch menu, profile selection, and delegates calculation to engine bridge.

use crate::engine;
use crate::models::*;
use anyhow::Result;
use crossterm::event::{self, Event, KeyCode, KeyEventKind};
use crossterm::execute;
use crossterm::terminal::{disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen};
use ratatui::layout::{Constraint, Direction, Layout, Rect};
use ratatui::style::{Color, Modifier, Style, Stylize};
use ratatui::text::{Line, Span, Text};
use ratatui::widgets::{Block, Borders, List, ListItem, Paragraph, Wrap};
use ratatui::DefaultTerminal;
use std::fs;
use std::io::{self, stdout};
use std::path::PathBuf;
use std::time::Duration;

#[derive(Clone, Copy, PartialEq)]
enum Screen {
    Launch,
    Profile,
    Trabajo,
    Honorarios,
    Patrimonio,
    Deducciones,
    Review,
    Results,
}

struct WizardState {
    screen: Screen,
    menu_idx: usize,
    profile_flags: [bool; 4],
    extra_flags: [bool; 4],
    cc: String,
    name: String,
    casilla32: String,
    salud: String,
    pension: String,
    retencion_trabajo: String,
    casilla36: String,
    costos: String,
    retencion_honorarios: String,
    inmuebles: String,
    cuentas: String,
    vehiculos: String,
    deudas: String,
    dependientes: String,
    salud_prepagada: String,
    intereses: String,
    afc: String,
    factura: String,
    input_focus: usize,
    result_json: Option<serde_json::Value>,
    message: String,
}

impl Default for WizardState {
    fn default() -> Self {
        Self {
            screen: Screen::Launch,
            menu_idx: 0,
            profile_flags: [true, false, false, false],
            extra_flags: [false; 4],
            cc: String::new(),
            name: "Declarante".into(),
            casilla32: String::new(),
            salud: String::new(),
            pension: String::new(),
            retencion_trabajo: String::new(),
            casilla36: String::new(),
            costos: String::new(),
            retencion_honorarios: String::new(),
            inmuebles: String::new(),
            cuentas: String::new(),
            vehiculos: String::new(),
            deudas: String::new(),
            dependientes: String::new(),
            salud_prepagada: String::new(),
            intereses: String::new(),
            afc: String::new(),
            factura: String::new(),
            input_focus: 0,
            result_json: None,
            message: String::new(),
        }
    }
}

fn project_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn load_instructivo(key: &str) -> (String, String) {
    let path = project_root().join("data/instructivo.json");
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
            if let Some(section) = json.get(key) {
                let title = section["title"].as_str().unwrap_or("").to_string();
                let text = section["text"].as_str().unwrap_or("").to_string();
                return (title, text);
            }
        }
    }
    (String::new(), String::new())
}

fn load_demo() -> CanonicalForm210 {
    let path = project_root().join("data/dummy.json");
    let raw = fs::read_to_string(path).expect("dummy.json");
    serde_json::from_str(&raw).expect("parse dummy.json")
}

fn format_cop(n: i64) -> String {
    let s = n.abs().to_string();
    let mut out = String::new();
    for (i, c) in s.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            out.push('.');
        }
        out.push(c);
    }
    let formatted: String = out.chars().rev().collect();
    if n < 0 {
        format!("-${formatted}")
    } else {
        format!("${formatted}")
    }
}

pub fn run() -> Result<()> {
    enable_raw_mode()?;
    let mut stdout = stdout();
    execute!(stdout, EnterAlternateScreen)?;
    let terminal = ratatui::init();
    let result = run_app(terminal);
    ratatui::restore();
    disable_raw_mode()?;
    execute!(stdout, LeaveAlternateScreen)?;
    result
}

fn run_app(mut terminal: DefaultTerminal) -> Result<()> {
    let mut state = WizardState::default();
    loop {
        terminal.draw(|f| ui(f, &state))?;
        if event::poll(Duration::from_millis(100))? {
            if let Event::Key(key) = event::read()? {
                if key.kind != KeyEventKind::Press {
                    continue;
                }
                match key.code {
                    KeyCode::Char('q') => break,
                    KeyCode::Esc => {
                        if state.screen == Screen::Launch {
                            break;
                        }
                        state.screen = prev_screen(state.screen);
                    }
                    KeyCode::Up => state.menu_idx = state.menu_idx.saturating_sub(1),
                    KeyCode::Down => state.menu_idx = state.menu_idx.saturating_add(1),
                    KeyCode::Tab => state.input_focus = state.input_focus.saturating_add(1),
                    KeyCode::BackTab => state.input_focus = state.input_focus.saturating_sub(1),
                    KeyCode::Enter => handle_enter(&mut state)?,
                    KeyCode::Char(c) if state.screen != Screen::Launch => {
                        append_char(&mut state, c);
                    }
                    KeyCode::Backspace => backspace(&mut state),
                    _ => {}
                }
            }
        }
        if state.screen == Screen::Results && state.result_json.is_some() {
            // stay on results until user quits
        }
    }
    Ok(())
}

fn prev_screen(s: Screen) -> Screen {
    match s {
        Screen::Profile => Screen::Launch,
        Screen::Trabajo => Screen::Profile,
        Screen::Honorarios => Screen::Trabajo,
        Screen::Patrimonio => Screen::Honorarios,
        Screen::Deducciones => Screen::Patrimonio,
        Screen::Review => Screen::Deducciones,
        Screen::Results => Screen::Review,
        _ => Screen::Launch,
    }
}

fn next_screen(s: Screen, state: &WizardState) -> Screen {
    match s {
        Screen::Launch => Screen::Profile,
        Screen::Profile => Screen::Trabajo,
        Screen::Trabajo => {
            if state.profile_flags[1] || state.profile_flags[3] {
                Screen::Honorarios
            } else {
                Screen::Patrimonio
            }
        }
        Screen::Honorarios => Screen::Patrimonio,
        Screen::Patrimonio => Screen::Deducciones,
        Screen::Deducciones => Screen::Review,
        Screen::Review => Screen::Results,
        Screen::Results => Screen::Results,
    }
}

fn handle_enter(state: &mut WizardState) -> Result<()> {
    match state.screen {
        Screen::Launch => {
            match state.menu_idx {
                0 => state.screen = Screen::Profile,
                1 => {
                    let demo = load_demo();
                    state.cc = demo.metadata.cc.clone();
                    state.name = demo.metadata.name.clone();
                    state.casilla32 = demo.cedulas.trabajo.as_ref().map(|t| t.casilla32.to_string()).unwrap_or_default();
                    state.salud = demo.cedulas.trabajo.as_ref().map(|t| t.casilla33_salud.to_string()).unwrap_or_default();
                    state.pension = demo.cedulas.trabajo.as_ref().map(|t| t.casilla33_pension.to_string()).unwrap_or_default();
                    state.retencion_trabajo = demo.cedulas.trabajo.as_ref().map(|t| t.retencion.to_string()).unwrap_or_default();
                    state.casilla36 = demo.cedulas.honorarios.as_ref().map(|h| h.casilla36.to_string()).unwrap_or_default();
                    state.costos = demo.cedulas.honorarios.as_ref().map(|h| h.costos.to_string()).unwrap_or_default();
                    state.inmuebles = demo.patrimonio.inmuebles.to_string();
                    state.cuentas = demo.patrimonio.cuentas.to_string();
                    state.vehiculos = demo.patrimonio.vehiculos.to_string();
                    state.deudas = demo.patrimonio.deudas.to_string();
                    state.dependientes = demo.special.dependientes.to_string();
                    state.salud_prepagada = demo.special.salud_prepagada.to_string();
                    state.intereses = demo.special.intereses_vivienda.to_string();
                    state.afc = demo.special.afc.to_string();
                    state.factura = demo.special.compras_factura_1pct.to_string();
                    state.screen = Screen::Review;
                }
                _ => {}
            }
        }
        Screen::Review => {
            let form = build_canonical(state);
            match engine::calculate(&form) {
                Ok(json) => {
                    state.result_json = Some(json);
                    state.screen = Screen::Results;
                }
                Err(e) => state.message = format!("Error: {e}"),
            }
        }
        Screen::Results => {}
        _ => state.screen = next_screen(state.screen, state),
    }
    Ok(())
}

fn parse_u64(s: &str) -> u64 {
    s.parse().unwrap_or(0)
}

fn build_canonical(state: &WizardState) -> CanonicalForm210 {
    let mut cedulas = Cedulas::default();
    let c32 = parse_u64(&state.casilla32);
    if c32 > 0 {
        cedulas.trabajo = Some(Trabajo {
            casilla32: c32,
            casilla33_salud: parse_u64(&state.salud),
            casilla33_pension: parse_u64(&state.pension),
            casilla33_fsp: 0,
            retencion: parse_u64(&state.retencion_trabajo),
        });
    }
    let c36 = parse_u64(&state.casilla36);
    if c36 > 0 {
        cedulas.honorarios = Some(Honorarios {
            casilla36: c36,
            costos: parse_u64(&state.costos),
            salud: 0,
            pension: 0,
            retencion: parse_u64(&state.retencion_honorarios),
            has_more_than_one_employee: false,
        });
    }

    CanonicalForm210 {
        ingestion: IngestionMeta {
            method: "manual".into(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            confidence: 1.0,
        },
        metadata: Metadata {
            cc: if state.cc.is_empty() { "0000000000".into() } else { state.cc.clone() },
            name: state.name.clone(),
            year: 2025,
            is_resident: true,
            profiles: vec!["empleado".into()],
        },
        flags: Flags::default(),
        cedulas,
        patrimonio: Patrimonio {
            inmuebles: parse_u64(&state.inmuebles),
            cuentas: parse_u64(&state.cuentas),
            vehiculos: parse_u64(&state.vehiculos),
            deudas: parse_u64(&state.deudas),
        },
        special: Special {
            dependientes: parse_u64(&state.dependientes) as u8,
            salud_prepagada: parse_u64(&state.salud_prepagada),
            intereses_vivienda: parse_u64(&state.intereses),
            afc: parse_u64(&state.afc),
            compras_factura_1pct: parse_u64(&state.factura),
            ..Default::default()
        },
        issues: vec![],
    }
}

fn current_field(state: &mut WizardState) -> &mut String {
    match (state.screen, state.input_focus) {
        (Screen::Profile, 0) => &mut state.cc,
        (Screen::Profile, 1) => &mut state.name,
        (Screen::Trabajo, 0) => &mut state.casilla32,
        (Screen::Trabajo, 1) => &mut state.salud,
        (Screen::Trabajo, 2) => &mut state.pension,
        (Screen::Trabajo, 3) => &mut state.retencion_trabajo,
        (Screen::Honorarios, 0) => &mut state.casilla36,
        (Screen::Honorarios, 1) => &mut state.costos,
        (Screen::Honorarios, 2) => &mut state.retencion_honorarios,
        (Screen::Patrimonio, 0) => &mut state.inmuebles,
        (Screen::Patrimonio, 1) => &mut state.cuentas,
        (Screen::Patrimonio, 2) => &mut state.vehiculos,
        (Screen::Patrimonio, 3) => &mut state.deudas,
        (Screen::Deducciones, 0) => &mut state.dependientes,
        (Screen::Deducciones, 1) => &mut state.salud_prepagada,
        (Screen::Deducciones, 2) => &mut state.intereses,
        (Screen::Deducciones, 3) => &mut state.afc,
        (Screen::Deducciones, 4) => &mut state.factura,
        _ => &mut state.message,
    }
}

fn append_char(state: &mut WizardState, c: char) {
    if c.is_ascii_digit() || c.is_ascii_alphabetic() || c == ' ' {
        current_field(state).push(c);
    }
}

fn backspace(state: &mut WizardState) {
    current_field(state).pop();
}

fn ui(f: &mut ratatui::Frame, state: &WizardState) {
    let chunks = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Percentage(65), Constraint::Percentage(35)])
        .split(f.area());

    let main_block = Block::default()
        .title(" ColRenta-RS v1.0 — Formulario 210 ")
        .borders(Borders::ALL)
        .border_style(Style::default().fg(Color::Cyan));

    let content = match state.screen {
        Screen::Launch => launch_ui(state),
        Screen::Profile => profile_ui(state),
        Screen::Trabajo => field_ui("Casilla 32 — Salarios", &[
            ("Ingresos brutos", &state.casilla32, 0),
            ("Aportes salud", &state.salud, 1),
            ("Aportes pensión", &state.pension, 2),
            ("Retención", &state.retencion_trabajo, 3),
        ]),
        Screen::Honorarios => field_ui("Casilla 36 — Honorarios", &[
            ("Ingresos honorarios", &state.casilla36, 0),
            ("Costos/gastos", &state.costos, 1),
            ("Retención", &state.retencion_honorarios, 2),
        ]),
        Screen::Patrimonio => field_ui("Patrimonio 31-dic-2025", &[
            ("Inmuebles", &state.inmuebles, 0),
            ("Cuentas", &state.cuentas, 1),
            ("Vehículos", &state.vehiculos, 2),
            ("Deudas", &state.deudas, 3),
        ]),
        Screen::Deducciones => field_ui("Deducciones", &[
            ("Dependientes", &state.dependientes, 0),
            ("Salud prepagada", &state.salud_prepagada, 1),
            ("Intereses vivienda", &state.intereses, 2),
            ("AFC", &state.afc, 3),
            ("Factura electrónica", &state.factura, 4),
        ]),
        Screen::Review => review_ui(state),
        Screen::Results => results_ui(state),
    };

    let paragraph = Paragraph::new(content)
        .block(main_block)
        .wrap(Wrap { trim: true });

    f.render_widget(paragraph, chunks[0]);

    let instructivo_key = match state.screen {
        Screen::Launch => "launch",
        Screen::Profile => "profile",
        Screen::Trabajo => "cedula",
        Screen::Honorarios => "honorarios",
        Screen::Patrimonio => "patrimonio",
        Screen::Deducciones => "deducciones",
        Screen::Review | Screen::Results => "review",
    };
    let (title, text) = load_instructivo(instructivo_key);
    let help = Paragraph::new(Text::from(vec![
        Line::from(Span::styled(title, Style::default().fg(Color::Yellow).add_modifier(Modifier::BOLD))),
        Line::from(""),
        Line::from(text),
        Line::from(""),
        Line::from(Span::styled("↑↓ navegar • Enter confirmar • Esc atrás • q salir", Style::default().fg(Color::DarkGray))),
    ]))
    .block(Block::default().title(" Instructivo DIAN ").borders(Borders::ALL).border_style(Style::default().fg(Color::Yellow)))
    .wrap(Wrap { trim: true });
    f.render_widget(help, chunks[1]);
}

fn launch_ui(state: &WizardState) -> Text<'static> {
    let items = vec![
        ListItem::new(if state.menu_idx == 0 { "> Nueva declaración" } else { "  Nueva declaración" }),
        ListItem::new(if state.menu_idx == 1 { "> Datos de demostración" } else { "  Datos de demostración" }),
        ListItem::new("  Importar OCR/LLM (próximamente)"),
    ];
    Text::from(vec![
        Line::from(""),
        Line::from(Span::styled("Bienvenido a ColRenta-RS", Style::default().add_modifier(Modifier::BOLD))),
        Line::from("Declaración local y privada — Año gravable 2025"),
        Line::from(""),
    ])
}

fn profile_ui(state: &WizardState) -> Text<'static> {
    Text::from(vec![
        Line::from(Span::styled("Perfil del declarante", Style::default().add_modifier(Modifier::BOLD))),
        Line::from(""),
        Line::from(format!(
            "Cédula{}: {}",
            if state.input_focus == 0 { " ◄" } else { "" },
            if state.cc.is_empty() { "_" } else { &state.cc }
        )),
        Line::from(format!(
            "Nombre{}: {}",
            if state.input_focus == 1 { " ◄" } else { "" },
            &state.name
        )),
        Line::from(""),
        Line::from("Perfiles: Empleado | Independiente | Pensionado | Mixto"),
        Line::from("(Use Node CLI para selección completa: colrenta cli)"),
    ])
}

fn field_ui<'a>(title: &str, fields: &[(&str, &'a str, usize)]) -> Text<'a> {
    let mut lines = vec![
        Line::from(Span::styled(title.to_string(), Style::default().add_modifier(Modifier::BOLD))),
        Line::from(""),
    ];
    for (label, value, idx) in fields {
        let marker = if *idx == 0 { " ◄" } else { "" };
        lines.push(Line::from(format!("{label}{marker}: {value}")));
    }
    lines.push(Line::from(""));
    lines.push(Line::from("Tab: siguiente campo • Enter: continuar"));
    Text::from(lines)
}

fn review_ui(state: &WizardState) -> Text<'static> {
    let form = build_canonical(state);
    Text::from(vec![
        Line::from(Span::styled("Revisión final", Style::default().add_modifier(Modifier::BOLD))),
        Line::from(""),
        Line::from(format!("Declarante: {} (CC {})", form.metadata.name, form.metadata.cc)),
        Line::from(format!("Salarios: {}", format_cop(form.cedulas.trabajo.as_ref().map(|t| t.casilla32 as i64).unwrap_or(0)))),
        Line::from(format!("Honorarios: {}", format_cop(form.cedulas.honorarios.as_ref().map(|h| h.casilla36 as i64).unwrap_or(0)))),
        Line::from(""),
        Line::from("Enter: Calcular declaración"),
    ])
}

fn results_ui(state: &WizardState) -> Text<'static> {
    let mut lines = vec![
        Line::from(Span::styled("Resultado", Style::default().fg(Color::Green).add_modifier(Modifier::BOLD))),
        Line::from(""),
    ];
    if let Some(ref json) = state.result_json {
        if let Some(result) = json.get("result") {
            let neto = result["impuestoNeto"].as_i64().unwrap_or(0);
            let saldo = result["saldoAPagar"].as_i64().unwrap_or(0);
            let favor = result["saldoAFavor"].as_i64().unwrap_or(0);
            let obligado = result["obligadoDeclarar"].as_bool().unwrap_or(false);
            lines.push(Line::from(format!("Obligado a declarar: {}", if obligado { "SÍ" } else { "NO" })));
            lines.push(Line::from(format!("Impuesto neto: {}", format_cop(neto))));
            if saldo > 0 {
                lines.push(Line::from(Span::styled(format!("Saldo a PAGAR: {}", format_cop(saldo)), Style::default().fg(Color::Red))));
            } else {
                lines.push(Line::from(Span::styled(format!("Saldo a FAVOR: {}", format_cop(favor)), Style::default().fg(Color::Green))));
            }
        }
    }
    lines.push(Line::from(""));
    lines.push(Line::from("q: Salir"));
    Text::from(lines)
}