//! OCR ingestion pipeline (future).
//!
//! Planned: pdfium-render + tesseract-rs → canonical JSON + per-field confidence.
//! Low confidence fields auto-open manual editor for that section.