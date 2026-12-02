use serde::Serialize;
use std::collections::HashSet;

use crate::excel::student::StudentRecord;

#[derive(Debug, Serialize)]
pub struct AutomationPlan {
    pub total_students: usize,
    pub students: Vec<StudentRecord>,
}

pub fn prepare_plan(students: Vec<StudentRecord>) -> Result<AutomationPlan, String> {
    if students.is_empty() {
        return Err("Selecione pelo menos um aluno para preparar a automação.".to_string());
    }

    let mut matriculas = HashSet::new();

    for student in &students {
        if student.matricula.trim().is_empty() {
            return Err(format!("O aluno {} possui matrícula vazia.", student.nome));
        }

        if student.nome.trim().is_empty() {
            return Err(format!(
                "Existe um registro sem nome na matrícula {}.",
                student.matricula
            ));
        }

        if !student.nota.is_finite() || !(0.0..=10.0).contains(&student.nota) {
            return Err(format!("Nota inválida para o aluno {}.", student.nome));
        }

        if !matriculas.insert(student.matricula.clone()) {
            return Err(format!(
                "A matrícula {} está duplicada na seleção.",
                student.matricula
            ));
        }
    }

    let total_students = students.len();

    Ok(AutomationPlan {
        total_students,
        students,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn student(matricula: &str, nota: f64) -> StudentRecord {
        StudentRecord {
            matricula: matricula.to_string(),
            nome: format!("Aluno {matricula}"),
            nota,
            row_number: 2,
        }
    }

    #[test]
    fn accepts_valid_students() {
        let plan = prepare_plan(vec![student("1", 8.5), student("2", 10.0)]).unwrap();
        assert_eq!(plan.total_students, 2);
    }

    #[test]
    fn rejects_duplicate_enrollment() {
        let error = prepare_plan(vec![student("1", 8.0), student("1", 9.0)]).unwrap_err();
        assert!(error.contains("duplicada"));
    }

    #[test]
    fn rejects_invalid_grade() {
        assert!(prepare_plan(vec![student("1", 11.0)]).is_err());
        assert!(prepare_plan(vec![student("1", -1.0)]).is_err());
        assert!(prepare_plan(vec![student("1", f64::NAN)]).is_err());
    }
}
