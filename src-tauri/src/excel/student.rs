use serde::Serialize;
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, serde::Deserialize)]
pub struct StudentRecord {
    pub matricula: String,
    pub nome: String,
    pub nota: f64,
    pub row_number: usize,
}

#[derive(Debug, Serialize)]
pub struct ValidationIssue {
    pub row_number: usize,
    pub message: String,
}

pub fn parse_students(
    rows: &[Vec<String>],
) -> Result<(Vec<StudentRecord>, Vec<ValidationIssue>), String> {
    if rows.is_empty() {
        return Err("A planilha está vazia.".to_string());
    }

    let normalize = |value: &str| -> String {
        value
            .trim()
            .to_lowercase()
            .replace('á', "a")
            .replace('ã', "a")
            .replace('â', "a")
            .replace('é', "e")
            .replace('ê', "e")
            .replace('í', "i")
            .replace('ó', "o")
            .replace('ô', "o")
            .replace('õ', "o")
            .replace('ú', "u")
            .replace('ç', "c")
    };

    let header_index = rows
        .iter()
        .take(10)
        .position(|row| {
            let headers: Vec<String> = row.iter().map(|cell| normalize(cell)).collect();

            headers
                .iter()
                .any(|h| ["matricula", "numero"].contains(&h.as_str()))
                && headers
                    .iter()
                    .any(|h| ["nome", "aluno", "alunos"].contains(&h.as_str()))
                && headers.iter().any(|h| h == "nota")
        })
        .ok_or_else(|| {
            "Não foi possível identificar as colunas Matrícula, Nome e Nota.".to_string()
        })?;

    let headers: Vec<String> = rows[header_index]
        .iter()
        .map(|cell| normalize(cell))
        .collect();

    let matricula_col = headers
        .iter()
        .position(|h| ["matricula", "numero"].contains(&h.as_str()))
        .unwrap();

    let nome_col = headers
        .iter()
        .position(|h| ["nome", "aluno", "alunos"].contains(&h.as_str()))
        .unwrap();

    let nota_col = headers.iter().position(|h| h == "nota").unwrap();

    let mut students = Vec::new();
    let mut issues = Vec::new();
    let mut matriculas = HashSet::new();

    for (index, row) in rows.iter().enumerate().skip(header_index + 1) {
        let matricula = row
            .get(matricula_col)
            .map(|v| v.trim().to_string())
            .unwrap_or_default();

        let nome = row
            .get(nome_col)
            .map(|v| v.trim().to_string())
            .unwrap_or_default();

        let nota_text = row
            .get(nota_col)
            .map(|v| v.trim().replace(',', "."))
            .unwrap_or_default();

        if matricula.is_empty() && nome.is_empty() && nota_text.is_empty() {
            continue;
        }

        let row_number = index + 1;

        if matricula.is_empty() {
            issues.push(ValidationIssue {
                row_number,
                message: "Matrícula não informada.".to_string(),
            });
            continue;
        }

        if nome.is_empty() {
            issues.push(ValidationIssue {
                row_number,
                message: "Nome do aluno não informado.".to_string(),
            });
            continue;
        }

        if !matriculas.insert(matricula.clone()) {
            issues.push(ValidationIssue {
                row_number,
                message: format!("Matrícula duplicada: {matricula}."),
            });
            continue;
        }

        let nota: f64 = match nota_text.parse() {
            Ok(value) => value,
            Err(_) => {
                issues.push(ValidationIssue {
                    row_number,
                    message: format!("Nota inválida: {nota_text}."),
                });
                continue;
            }
        };

        if !(0.0..=10.0).contains(&nota) {
            issues.push(ValidationIssue {
                row_number,
                message: format!("Nota fora do intervalo permitido (0 a 10): {nota}."),
            });
            continue;
        }

        students.push(StudentRecord {
            matricula,
            nome,
            nota,
            row_number,
        });
    }

    Ok((students, issues))
}
