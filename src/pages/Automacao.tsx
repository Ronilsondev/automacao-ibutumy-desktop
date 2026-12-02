import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  GraduationCap,
  LoaderCircle,
  Play,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Square,
  XCircle,
} from "lucide-react";

import AutomationDiagnostics from "../components/AutomationDiagnostics";
import type { EvaluationReport, EvaluationStatus, SessionResponse } from "../types/automation";
import type { PreparedAutomation } from "../types/excel";

type Phase =
  | "idle"
  | "starting"
  | "selecting_unit"
  | "ready"
  | "class_confirmation"
  | "preparing"
  | "awaiting_confirmation"
  | "saving"
  | "cancelling"
  | "blocked"
  | "save_error"
  | "error"
  | "finished";

interface QueueItem {
  turma: string;
  avaliacao: "AV1" | "AV2";
  data: string;
  conteudo: string;
  alunos: {
    matricula: string;
    nome: string;
    nota: number;
  }[];
}

interface AutomacaoProps {
  automations: PreparedAutomation[];
  onOpenSettings: () => void;
}

const statusLabels: Record<EvaluationStatus, string> = {
  saved: "Salva",
  cancelled: "Cancelada",
  blocked: "Bloqueada",
  skipped: "Ignorada",
  error: "Com erro",
};

const statusClasses: Record<EvaluationStatus, string> = {
  saved: "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-400",
  cancelled: "border-zinc-500/20 bg-zinc-500/10 text-zinc-400",
  blocked: "border-amber-500/20 bg-amber-500/[0.07] text-amber-400",
  skipped: "border-zinc-500/20 bg-zinc-500/10 text-zinc-400",
  error: "border-red-500/20 bg-red-500/[0.07] text-red-400",
};

const periods = [
  { value: "1", label: "1º Período" },
  { value: "2", label: "2º Período" },
  { value: "3", label: "3º Período" },
  { value: "4", label: "4º Período" },
];

function periodLabel(value: string) {
  return periods.find((period) => period.value === value)?.label ?? value;
}

function sameEvaluation(
  report: EvaluationReport,
  item: Pick<QueueItem, "turma" | "avaliacao">,
) {
  return report.turma === item.turma && report.avaliacao === item.avaliacao;
}

