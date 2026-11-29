import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import {
  FileSpreadsheet,
  Upload,
  FileCheck2,
  AlertCircle,
  LoaderCircle,
  Table2,
  Users,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

import type { ExcelPreview, AutomationPlan } from "../types/excel";

export default function Planilhas() {
  const [plan, setPlan] = useState<AutomationPlan | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ExcelPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedMatriculas, setSelectedMatriculas] = useState<Set<string>>(
    () => new Set(),
  );

  const selectedCount = useMemo(() => {
    if (!preview) return 0;
    return preview.students.filter((student) =>
      selectedMatriculas.has(student.matricula),
    ).length;
  }, [preview, selectedMatriculas]);

  const allSelected = useMemo(() => {
    if (!preview || preview.students.length === 0) return false;
    return preview.students.every((student) =>
      selectedMatriculas.has(student.matricula),
    );
  }, [preview, selectedMatriculas]);

  async function selectFile() {
    try {
      setError(null);

      const selected = await open({
        multiple: false,
        directory: false,
        filters: [
          {
            name: "Planilhas Excel",
            extensions: ["xlsx", "xls", "xlsm"],
          },
        ],
      });

      if (typeof selected !== "string") {
        return;
      }

      setLoading(true);
      setPreview(null);
      setSelectedMatriculas(new Set());

      const result = await invoke<ExcelPreview>("read_excel", {
        path: selected,
      });

      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  const formatGrade = (grade: number) =>
    new Intl.NumberFormat("pt-BR", {
      maximumFractionDigits: 2,
    }).format(grade);

  const hasIssues =
    !!preview &&
    (preview.validation_issues.length > 0 || preview.parse_error !== null);

  const issuesCount = preview
    ? preview.validation_issues.length + (preview.parse_error ? 1 : 0)
    : 0;

  async function prepareAutomation() {
  if (!preview) return;

  const selectedStudents = preview.students.filter((student) =>
    selectedMatriculas.has(student.matricula),
  );

  if (selectedStudents.length === 0) {
    setPlanError("Selecione pelo menos um aluno.");
    return;
  }

  try {
    setPreparing(true);
    setPlanError(null);
    setPlan(null);

    const result = await invoke<AutomationPlan>(
      "prepare_automation",
      {
        students: selectedStudents,
      },
    );

    setPlan(result);
  } catch (err) {
    setPlanError(
      err instanceof Error ? err.message : String(err),
    );
  } finally {
    setPreparing(false);
  }
}

  function toggleStudent(matricula: string) {
    setSelectedMatriculas((previous) => {
      setPlan(null);
      setPlanError(null);
      const next = new Set(previous);

      if (next.has(matricula)) {
        next.delete(matricula);
      } else {
        next.add(matricula);
      }

      return next;
    });
  }

  function toggleAllStudents() {
    setPlan(null);
    setPlanError(null);
    if (!preview) return;

    if (allSelected) {
      setPlan(null);
      setPlanError(null);
      setSelectedMatriculas(new Set());
    } else {
      setSelectedMatriculas(
        new Set(preview.students.map((student) => student.matricula)),
      );
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      {/* Cabeçalho */}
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
            Importe arquivos Excel e visualize os dados dos alunos.
          </p>
        </div>
      </section>

      {/* Importação */}
      <section className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/10">
            <FileSpreadsheet size={20} className="text-violet-400" />
          </div>

          <div>
            <h2 className="text-sm font-medium text-zinc-200">
              Importar arquivo Excel
            </h2>

            <p className="mt-1 text-xs text-zinc-500">
              Selecione uma planilha para iniciar a leitura e validação.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-dashed border-white/[0.12] bg-white/[0.015] px-6 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.04]">
            <Upload size={22} className="text-zinc-400" />
          </div>

          <h3 className="mt-4 text-sm font-medium text-zinc-200">
            Selecione sua planilha
          </h3>

          <p className="mt-2 text-xs text-zinc-500">
            Formatos aceitos: XLSX, XLS e XLSM
          </p>

          <button
            onClick={selectFile}
            disabled={loading}
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <LoaderCircle size={16} className="animate-spin" />
                Lendo planilha...
              </>
            ) : (
              <>
                <FileSpreadsheet size={16} />
                Escolher arquivo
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
                Não foi possível ler a planilha
              </p>

              <p className="mt-1 text-xs text-red-300/70">{error}</p>
            </div>
          </div>
        )}
      </section>

      {/* Resultado */}
      {preview && (
        <div className="space-y-5">
          {/* Identificação do arquivo */}
          <section className="rounded-lg border border-white/[0.07] bg-[#1C1D23]">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10">
                  <FileCheck2 size={18} className="text-emerald-400" />
                </div>

                <div>
                  <h2 className="text-sm font-medium text-zinc-200">
                    Planilha carregada
                  </h2>

                  <p className="mt-1 text-xs text-zinc-500">
                    {preview.file_name}
                  </p>
                </div>
              </div>

              <span
                className={`rounded-md border px-2.5 py-1 text-xs ${
                  hasIssues
                    ? "border-amber-500/20 bg-amber-500/[0.07] text-amber-400"
                    : "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-400"
                }`}
              >
                {hasIssues ? "Verificar dados" : "Leitura concluída"}
              </span>
            </div>
          </section>

          {/* Indicadores */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500">
                  Alunos identificados
                </span>
                <Users size={17} className="text-violet-400" />
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="text-2xl font-semibold text-zinc-100">
                  {preview.students.length}
                </p>

                <span className="rounded-md border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 text-xs text-violet-300">
                  {selectedCount} selecionados
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500">
                  Problemas encontrados
                </span>
                <AlertTriangle size={17} className="text-amber-400" />
              </div>

              <p className="mt-3 text-2xl font-semibold text-zinc-100">
                {issuesCount}
              </p>
            </div>

            <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500">
                  Linhas da planilha
                </span>
                <Table2 size={17} className="text-zinc-400" />
              </div>

              <p className="mt-3 text-2xl font-semibold text-zinc-100">
                {preview.total_rows}
              </p>
            </div>
          </section>

          {/* Resultado da validação */}
          {preview.parse_error && (
            <section className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-5">
              <div className="flex items-start gap-3">
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0 text-amber-400"
                />

                <div>
                  <h3 className="text-sm font-medium text-amber-300">
                    Não foi possível identificar os dados dos alunos
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-amber-200/70">
                    {preview.parse_error}
                  </p>

                  <p className="mt-2 text-xs text-zinc-500">
                    Confira se a planilha possui as colunas Matrícula, Nome e
                    Nota.
                  </p>
                </div>
              </div>
            </section>
          )}

          {preview.validation_issues.length > 0 && (
            <section className="overflow-hidden rounded-lg border border-amber-500/20 bg-[#1C1D23]">
              <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-4">
                <AlertTriangle size={16} className="text-amber-400" />

                <h3 className="text-sm font-medium text-zinc-200">
                  Problemas encontrados
                </h3>

                <span className="ml-auto rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-400">
                  {preview.validation_issues.length}
                </span>
              </div>

              <div className="divide-y divide-white/[0.05]">
                {preview.validation_issues.map((issue, index) => (
                  <div
                    key={`${issue.row_number}-${index}`}
                    className="flex items-start gap-3 px-5 py-3"
                  >
                    <AlertCircle
                      size={15}
                      className="mt-0.5 shrink-0 text-amber-400"
                    />

                    <div>
                      <p className="text-xs text-zinc-300">{issue.message}</p>

                      <p className="mt-1 text-[11px] text-zinc-500">
                        Linha {issue.row_number} da planilha
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Tabela de alunos */}
          <section className="overflow-hidden rounded-lg border border-white/[0.07] bg-[#1C1D23]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <Users size={16} className="text-zinc-400" />

                  <h2 className="text-sm font-medium text-zinc-200">
                    Alunos identificados
                  </h2>
                </div>

                <p className="mt-1 text-xs text-zinc-500">
                  Dados extraídos e validados pelo sistema.
                </p>
              </div>

              <div className="flex items-center gap-3 text-xs text-zinc-500">
                <span>{selectedCount} selecionados</span>
                <span>•</span>
                <span>{preview.students.length} registros</span>
              </div>
            </div>

            {preview.students.length > 0 ? (
              <div className="max-h-[480px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#22232A]">
                    <tr className="border-b border-white/[0.07]">
                      <th className="w-12 px-5 py-3">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleAllStudents}
                          className="h-3.5 w-3.5 accent-violet-500"
                          aria-label="Selecionar todos os alunos"
                        />
                      </th>

                      <th className="px-5 py-3 font-medium text-zinc-400">
                        Matrícula
                      </th>

                      <th className="px-5 py-3 font-medium text-zinc-400">
                        Nome do aluno
                      </th>

                      <th className="px-5 py-3 text-right font-medium text-zinc-400">
                        Nota
                      </th>

                      <th className="px-5 py-3 text-right font-medium text-zinc-400">
                        Linha
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {preview.students.map((student) => {
                      const isSelected = selectedMatriculas.has(
                        student.matricula,
                      );

                      return (
                        <tr
                          key={`${student.matricula}-${student.row_number}`}
                          className={`border-b border-white/[0.05] transition-colors last:border-0 hover:bg-white/[0.02] ${
                            isSelected ? "bg-violet-500/[0.04]" : ""
                          }`}
                        >
                          <td className="px-5 py-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleStudent(student.matricula)}
                              className="h-3.5 w-3.5 accent-violet-500"
                              aria-label={`Selecionar ${student.nome}`}
                            />
                          </td>

                          <td className="whitespace-nowrap px-5 py-3 font-mono text-zinc-400">
                            {student.matricula}
                          </td>

                          <td className="px-5 py-3 font-medium text-zinc-200">
                            {student.nome}
                          </td>

                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            <span className="rounded-md bg-violet-500/10 px-2 py-1 font-medium text-violet-300">
                              {formatGrade(student.nota)}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-5 py-3 text-right text-zinc-500">
                            {student.row_number}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-5 py-12 text-center">
                <Users size={25} className="mx-auto text-zinc-600" />

                <p className="mt-3 text-sm text-zinc-300">
                  Nenhum aluno identificado
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  Verifique o formato e os dados da planilha.
                </p>
              </div>
            )}

            {preview.students.length > 0 &&
              preview.validation_issues.length === 0 &&
              !preview.parse_error && (
                <div className="flex items-center gap-2 border-t border-white/[0.07] px-5 py-3">
                  <CheckCircle2 size={15} className="text-emerald-400" />

                  <p className="text-xs text-emerald-400">
                    Nenhum problema encontrado nos registros identificados.
                  </p>
                </div>
              )}
          </section>


{/* Preparação da automação */}
<section className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5">
  <div className="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h2 className="text-sm font-medium text-zinc-200">
        Preparação da automação
      </h2>

      <p className="mt-1 text-xs text-zinc-500">
        Confira os alunos selecionados antes de iniciar o processamento.
      </p>
    </div>

    <button
      onClick={prepareAutomation}
      disabled={preparing || selectedCount === 0}
      className="inline-flex items-center gap-2 rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {preparing ? (
        <>
          <LoaderCircle size={16} className="animate-spin" />
          Preparando...
        </>
      ) : (
        <>
          <FileCheck2 size={16} />
          Preparar execução
        </>
      )}
    </button>
  </div>

  {planError && (
    <div className="mt-4 rounded-md border border-red-500/20 bg-red-500/[0.06] p-3">
      <p className="text-xs text-red-300">{planError}</p>
    </div>
  )}

  {plan && (
    <div className="mt-5 rounded-md border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
      <div className="flex items-center gap-2">
        <CheckCircle2 size={17} className="text-emerald-400" />

        <h3 className="text-sm font-medium text-emerald-300">
          Plano preparado com sucesso
        </h3>
      </div>

      <p className="mt-2 text-xs text-zinc-400">
        {plan.total_students} alunos foram preparados para uma futura execução.
      </p>

      <div className="mt-3 space-y-2">
        {plan.students.map((student) => (
          <div
            key={`${student.matricula}-${student.row_number}`}
            className="flex items-center justify-between gap-3 border-t border-white/[0.05] pt-2"
          >
            <div>
              <p className="text-xs text-zinc-200">
                {student.nome}
              </p>

              <p className="mt-1 text-[11px] text-zinc-500">
                Matrícula: {student.matricula}
              </p>
            </div>

            <span className="text-xs font-medium text-violet-300">
              {formatGrade(student.nota)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )}
</section>


          {/* Pré-visualização original */}
          <details className="overflow-hidden rounded-lg border border-white/[0.07] bg-[#1C1D23]">
            <summary className="cursor-pointer px-5 py-4 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.02]">
              Visualizar dados originais da planilha
            </summary>

            <div className="max-h-[350px] overflow-auto border-t border-white/[0.07]">
              <table className="w-full border-collapse text-left text-xs">
                <tbody>
                  {preview.rows.slice(0, 30).map((row, rowIndex) => (
                    <tr
                      key={rowIndex}
                      className="border-b border-white/[0.05] last:border-0 hover:bg-white/[0.02]"
                    >
                      {row.map((cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          className={`whitespace-nowrap px-4 py-3 ${
                            rowIndex === 0
                              ? "font-semibold text-zinc-200"
                              : "text-zinc-400"
                          }`}
                        >
                          {cell || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview.total_rows > 30 && (
              <p className="border-t border-white/[0.07] px-5 py-3 text-xs text-zinc-500">
                Exibindo as primeiras 30 de {preview.total_rows} linhas.
              </p>
            )}
          </details>
        </div>
      )}
    </div>
  );
}
