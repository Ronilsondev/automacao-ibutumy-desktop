import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import {
  AlertCircle,
  AlertTriangle,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  LoaderCircle,
  Table2,
  Trash2,
  Upload,
  Users,
} from "lucide-react";

import type {
  AutomationPlan,
  ExcelPreview,
  PreparedAutomation,
  ValidationIssue,
} from "../types/excel";

interface PlanilhasProps {
  automations: PreparedAutomation[];
  onAutomationsChange: (automations: PreparedAutomation[]) => void;
}

interface RejectedFile {
  file_name: string;
  turma?: string;
  message: string;
  issues: ValidationIssue[];
}

function fileNameFromPath(path: string) {
  return path.split(/[\\/]/).pop() || path;
}

export default function Planilhas({
  automations,
  onAutomationsChange,
}: PlanilhasProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejected, setRejected] = useState<RejectedFile[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const totalStudents = automations.reduce(
    (total, item) => total + item.plan.total_students,
    0,
  );

  async function selectFiles() {
    try {
      setError(null);

      const selected = await open({
        multiple: true,
        directory: false,
        filters: [
          {
            name: "Planilhas Excel",
            extensions: ["xlsx", "xls", "xlsm"],
          },
        ],
      });

      if (!selected) {
        return;
      }

      const paths = Array.isArray(selected) ? selected : [selected];

      if (paths.length === 0) {
        return;
      }

      setLoading(true);

      const next = [...automations];
      const rejectedFiles: RejectedFile[] = [];

      for (const path of paths) {
        const file_name = fileNameFromPath(path);

        try {
          const preview = await invoke<ExcelPreview>("read_excel", {
            path,
          });

          if (preview.parse_error) {
            rejectedFiles.push({
              file_name: preview.file_name,
              turma: preview.turma,
              message: preview.parse_error,
              issues: preview.validation_issues,
            });
            continue;
          }

          if (preview.validation_issues.length > 0) {
            rejectedFiles.push({
              file_name: preview.file_name,
              turma: preview.turma,
              message:
                "A planilha possui registros inválidos e foi bloqueada para a automação.",
              issues: preview.validation_issues,
            });
            continue;
          }

          if (preview.students.length === 0) {
            rejectedFiles.push({
              file_name: preview.file_name,
              turma: preview.turma,
              message: "Nenhum aluno foi encontrado na planilha.",
              issues: [],
            });
            continue;
          }

          if (next.some((item) => item.turma === preview.turma)) {
            rejectedFiles.push({
              file_name: preview.file_name,
              turma: preview.turma,
              message: `A turma ${preview.turma} já foi importada. Remova a planilha anterior antes de importar novamente.`,
              issues: [],
            });
            continue;
          }

          const plan = await invoke<AutomationPlan>(
            "prepare_automation",
            {
              students: preview.students,
            },
          );

          next.push({
            turma: preview.turma,
            file_name: preview.file_name,
            plan,
          });
        } catch (err) {
          rejectedFiles.push({
            file_name,
            message: err instanceof Error ? err.message : String(err),
            issues: [],
          });
        }
      }

      onAutomationsChange(next);
      setRejected(rejectedFiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function removeAutomation(turma: string) {
    onAutomationsChange(
      automations.filter((item) => item.turma !== turma),
    );

    setExpanded((previous) => {
      const next = new Set(previous);
      next.delete(turma);
      return next;
    });
  }

  function toggleDetails(turma: string) {
    setExpanded((previous) => {
      const next = new Set(previous);

      if (next.has(turma)) {
        next.delete(turma);
      } else {
        next.add(turma);
      }

      return next;
    });
  }

  const formatGrade = (grade: number) =>
    new Intl.NumberFormat("pt-BR", {
      maximumFractionDigits: 2,
    }).format(grade);

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <section>
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span>Início</span>
          <span>/</span>
          <span className="text-zinc-300">Planilhas</span>
        </div>

        <div className="mt-4">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Planilhas
          </h1>

          <p className="mt-2 text-sm text-zinc-500">
            Importe uma ou mais planilhas no padrão nota_100.xlsx. Cada arquivo
            identifica uma turma.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/10">
            <FileSpreadsheet size={20} className="text-violet-400" />
          </div>

          <div>
            <h2 className="text-sm font-medium text-zinc-200">
              Importar planilhas
            </h2>

            <p className="mt-1 text-xs text-zinc-500">
              Selecione vários arquivos de uma vez. Planilhas inválidas não
              seguem para a automação.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-dashed border-white/[0.12] bg-white/[0.015] px-6 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.04]">
            <Upload size={22} className="text-zinc-400" />
          </div>

          <h3 className="mt-4 text-sm font-medium text-zinc-200">
            Selecione as planilhas da turma
          </h3>

          <p className="mt-2 text-xs text-zinc-500">
            Padrão esperado: nota_100.xlsx, nota_101.xlsx, nota_200.xlsx...
          </p>

          <button
            onClick={selectFiles}
            disabled={loading}
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <LoaderCircle size={16} className="animate-spin" />
                Lendo planilhas...
              </>
            ) : (
              <>
                <FileSpreadsheet size={16} />
                Escolher planilhas
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-3 rounded-md border border-red-500/20 bg-red-500/[0.06] p-4">
            <AlertCircle
              size={17}
              className="mt-0.5 shrink-0 text-red-400"
            />

            <div>
              <p className="text-sm font-medium text-red-300">
                Não foi possível importar as planilhas
              </p>

              <p className="mt-1 text-xs text-red-300/70">{error}</p>
            </div>
          </div>
        )}
      </section>

      {rejected.length > 0 && (
        <section className="overflow-hidden rounded-lg border border-amber-500/20 bg-[#1C1D23]">
          <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-4">
            <AlertTriangle size={16} className="text-amber-400" />

            <h2 className="text-sm font-medium text-zinc-200">
              Planilhas não importadas
            </h2>

            <span className="ml-auto rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-400">
              {rejected.length}
            </span>
          </div>

          <div className="divide-y divide-white/[0.05]">
            {rejected.map((item, index) => (
              <div key={`${item.file_name}-${index}`} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-zinc-200">
                    {item.file_name}
                  </p>

                  {item.turma && (
                    <span className="rounded-md border border-white/10 px-2 py-0.5 text-xs text-zinc-400">
                      Turma {item.turma}
                    </span>
                  )}
                </div>

                <p className="mt-1 text-xs text-amber-300/80">
                  {item.message}
                </p>

                {item.issues.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {item.issues.map((issue) => (
                      <p
                        key={`${issue.row_number}-${issue.message}`}
                        className="text-xs text-zinc-500"
                      >
                        Linha {issue.row_number}: {issue.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {automations.length > 0 && (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500">Turmas prontas</span>
                <GraduationCap size={17} className="text-violet-400" />
              </div>

              <p className="mt-3 text-2xl font-semibold text-zinc-100">
                {automations.length}
              </p>
            </div>

            <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500">Total de alunos</span>
                <Users size={17} className="text-violet-400" />
              </div>

              <p className="mt-3 text-2xl font-semibold text-zinc-100">
                {totalStudents}
              </p>
            </div>

            <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500">
                  Planilhas rejeitadas
                </span>
                <AlertTriangle
                  size={17}
                  className={
                    rejected.length > 0 ? "text-amber-400" : "text-zinc-500"
                  }
                />
              </div>

              <p className="mt-3 text-2xl font-semibold text-zinc-100">
                {rejected.length}
              </p>
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-white/[0.07] bg-[#1C1D23]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <FileCheck2 size={16} className="text-emerald-400" />

                  <h2 className="text-sm font-medium text-zinc-200">
                    Turmas identificadas
                  </h2>
                </div>

                <p className="mt-1 text-xs text-zinc-500">
                  Dados validados e prontos para a automação.
                </p>
              </div>

              <span className="rounded-md border border-emerald-500/20 bg-emerald-500/[0.07] px-2.5 py-1 text-xs text-emerald-400">
                {totalStudents} alunos validados
              </span>
            </div>

            <div className="divide-y divide-white/[0.05]">
              {automations.map((item) => {
                const isExpanded = expanded.has(item.turma);

                return (
                  <div key={item.turma}>
                    <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/10">
                        <GraduationCap
                          size={19}
                          className="text-violet-400"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-zinc-100">
                            Turma {item.turma}
                          </p>

                          <span className="rounded-md border border-emerald-500/20 bg-emerald-500/[0.07] px-2 py-0.5 text-[11px] text-emerald-400">
                            Válida
                          </span>
                        </div>

                        <p className="mt-1 truncate text-xs text-zinc-500">
                          {item.file_name}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <Users size={14} />
                        {item.plan.total_students} alunos
                      </div>

                      <button
                        onClick={() => toggleDetails(item.turma)}
                        className="inline-flex items-center gap-2 rounded-md border border-white/10 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-white/[0.04]"
                      >
                        <Table2 size={14} />
                        {isExpanded ? "Ocultar alunos" : "Ver alunos"}
                      </button>

                      <button
                        onClick={() => removeAutomation(item.turma)}
                        className="inline-flex items-center gap-2 rounded-md border border-red-500/20 px-3 py-1.5 text-xs text-red-300 transition hover:bg-red-500/10"
                      >
                        <Trash2 size={14} />
                        Remover
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="max-h-[360px] overflow-auto border-t border-white/[0.05] bg-black/10">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 bg-[#22232A]">
                            <tr className="border-b border-white/[0.07]">
                              <th className="px-5 py-2.5 font-medium text-zinc-400">
                                Matrícula
                              </th>
                              <th className="px-5 py-2.5 font-medium text-zinc-400">
                                Nome do aluno
                              </th>
                              <th className="px-5 py-2.5 text-right font-medium text-zinc-400">
                                Nota
                              </th>
                              <th className="px-5 py-2.5 text-right font-medium text-zinc-400">
                                Linha
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {item.plan.students.map((student) => (
                              <tr
                                key={`${student.matricula}-${student.row_number}`}
                                className="border-b border-white/[0.05] last:border-0"
                              >
                                <td className="whitespace-nowrap px-5 py-2.5 font-mono text-zinc-400">
                                  {student.matricula}
                                </td>

                                <td className="px-5 py-2.5 font-medium text-zinc-200">
                                  {student.nome}
                                </td>

                                <td className="whitespace-nowrap px-5 py-2.5 text-right">
                                  <span className="rounded-md bg-violet-500/10 px-2 py-1 font-medium text-violet-300">
                                    {formatGrade(student.nota)}
                                  </span>
                                </td>

                                <td className="whitespace-nowrap px-5 py-2.5 text-right text-zinc-500">
                                  {student.row_number}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {automations.length === 0 && rejected.length === 0 && !loading && (
        <section className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/10 px-6 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.04]">
            <FileSpreadsheet size={21} className="text-zinc-500" />
          </div>

          <h3 className="text-sm font-medium text-zinc-300">
            Nenhuma planilha importada
          </h3>

          <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
            Importe os arquivos nota_100.xlsx, nota_101.xlsx e assim por diante.
            Cada turma será validada antes de seguir para a automação.
          </p>
        </section>
      )}
    </div>
  );
}
