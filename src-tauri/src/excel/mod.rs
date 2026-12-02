use calamine::{Reader, open_workbook_auto};
use serde::Serialize;
use std::path::Path;

pub mod student;

#[derive(Debug, Serialize)]
pub struct ExcelPreview {
    pub file_name: String,
    pub turma: String,
    pub sheet_name: String,
    pub rows: Vec<Vec<String>>,
    pub total_rows: usize,
    pub students: Vec<student::StudentRecord>,
    pub validation_issues: Vec<student::ValidationIssue>,
    pub parse_error: Option<String>,
}

fn extract_class_code(file_name: &str) -> Result<String, String> {
    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|name| name.to_str())
        .unwrap_or("");

    let (prefix, code) = stem.split_once('_').ok_or_else(|| {
        "Nome de arquivo inválido. Utilize o padrão nota_NUMERO.xlsx.".to_string()
    })?;

    if !prefix.eq_ignore_ascii_case("nota")
        || code.is_empty()
        || !code.chars().all(|c| c.is_ascii_digit())
    {
        return Err("Nome de arquivo inválido. Utilize o padrão nota_NUMERO.xlsx.".to_string());
    }

    Ok(code.to_string())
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

    let turma = extract_class_code(&file_name)?;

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
        turma,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn extracts_class_code_from_file_name() {
        assert_eq!(extract_class_code("nota_100.xlsx").unwrap(), "100");
        assert_eq!(extract_class_code("nota_200.xls").unwrap(), "200");
    }

    #[test]
    fn rejects_invalid_class_file_names() {
        assert!(extract_class_code("planilha.xlsx").is_err());
        assert!(extract_class_code("nota_abc.xlsx").is_err());
        assert!(extract_class_code("outra_100.xlsx").is_err());
    }

    #[test]
    fn reads_real_spreadsheet_when_available() {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .join("nota_100.xlsx");

        if !path.exists() {
            return;
        }

        let preview = read_excel_file(path.to_str().unwrap()).unwrap();

        assert_eq!(preview.turma, "100");
        assert!(!preview.students.is_empty());
        assert!(preview.parse_error.is_none());
        assert!(preview.validation_issues.is_empty());
    }
}
