

import {
  FileSpreadsheet,
  Users,
  GraduationCap,
  Activity,
  Clock3,
  ArrowUpRight,
  FolderOpen,
} from "lucide-react";

const indicators = [
  {
    title: "Planilhas",
    value: "—",
    description: "Aguardando importação",
    icon: FileSpreadsheet,
  },
  {
    title: "Alunos",
    value: "—",
    description: "Aguardando leitura",
    icon: Users,
  },
  {
    title: "Turmas",
    value: "—",
    description: "Aguardando identificação",
    icon: GraduationCap,
  },
  {
    title: "Execuções",
    value: "—",
    description: "Nenhuma execução registrada",
    icon: Activity,
  },
];

export default function Dashboard() {
  return (
    <div className="mx-auto max-w-7xl space-y-8">

      {/* Introdução */}
      <section>
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span>Início</span>
          <span>/</span>
          <span className="text-zinc-300">Visão geral</span>
        </div>

        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-100">
          Visão geral
        </h1>

        <p className="mt-2 text-sm text-zinc-500">
          Acompanhe suas planilhas, alunos e processos de automação.
        </p>
      </section>

      {/* Indicadores */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium text-zinc-200">
            Resumo do sistema
          </h2>

          <span className="text-xs text-zinc-600">
            Dados aguardando integração
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {indicators.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="rounded-lg border border-white/[0.07] bg-[#1C1D23] p-5 transition-colors hover:border-white/[0.12]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-400">
                    {item.title}
                  </span>

                  <Icon
                    size={17}
                    strokeWidth={1.7}
                    className="text-zinc-500"
                  />
                </div>

                <div className="mt-5">
                  <span className="text-3xl font-semibold tracking-tight text-zinc-100">
                    {item.value}
                  </span>

                  <p className="mt-2 text-xs text-zinc-500">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Conteúdo principal */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">

        {/* Atividade recente */}
        <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23] xl:col-span-2">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
            <div>
              <h2 className="text-sm font-medium text-zinc-200">
                Atividade recente
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Acompanhe as últimas operações realizadas.
              </p>
            </div>

            <Clock3 size={17} className="text-zinc-500" />
          </div>

          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03]">
              <FolderOpen size={21} className="text-zinc-500" />
            </div>

            <h3 className="mt-4 text-sm font-medium text-zinc-300">
              Nenhuma atividade registrada
            </h3>

            <p className="mt-2 max-w-sm text-xs leading-5 text-zinc-500">
              Quando você importar planilhas e executar os processos
              de automação, as atividades aparecerão aqui.
            </p>
          </div>
        </div>

        {/* Status */}
        <div className="rounded-lg border border-white/[0.07] bg-[#1C1D23]">
          <div className="border-b border-white/[0.07] px-5 py-4">
            <h2 className="text-sm font-medium text-zinc-200">
              Status da automação
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Situação atual do ambiente.
            </p>
          </div>

          <div className="space-y-5 p-5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 h-2 w-2 rounded-full bg-zinc-500" />

              <div>
                <p className="text-sm text-zinc-300">
                  Automação não iniciada
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-500">
                  Nenhum processo está em execução neste momento.
                </p>
              </div>
            </div>

            <div className="border-t border-white/[0.07] pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500">
                  Próxima etapa
                </span>

                <ArrowUpRight size={15} className="text-zinc-500" />
              </div>

              <p className="mt-2 text-sm text-zinc-300">
                Importar planilhas
              </p>

              <p className="mt-1 text-xs leading-5 text-zinc-500">
                Selecione os arquivos Excel que contêm as notas dos alunos.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Rodapé informativo */}
      <div className="flex items-center gap-2 border-t border-white/[0.06] pt-5">
        <div className="h-1.5 w-1.5 rounded-full bg-violet-500" />
        <p className="text-xs text-zinc-600">
          Automação Ibutumy · Ambiente local
        </p>
      </div>
    </div>
  );
}
