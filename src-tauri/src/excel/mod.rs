use calamine::{Reader, open_workbook_auto};
use serde::Serialize;
use std::path::Path;

pub mod student;

#[derive(Debug, Serialize)]
pub struct ExcelPreview {
    pub file_name: String,
    pub sheet_name: String,
    pub rows: Vec<Vec<String>>,
    pub total_rows: usize,
    pub students: Vec<student::StudentRecord>,
    pub validation_issues: Vec<student::ValidationIssue>,
    pub parse_error: Option<String>,
}

pub fn read_excel_file(path: &str) -> Result<ExcelPreview, String> {
    let file_path = Path::new(path);

    if !file_path.exists() {
        return Err("O arquivo informado não foi encontrado.".to_string());
    }

    let file_name = file_path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("planilha.xlsx")
        .to_string();

    let mut workbook = open_workbook_auto(path)
        .map_err(|error| format!("Não foi possível abrir a planilha: {error}"))?;

    let sheet_names = workbook.sheet_names().to_owned();

    let sheet_name = sheet_names
        .first()
        .ok_or_else(|| "O arquivo não possui nenhuma planilha.".to_string())?
        .clone();

    let range = workbook
        .worksheet_range(&sheet_name)
        .map_err(|error| format!("Erro ao ler a planilha: {error}"))?;

    let rows: Vec<Vec<String>> = range
        .rows()
        .map(|row| row.iter().map(|cell| cell.to_string()).collect())
        .collect();

    let total_rows = rows.len();

    let (students, validation_issues, parse_error) = match student::parse_students(&rows) {
        Ok((students, issues)) => (students, issues, None),
        Err(error) => (Vec::new(), Vec::new(), Some(error)),
    };

    Ok(ExcelPreview {
        file_name,
        sheet_name,
        rows,
        total_rows,
        students,
        validation_issues,
        parse_error,
    })
}
