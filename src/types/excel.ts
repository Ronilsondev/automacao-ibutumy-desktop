
export interface StudentRecord {
  matricula: string;
  nome: string;
  nota: number;
  row_number: number;
}

export interface ValidationIssue {
  row_number: number;
  message: string;
}

export interface ExcelPreview {
  file_name: string;
  sheet_name: string;
  rows: string[][];
  total_rows: number;
  students: StudentRecord[];
  validation_issues: ValidationIssue[];
  parse_error: string | null;
  turma: string;
}

export interface AutomationPlan {
  total_students: number;
  students: StudentRecord[];
}

export interface PreparedAutomation {
  turma: string;
  file_name: string;
  plan: AutomationPlan;
}