function isValidDate(value: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());

  if (!match) {
    return false;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export default function Automacao({
  automations,
  onOpenSettings,
}: AutomacaoProps) {
  const [componente, setComponente] = useState("");
  const [periodo, setPeriodo] = useState("1");

  const [dataAv1, setDataAv1] = useState("");
  const [conteudoAv1, setConteudoAv1] = useState("");
  const [dataAv2, setDataAv2] = useState("");
  const [conteudoAv2, setConteudoAv2] = useState("");

  const [credentialsConfigured, setCredentialsConfigured] = useState<
    boolean | null
  >(null);

  const [session, setSession] = useState<SessionResponse | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [pendingClass, setPendingClass] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<SessionResponse | null>(null);
  const [reports, setReports] = useState<EvaluationReport[]>([]);

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);

  const totalStudents = automations.reduce(
    (total, item) => total + item.plan.total_students,
    0,
  );

  const currentItem = queue[currentIndex] ?? null;

  const editingDisabled =
    phase !== "idle" && phase !== "finished";

  const executionInProgress =
    phase !== "idle" &&
    phase !== "finished" &&
    phase !== "error" &&
    phase !== "save_error";

  const configurationError = useMemo(() => {
    if (automations.length === 0) {
      return "Importe pelo menos uma planilha válida antes de iniciar.";
    }

    if (!componente.trim()) {
      return "Informe o componente curricular.";
    }

    if (!["1", "2", "3", "4"].includes(periodo)) {
      return "Selecione um período entre 1 e 4.";
    }

    if (!isValidDate(dataAv1)) {
      return "Informe a data da AV1 no formato DD/MM/AAAA.";
    }

    if (!conteudoAv1.trim()) {
      return "Informe o conteúdo avaliado da AV1.";
    }

    if (!isValidDate(dataAv2)) {
      return "Informe a data da AV2 no formato DD/MM/AAAA.";
    }

    if (!conteudoAv2.trim()) {
      return "Informe o conteúdo avaliado da AV2.";
    }

    if (automations.some((item) => item.plan.total_students === 0)) {
      return "Existe uma turma sem alunos válidos.";
    }

    return null;
  }, [
    automations,
    componente,
    periodo,
    dataAv1,
    conteudoAv1,
    dataAv2,
    conteudoAv2,
  ]);

  useEffect(() => {
    invoke<boolean>("credentials_status")
      .then((configured) => setCredentialsConfigured(configured))
      .catch(() => setCredentialsConfigured(false));
  }, []);

  useEffect(() => {
    if (phase === "finished") {
      setBusy(false);
    }
  }, [phase]);

  function addReport(entry: EvaluationReport) {
    setReports((previous) => [
      ...previous.filter((report) => !sameEvaluation(report, entry)),
      entry,
    ]);
  }

  function buildQueue(): QueueItem[] {
    const evaluations = [
      {
        avaliacao: "AV1" as const,
        data: dataAv1.trim(),
        conteudo: conteudoAv1.trim(),
      },
      {
        avaliacao: "AV2" as const,
        data: dataAv2.trim(),
        conteudo: conteudoAv2.trim(),
      },
    ];

    return automations.flatMap((item) =>
      evaluations.map((evaluation) => ({
        ...evaluation,
        turma: item.turma,
        alunos: item.plan.students.map((student) => ({
          matricula: student.matricula,
          nome: student.nome,
          nota: student.nota,
        })),
      })),
    );
  }

  function goTo(items: QueueItem[], index: number) {
    setPrepared(null);
    setError(null);
    setNotice(null);
    setSaveOpen(false);

    if (index >= items.length) {
      setCurrentIndex(items.length);
      setPendingClass(null);
      setPhase("finished");
      return;
    }

    const item = items[index];
    const firstOfClass =
      index === 0 || items[index - 1].turma !== item.turma;

    setCurrentIndex(index);

    if (firstOfClass) {
      setPendingClass(item.turma);
      setPhase("class_confirmation");
      return;
    }

    setPendingClass(null);
    void prepareAt(items, index);
  }

  function fillMissingReports(status: EvaluationStatus, message: string) {
    setReports((previous) => {
      const next = [...previous];

      for (const item of queue) {
        if (!next.some((report) => sameEvaluation(report, item))) {
          next.push({
            turma: item.turma,
            avaliacao: item.avaliacao,
            status,
            total_students: item.alunos.length,
            filled_students: 0,
            message,
            errors: [],
          });
        }
      }

      return next;
    });
  }

  async function prepareAt(items: QueueItem[], index: number) {
    const item = items[index];

    if (!item) {
      return;
    }

    setBusy(true);
    setPhase("preparing");
    setPrepared(null);
    setError(null);
    setNotice(null);

    try {
      const response = await invoke<SessionResponse>("prepare_evaluation", {
        request: {
          data: item.data,
          componente: componente.trim(),
          turma: item.turma,
          periodo,
          avaliacao: item.avaliacao,
          conteudo: item.conteudo,
          alunos: item.alunos,
        },
      });

      setSession(response);
      setPrepared(response);

      if (response.success && response.status === "prepared") {
        setPhase("awaiting_confirmation");
      } else {
        setPhase("blocked");
        setError(
          response.error ||
            response.message ||
            "A validação dos alunos foi interrompida.",
        );
      }
    } catch (err) {
      setPhase("error");
      setError(
        `Falha ao preparar a avaliação. ${String(err)}`,
      );
    } finally {
      setBusy(false);
    }
  }

  function confirmClass() {
    if (!pendingClass) {
      return;
    }

    setPendingClass(null);
    void prepareAt(queue, currentIndex);
  }

  function skipClass() {
    const items = queue;
    const index = currentIndex;
    const turma = items[index]?.turma;

    if (!turma) {
      return;
    }

    const entries: EvaluationReport[] = [];
    let next = index;

    while (next < items.length && items[next].turma === turma) {
      entries.push({
        turma,
        avaliacao: items[next].avaliacao,
        status: "skipped",
        total_students: items[next].alunos.length,
        filled_students: 0,
        message: "Turma ignorada pelo usuário.",
        errors: [],
      });
      next += 1;
    }

    setReports((previous) => {
      const kept = previous.filter(
        (report) => !entries.some((entry) => sameEvaluation(report, entry)),
      );
      return [...kept, ...entries];
    });

    goTo(items, next);
  }

  async function saveCurrent() {
    if (!prepared || !currentItem) {
      return;
    }

    const item = currentItem;
    const responseSnapshot = prepared;

    setSaveOpen(false);
    setBusy(true);
    setPhase("saving");
    setError(null);

    try {
      const response = await invoke<SessionResponse>("save_evaluation");

      setSession(response);

      if (!response.success) {
        throw new Error(
          response.error || response.message || "O portal recusou o salvamento.",
        );
      }

      addReport({
        turma: item.turma,
        avaliacao: item.avaliacao,
        status: "saved",
        total_students:
          responseSnapshot.total_students ?? item.alunos.length,
        filled_students:
          responseSnapshot.filled_students ?? item.alunos.length,
        message: response.message,
        errors: [],
      });

      setPrepared(null);
      setBusy(false);

      goTo(queue, currentIndex + 1);
      setNotice(
        `${item.avaliacao} da turma ${item.turma} salva com sucesso.`,
      );
    } catch (err) {
      addReport({
        turma: item.turma,
        avaliacao: item.avaliacao,
        status: "error",
        total_students:
          responseSnapshot.total_students ?? item.alunos.length,
        filled_students: 0,
        message:
          "O salvamento não foi confirmado. A operação não será repetida automaticamente.",
        errors: [String(err)],
      });

      setError(
        `O salvamento não foi concluído e não deve ser repetido automaticamente. ${String(err)} Verifique o portal antes de continuar.`,
      );
      setPhase("save_error");
      setBusy(false);
    }
  }

  async function cancelCurrent(status: EvaluationStatus) {
    if (!currentItem) {
      return;
    }

    const item = currentItem;
    const snapshot = prepared;

    setBusy(true);
    setPhase("cancelling");
    setError(null);

    try {
      await invoke<SessionResponse>("cancel_evaluation");

      addReport({
        turma: item.turma,
        avaliacao: item.avaliacao,
        status,
        total_students: item.alunos.length,
        filled_students: 0,
        message:
          status === "blocked"
            ? "Salvamento bloqueado pela validação de matrícula/nome."
            : "Avaliação cancelada pelo usuário sem salvamento.",
        errors: snapshot?.validation_errors ?? [],
      });

      setPrepared(null);
      setBusy(false);
      goTo(queue, currentIndex + 1);
    } catch (err) {
      setError(
        `Não foi possível cancelar com segurança. ${String(err)} Verifique o navegador antes de continuar.`,
      );
      setPhase("error");
      setBusy(false);
    }
  }

  async function startAutomation() {
    if (configurationError) {
      setError(configurationError);
      return;
    }

    if (credentialsConfigured === false) {
      setError(
        "As credenciais do Ibutumy não estão configuradas. Acesse Configurações.",
      );
      return;
    }

    const items = buildQueue();

    if (items.length === 0) {
      setError("Nenhuma avaliação foi preparada.");
      return;
    }

    setSummaryOpen(false);
    setBusy(true);
    setPhase("starting");
    setError(null);
    setNotice(null);
    setReports([]);
    setPrepared(null);
    setQueue(items);
    setCurrentIndex(0);

    try {
      const response = await invoke<SessionResponse>(
        "start_automation_session",
        {
          request: {},
        },
      );

      setSession(response);

      if (!response.success) {
        throw new Error(response.error || response.message);
      }

      if (response.selection_required) {
        setPhase("selecting_unit");
        setBusy(false);
        return;
      }

      if (!response.authenticated) {
        throw new Error(
          "O portal não confirmou a autenticação da sessão.",
        );
      }

      setBusy(false);
      goTo(items, 0);
    } catch (err) {
      setPhase("error");
      setError(
        `Não foi possível iniciar a sessão de automação. ${String(err)}`,
      );
      setBusy(false);
    }
  }

  async function selectUnit(index: number) {
    setBusy(true);
    setError(null);

    try {
      const response = await invoke<SessionResponse>(
        "select_automation_unit",
        {
          request: {
            unitIndex: index,
          },
        },
      );

      setSession(response);

      if (!response.success || !response.authenticated) {
        throw new Error(
          response.error ||
            response.message ||
            "A unidade não pôde ser selecionada.",
        );
      }

      setPhase("ready");
      setBusy(false);

      if (queue.length > 0) {
        goTo(queue, 0);
      }
    } catch (err) {
      setPhase("error");
      setError(`Falha ao selecionar a unidade. ${String(err)}`);
      setBusy(false);
    }
  }

  async function refreshSession() {
    setBusy(true);
    setError(null);

    try {
      const response = await invoke<SessionResponse>(
        "automation_session_status",
      );
      setSession(response);

      if (response.running && response.authenticated) {
        setNotice("Sessão de automação ativa.");
      } else if (!response.running) {
        setNotice("Não há navegador ativo.");
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  async function closeSession() {
    setBusy(true);
    setError(null);

    try {
      const response = await invoke<SessionResponse>(
        "close_automation_session",
      );
      setSession(response);
      setPrepared(null);
      setPhase(reports.length > 0 ? "finished" : "idle");
      setNotice("Sessão encerrada.");
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  async function stopExecution() {
    if (busy) {
      return;
    }

    const hasOpenEvaluation =
      prepared && (phase === "awaiting_confirmation" || phase === "blocked");

    if (hasOpenEvaluation) {
      setBusy(true);

      try {
        await invoke<SessionResponse>("cancel_evaluation");
      } catch (err) {
        setError(
          `Não foi possível cancelar a avaliação aberta: ${String(err)}`,
        );
        setPhase("error");
        setBusy(false);
        return;
      }

      addReport({
        turma: currentItem?.turma ?? "",
        avaliacao: currentItem?.avaliacao ?? "AV1",
        status: phase === "blocked" ? "blocked" : "cancelled",
        total_students: currentItem?.alunos.length ?? 0,
        filled_students: 0,
        message:
          phase === "blocked"
            ? "Salvamento bloqueado pela validação de matrícula/nome."
            : "Execução interrompida pelo usuário.",
        errors: prepared?.validation_errors ?? [],
      });
    }

    fillMissingReports("cancelled", "Não processada devido à interrupção.");
    setPrepared(null);
    setSaveOpen(false);
    setPhase("finished");
    setBusy(false);
    setNotice("Execução interrompida. Nenhuma nota adicional foi salva.");
  }

  function resetExecution() {
    setPhase("idle");
    setReports([]);
    setQueue([]);
    setCurrentIndex(0);
    setPrepared(null);
    setError(null);
    setNotice(null);
    setPendingClass(null);
    setSaveOpen(false);
  }

  const progressTotal = queue.length;
  const progressCurrent =
    phase === "finished" ? progressTotal : Math.min(currentIndex + 1, progressTotal);

  const savedReports = reports.filter((report) => report.status === "saved");
  const completedClasses = new Set(
    savedReports.map((report) => report.turma),
  ).size;
  const totalFilled = savedReports.reduce(
    (total, report) => total + report.filled_students,
    0,
  );
  const validationFailures = reports.filter(
    (report) => report.status === "blocked" || report.status === "error",
  );
  const cancelledReports = reports.filter(
    (report) =>
      report.status === "cancelled" || report.status === "skipped",
  );

  const sessionActive = Boolean(session?.running);
  const sessionAuthenticated = Boolean(session?.authenticated);

  return (
    <div className="space-y-6">
      <section>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10">
            <Activity className="h-5 w-5 text-violet-400" />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-white">
              Lançamento de notas
            </h2>
            <p className="text-sm text-zinc-400">
              Configure as avaliações, autentique no portal e confirme cada
              salvamento antes de finalizar.
            </p>
          </div>

          <span
            className={`rounded-full border px-3 py-1 text-xs ${
              sessionAuthenticated
                ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
                : sessionActive
                  ? "border-amber-500/20 bg-amber-500/5 text-amber-300"
                  : "border-white/10 bg-white/[0.03] text-zinc-400"
            }`}
          >
            {sessionAuthenticated
              ? "Sessão autenticada"
              : sessionActive
                ? "Sessão aguardando autenticação"
                : "Sessão encerrada"}
          </span>
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-violet-400" />

            <div>
              <h3 className="font-medium text-zinc-100">Sessão do portal</h3>
              <p className="mt-1 text-xs text-zinc-500">
                {sessionActive
                  ? session?.url || "Navegador de automação ativo."
                  : "Nenhum navegador de automação ativo."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={refreshSession}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-zinc-300 transition hover:bg-white/[0.08] disabled:opacity-50"
            >
              <RefreshCw size={14} />
              Atualizar estado
            </button>

            <button
              onClick={closeSession}
              disabled={busy || Boolean(prepared) || executionInProgress}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Square size={14} />
              Encerrar sessão
            </button>
          </div>
        </div>

        {session?.selection_required && (
          <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-4">
            <p className="text-sm font-medium text-amber-300">
              Selecione a unidade para continuar
            </p>

            <div className="mt-3 space-y-2">
              {session.units.map((unit) => (
                <button
                  key={unit.index}
                  onClick={() => selectUnit(unit.index)}
                  disabled={busy}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/[0.07] px-3 py-2 text-left text-sm text-zinc-200 transition hover:bg-white/[0.04] disabled:opacity-50"
                >
                  <span>{unit.name}</span>
                  <span className="text-xs text-violet-300">
                    Selecionar
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {credentialsConfigured === false && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-3">
            <p className="text-sm text-amber-300">
              As credenciais do Ibutumy ainda não foram configuradas.
            </p>

            <button
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 rounded-md border border-amber-500/30 px-3 py-1.5 text-xs text-amber-200 transition hover:bg-amber-500/10"
            >
              <Settings size={14} />
              Abrir configurações
            </button>
          </div>
        )}
      </section>

      {automations.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-6 py-12 text-center">
          <GraduationCap size={26} className="text-zinc-500" />

          <h3 className="mt-3 text-sm font-medium text-zinc-300">
            Nenhuma turma preparada
          </h3>

          <p className="mt-1 max-w-md text-xs leading-5 text-zinc-500">
            Importe as planilhas na aba Planilhas. Somente turmas válidas
            aparecerão aqui para o lançamento.
          </p>
        </section>
      ) : (
        <>
          <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-violet-400" />
              <h3 className="font-medium text-zinc-100">
                Dados da avaliação
              </h3>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs text-zinc-400">
                  Componente curricular
                </label>
                <input
                  value={componente}
                  onChange={(event) => setComponente(event.target.value)}
                  disabled={editingDisabled}
                  placeholder="Ex.: Matemática"
                  className="w-full rounded-lg border border-white/10 bg-[#15161b] px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-violet-500/50 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs text-zinc-400">
                  Período
                </label>
                <div className="relative">
                  <select
                    value={periodo}
                    onChange={(event) => setPeriodo(event.target.value)}
                    disabled={editingDisabled}
                    style={{ colorScheme: "dark" }}
                    className="w-full appearance-none rounded-lg border border-white/10 bg-[#15161b] px-3 py-2.5 pr-10 text-sm text-zinc-100 outline-none transition focus:border-violet-500/50 disabled:opacity-60"
                  >
                    {periods.map((period) => (
                      <option
                        key={period.value}
                        value={period.value}
                        className="bg-[#15161b] text-zinc-100"
                      >
                        {period.label}
                      </option>
                    ))}
                  </select>

                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {[
                {
                  label: "AV1",
                  data: dataAv1,
                  setData: setDataAv1,
                  conteudo: conteudoAv1,
                  setConteudo: setConteudoAv1,
                },
                {
                  label: "AV2",
                  data: dataAv2,
                  setData: setDataAv2,
                  conteudo: conteudoAv2,
                  setConteudo: setConteudoAv2,
                },
              ].map((evaluation) => (
                <div
                  key={evaluation.label}
                  className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-4"
                >
                  <p className="text-sm font-medium text-zinc-200">
                    {evaluation.label}
                  </p>

                  <div className="mt-3">
                    <label className="mb-2 block text-xs text-zinc-400">
                      Data (DD/MM/AAAA)
                    </label>
                    <input
                      value={evaluation.data}
                      onChange={(event) =>
                        evaluation.setData(event.target.value)
                      }
                      disabled={editingDisabled}
                      placeholder="01/04/2026"
                      className="w-full rounded-lg border border-white/10 bg-[#15161b] px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-violet-500/50 disabled:opacity-60"
                    />
                  </div>

                  <div className="mt-3">
                    <label className="mb-2 block text-xs text-zinc-400">
                      Conteúdo avaliado
                    </label>
                    <textarea
                      value={evaluation.conteudo}
                      onChange={(event) =>
                        evaluation.setConteudo(event.target.value)
                      }
                      disabled={editingDisabled}
                      rows={3}
                      placeholder="Descreva o conteúdo que será registrado no portal."
                      className="w-full resize-none rounded-lg border border-white/10 bg-[#15161b] px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-violet-500/50 disabled:opacity-60"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-medium text-zinc-100">
                  Resumo da execução
                </h3>
                <p className="mt-1 text-xs text-zinc-500">
                  {automations.length} turma(s), {totalStudents} aluno(s),{" "}
                  {automations.length * 2} avaliação(ões).
                </p>
              </div>

              <button
                onClick={() => {
                  if (configurationError) {
                    setError(configurationError);
                    return;
                  }

                  setError(null);
                  setSummaryOpen(true);
                }}
                disabled={busy || Boolean(configurationError)}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play size={16} />
                Revisar e iniciar
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {automations.map((item) => (
                <div
                  key={item.turma}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.06] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 text-xs text-violet-300">
                      Turma {item.turma}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {item.file_name}
                    </span>
                  </div>

                  <span className="text-xs text-zinc-400">
                    {item.plan.total_students} alunos · AV1 e AV2
                  </span>
                </div>
              ))}
            </div>

            {configurationError && (
              <p className="mt-3 text-xs text-amber-300/80">
                {configurationError}
              </p>
            )}
          </section>
        </>
      )}

      {notice && (
        <section className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <p className="text-sm text-emerald-300">{notice}</p>
        </section>
      )}

      {error && (
        <section className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />

          <div>
            <h3 className="text-sm font-medium text-red-300">
              Operação não concluída
            </h3>
            <p className="mt-1 break-all text-sm text-red-300/70">{error}</p>
          </div>
        </section>
      )}

      {phase !== "idle" && phase !== "finished" && (
        <section className="rounded-xl border border-violet-500/20 bg-violet-500/[0.04] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-zinc-100">
                Execução em andamento
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                {progressTotal > 0
                  ? `Etapa ${progressCurrent} de ${progressTotal}`
                  : "Preparando a execução"}
                {currentItem
                  ? ` · Turma ${currentItem.turma} · ${currentItem.avaliacao}`
                  : ""}
              </p>
            </div>

            <button
              onClick={stopExecution}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
            >
              <Square size={14} />
              Parar execução
            </button>
          </div>

          {phase === "starting" && (
            <p className="mt-4 flex items-center gap-2 text-sm text-zinc-300">
              <LoaderCircle size={16} className="animate-spin" />
              Iniciando navegador e autenticando no portal...
            </p>
          )}

          {phase === "selecting_unit" && (
            <p className="mt-4 text-sm text-amber-300">
              Selecione a unidade no painel da sessão para continuar.
            </p>
          )}

          {phase === "class_confirmation" && pendingClass && (
            <div className="mt-4 rounded-lg border border-white/[0.07] bg-black/10 p-4">
              <p className="text-sm font-medium text-zinc-100">
                Processar a turma {pendingClass}?
              </p>

              <p className="mt-1 text-xs text-zinc-500">
                A AV1 e a AV2 desta turma serão abertas no portal. Nenhuma
                nota será salva sem a confirmação individual de cada
                avaliação.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={confirmClass}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
                >
                  <Play size={15} />
                  Processar turma
                </button>

                <button
                  onClick={skipClass}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.04] disabled:opacity-50"
                >
                  Ignorar turma
                </button>
              </div>
            </div>
          )}

          {(phase === "preparing" || phase === "saving") && (
            <div className="mt-4 flex items-center gap-2 text-sm text-zinc-300">
              <LoaderCircle size={16} className="animate-spin" />
              {phase === "preparing"
                ? "Abrindo o lançamento, validando alunos e preenchendo notas..."
                : "Executando o salvamento confirmado no portal..."}
            </div>
          )}

          {phase === "awaiting_confirmation" && prepared && currentItem && (
            <div className="mt-4 rounded-lg border border-white/[0.07] bg-black/10 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 size={17} className="text-emerald-400" />
                <p className="text-sm font-medium text-zinc-100">
                  {currentItem.avaliacao} da turma {currentItem.turma} pronta
                  para salvar
                </p>
              </div>

              <p className="mt-2 text-xs text-zinc-400">
                {prepared.filled_students ?? prefilledCount(prepared)}{" "}
                aluno(s) validados por matrícula e nome. O portal está com o
                relatório preenchido. Confirme para salvar e fechar.
              </p>

              {prepared.content && (
                <p className="mt-2 rounded-md bg-white/[0.03] px-3 py-2 text-xs text-zinc-400">
                  Conteúdo: {prepared.content}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => setSaveOpen(true)}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Save size={15} />
                  Salvar e fechar avaliação
                </button>

                <button
                  onClick={() => cancelCurrent("cancelled")}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.04] disabled:opacity-50"
                >
                  Cancelar avaliação
                </button>
              </div>
            </div>
          )}

          {phase === "blocked" && (
            <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/[0.04] p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle size={17} className="text-amber-400" />
                <p className="text-sm font-medium text-amber-300">
                  Validação interrompida — salvamento bloqueado
                </p>
              </div>

              <p className="mt-2 text-xs text-amber-200/70">
                Nenhuma nota foi preenchida. Corrija a planilha ou confira o
                portal antes de tentar novamente.
              </p>

              {prepared?.validation_errors &&
                prepared.validation_errors.length > 0 && (
                  <div className="mt-3 max-h-48 space-y-1 overflow-y-auto">
                    {prepared.validation_errors.map((item, index) => (
                      <p
                        key={`${item}-${index}`}
                        className="text-xs text-red-300/80"
                      >
                        {item}
                      </p>
                    ))}
                  </div>
                )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => cancelCurrent("blocked")}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-500 disabled:opacity-50"
                >
                  Cancelar e continuar
                </button>

                <button
                  onClick={stopExecution}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.04] disabled:opacity-50"
                >
                  Encerrar processamento
                </button>
              </div>
            </div>
          )}

          {phase === "save_error" && (
            <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/[0.04] p-4">
              <p className="text-sm font-medium text-red-300">
                Salvamento não confirmado
              </p>
              <p className="mt-2 text-xs text-red-200/70">
                Não repita o salvamento automaticamente. Verifique o portal
                no navegador e encerre a sessão se necessário.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={stopExecution}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-200 transition hover:bg-red-500/10 disabled:opacity-50"
                >
                  Encerrar processamento
                </button>

                <button
                  onClick={refreshSession}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.04] disabled:opacity-50"
                >
                  <RefreshCw size={14} />
                  Verificar sessão
                </button>
              </div>
            </div>
          )}

          {phase === "error" && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={stopExecution}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.04] disabled:opacity-50"
              >
                Encerrar processamento
              </button>
            </div>
          )}
        </section>
      )}

      {reports.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#1c1d23]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
            <div>
              <h3 className="text-sm font-medium text-zinc-100">
                {phase === "finished" ? "Relatório final" : "Progresso"}
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                {completedClasses} turma(s) concluída(s) · {totalFilled}{" "}
                aluno(s) lançado(s)
              </p>
            </div>

            {phase === "finished" && (
              <button
                onClick={resetExecution}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                <Play size={15} />
                Nova execução
              </button>
            )}
          </div>

          {phase === "finished" && (
            <div className="grid gap-3 border-b border-white/[0.07] px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
              <ReportMetric
                label="Turmas concluídas"
                value={String(completedClasses)}
              />
              <ReportMetric
                label="Avaliações salvas"
                value={String(savedReports.length)}
              />
              <ReportMetric
                label="Alunos preenchidos"
                value={String(totalFilled)}
              />
              <ReportMetric
                label="Validações bloqueadas"
                value={String(
                  reports.filter((report) => report.status === "blocked")
                    .length,
                )}
              />
              <ReportMetric
                label="Falhas de comunicação"
                value={String(
                  reports.filter((report) => report.status === "error")
                    .length,
                )}
              />
              <ReportMetric
                label="Canceladas / ignoradas"
                value={String(cancelledReports.length)}
              />
            </div>
          )}

          <div className="divide-y divide-white/[0.05]">
            {reports.map((report) => (
              <div
                key={`${report.turma}-${report.avaliacao}`}
                className="flex flex-wrap items-center gap-3 px-5 py-3"
              >
                <span className="text-sm font-medium text-zinc-200">
                  Turma {report.turma} · {report.avaliacao}
                </span>

                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] ${statusClasses[report.status]}`}
                >
                  {statusLabels[report.status]}
                </span>

                <span className="text-xs text-zinc-500">
                  {report.filled_students}/{report.total_students} alunos
                </span>

                {report.message && (
                  <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">
                    {report.message}
                  </span>
                )}
              </div>
            ))}
          </div>

          {phase === "finished" && validationFailures.length > 0 && (
            <div className="border-t border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-2">
                <AlertTriangle size={15} className="text-amber-400" />
                <p className="text-xs font-medium text-zinc-300">
                  Ocorrências registradas
                </p>
              </div>

              <div className="mt-2 space-y-2">
                {validationFailures.map((report) => (
                  <div
                    key={`${report.turma}-${report.avaliacao}-errors`}
                    className="rounded-md bg-white/[0.03] px-3 py-2"
                  >
                    <p className="text-xs text-zinc-400">
                      Turma {report.turma} · {report.avaliacao}
                    </p>

                    {report.errors.length > 0 ? (
                      report.errors.map((item, index) => (
                        <p
                          key={`${item}-${index}`}
                          className="mt-1 text-xs text-red-300/80"
                        >
                          {item}
                        </p>
                      ))
                    ) : (
                      <p className="mt-1 text-xs text-zinc-500">
                        {report.message}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <details className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#1c1d23]">
        <summary className="cursor-pointer px-5 py-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.02]">
          Diagnóstico e testes do ambiente
        </summary>

        <div className="border-t border-white/[0.07] p-5">
          <AutomationDiagnostics />
        </div>
      </details>

      {summaryOpen && (
        <Modal
          title="Confirmar início da automação"
          onClose={() => setSummaryOpen(false)}
          footer={
            <>
              <button
                onClick={() => setSummaryOpen(false)}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.04]"
              >
                Cancelar
              </button>

              <button
                onClick={startAutomation}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                <Play size={15} />
                Confirmar e iniciar
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm text-zinc-300">
            <SummaryRow label="Componente" value={componente.trim()} />
            <SummaryRow label="Período" value={periodLabel(periodo)} />
            <SummaryRow
              label="AV1"
              value={`${dataAv1.trim()} · ${conteudoAv1.trim()}`}
            />
            <SummaryRow
              label="AV2"
              value={`${dataAv2.trim()} · ${conteudoAv2.trim()}`}
            />
            <SummaryRow
              label="Turmas"
              value={automations
                .map((item) => item.turma)
                .join(", ")}
            />
            <SummaryRow
              label="Total"
              value={`${automations.length} turma(s) · ${totalStudents} aluno(s) · ${automations.length * 2} avaliação(ões)`}
            />

            <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-3 text-xs text-amber-200/80">
              O login será realizado uma única vez. Cada avaliação exigirá uma
              confirmação explícita antes do salvamento. Se matrícula ou nome
              divergirem, o salvamento será bloqueado.
            </div>
          </div>
        </Modal>
      )}

      {saveOpen && prepared && currentItem && (
        <Modal
          title="Confirmar salvamento"
          onClose={() => setSaveOpen(false)}
          footer={
            <>
              <button
                onClick={() => setSaveOpen(false)}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.04]"
              >
                Voltar e revisar
              </button>

              <button
                onClick={saveCurrent}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                <Save size={15} />
                Confirmar salvamento
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm text-zinc-300">
            <SummaryRow
              label="Avaliação"
              value={`Turma ${currentItem.turma} · ${currentItem.avaliacao}`}
            />
            <SummaryRow
              label="Alunos validados"
              value={String(
                prepared.filled_students ?? prefilledCount(prepared),
              )}
            />
            <SummaryRow label="Conteúdo" value={prepared.content ?? currentItem.conteudo} />

            <div className="rounded-lg border border-red-500/20 bg-red-500/[0.05] p-3 text-xs text-red-200/80">
              Esta ação salvará e fechará a avaliação no portal. Confirme
              apenas se as notas e o relatório estiverem corretos no
              navegador.
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function prefilledCount(response: SessionResponse) {
  if (typeof response.filled_students === "number") {
    return response.filled_students;
  }

  return response.students.filter(
    (student) => student.status === "preenchido",
  ).length;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.06] pb-2 last:border-0">
      <span className="text-xs text-zinc-500">{label}</span>
      <span className="max-w-[70%] text-right text-xs text-zinc-200">
        {value}
      </span>
    </div>
  );
}

function ReportMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-zinc-100">{value}</p>
    </div>
  );
}

interface ModalProps {
  title: string;
  children: React.ReactNode;
  footer: React.ReactNode;
  onClose: () => void;
}

function Modal({ title, children, footer, onClose }: ModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-xl border border-white/[0.1] bg-[#1c1d23] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>

          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.05] hover:text-zinc-200"
            aria-label="Fechar"
          >
            <XCircle size={18} />
          </button>
        </div>

        <div className="px-5 py-4">{children}</div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.07] px-5 py-4">
          {footer}
        </div>
      </div>
    </div>
  );
}
