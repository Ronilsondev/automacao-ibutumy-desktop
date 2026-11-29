
import {
  LayoutDashboard,
  FileSpreadsheet,
  Users,
  PlayCircle,
  History,
  Settings,
  GraduationCap,
} from "lucide-react";

import type { PageId } from "../types/navigation";

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}

const menuItems: {
  label: string;
  icon: typeof LayoutDashboard;
  id: PageId;
}[] = [
  { label: "Visão geral", icon: LayoutDashboard, id: "dashboard" },
  { label: "Planilhas", icon: FileSpreadsheet, id: "planilhas" },
  { label: "Alunos", icon: Users, id: "alunos" },
  { label: "Automação", icon: PlayCircle, id: "automacao" },
  { label: "Histórico", icon: History, id: "historico" },
];

export default function Sidebar({
  activePage,
  onNavigate,
}: SidebarProps) {
  return (
    <aside className="flex h-screen w-60 shrink-0 flex-col border-r border-white/[0.07] bg-[#17181D]">
      <div className="flex h-16 items-center gap-3 border-b border-white/[0.07] px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-600">
          <GraduationCap size={21} className="text-white" />
        </div>

        <div>
          <h1 className="text-sm font-semibold text-zinc-100">
            Automação Ibutumy
          </h1>
          <p className="text-xs text-zinc-500">Gestão escolar</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-5">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
          Menu principal
        </p>

        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-violet-500/10 text-violet-300"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
              }`}
            >
              <Icon size={17} strokeWidth={1.8} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.07] p-3">
        <button
          onClick={() => onNavigate("configuracoes")}
          className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
            activePage === "configuracoes"
              ? "bg-violet-500/10 text-violet-300"
              : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
          }`}
        >
          <Settings size={17} strokeWidth={1.8} />
          Configurações
        </button>

        <div className="mt-3 flex items-center gap-3 rounded-md bg-white/[0.03] p-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-700 text-xs font-semibold text-white">
            RS
          </div>

          <div>
            <p className="text-xs font-medium text-zinc-200">
              Administrador
            </p>
            <p className="text-[11px] text-zinc-500">
              Sistema local
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
