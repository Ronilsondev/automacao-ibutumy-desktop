export interface AutomationUnit {
  index: number;
  name: string;
}

export interface StudentEvaluationResult {
  matricula: string;
  nome: string;
  nota: number;
  status: string;
  detail?: string | null;
}

export interface SessionResponse {
  success: boolean;
  action?: string | null;
  running: boolean;
  authenticated: boolean;
  selection_required: boolean;
  units: AutomationUnit[];
  url?: string | null;
  title?: string | null;
  status?: string | null;
  message: string;
  error?: string | null;
  turma?: string | null;
  avaliacao?: string | null;
  total_students?: number | null;
  filled_students?: number | null;
  students: StudentEvaluationResult[];
  validation_errors: string[];
  content?: string | null;
}

export interface EvaluationStudent {
  matricula: string;
  nome: string;
  nota: number;
}

export interface PrepareEvaluationRequest {
  data: string;
  componente: string;
  turma: string;
  periodo: string;
  avaliacao: "AV1" | "AV2";
  conteudo: string;
  alunos: EvaluationStudent[];
}

export type EvaluationStatus =
  | "saved"
  | "cancelled"
  | "blocked"
  | "skipped"
  | "error";

export interface EvaluationReport {
  turma: string;
  avaliacao: "AV1" | "AV2";
  status: EvaluationStatus;
  total_students: number;
  filled_students: number;
  message?: string;
  errors: string[];
}
