//! Canonical Formulario 210 JSON models.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CanonicalForm210 {
    pub ingestion: IngestionMeta,
    pub metadata: Metadata,
    #[serde(default)]
    pub flags: Flags,
    #[serde(default)]
    pub cedulas: Cedulas,
    #[serde(default)]
    pub patrimonio: Patrimonio,
    #[serde(default)]
    pub special: Special,
    #[serde(default)]
    pub issues: Vec<Issue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestionMeta {
    pub method: String,
    pub timestamp: String,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Metadata {
    pub cc: String,
    #[serde(default)]
    pub name: String,
    pub year: u16,
    #[serde(default = "default_true")]
    pub is_resident: bool,
    #[serde(default)]
    pub profiles: Vec<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Flags {
    pub tiene_dependientes: bool,
    pub patrimonio_mayor_umbral: bool,
    pub ingresos_exterior: bool,
    pub ganancia_ocasional: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Cedulas {
    pub trabajo: Option<Trabajo>,
    pub honorarios: Option<Honorarios>,
    pub capital: Option<Capital>,
    pub dividendos: Option<Dividendos>,
    pub pensiones: Option<Pensiones>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Trabajo {
    pub casilla32: u64,
    #[serde(default)]
    pub casilla33_salud: u64,
    #[serde(default)]
    pub casilla33_pension: u64,
    #[serde(default)]
    pub casilla33_fsp: u64,
    #[serde(default)]
    pub retencion: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Honorarios {
    pub casilla36: u64,
    #[serde(default)]
    pub costos: u64,
    #[serde(default)]
    pub salud: u64,
    #[serde(default)]
    pub pension: u64,
    #[serde(default)]
    pub retencion: u64,
    #[serde(default)]
    pub has_more_than_one_employee: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Capital {
    pub casilla38: u64,
    #[serde(default)]
    pub costos: u64,
    #[serde(default)]
    pub retencion: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dividendos {
    pub casilla40: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Pensiones {
    pub casilla42: u64,
    #[serde(default)]
    pub mesadas: u8,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Patrimonio {
    #[serde(default)]
    pub inmuebles: u64,
    #[serde(default)]
    pub cuentas: u64,
    #[serde(default)]
    pub vehiculos: u64,
    #[serde(default)]
    pub deudas: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Special {
    #[serde(default)]
    pub dependientes: u8,
    #[serde(default)]
    pub salud_prepagada: u64,
    #[serde(default)]
    pub intereses_vivienda: u64,
    #[serde(default)]
    pub gmf: u64,
    #[serde(default)]
    pub afc: u64,
    #[serde(default)]
    pub compras_factura_1pct: u64,
    #[serde(default)]
    pub donacion_alimentos: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Issue {
    pub field: String,
    pub message: String,
    pub confidence: f64,
}