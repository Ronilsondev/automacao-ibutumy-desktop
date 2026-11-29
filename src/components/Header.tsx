

import { Bell, Search, Command } from "lucide-react";

interface HeaderProps {
  title: string;
  description?: string;
}

export default function Header({ title, description }: HeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#17181D] px-8">
      {/* Título da página */}
      <div>
        <h2 className="text-sm font-semibold text-zinc-100">
          {title}
        </h2>

        {description && (
          <p className="mt-0.5 text-xs text-zinc-500">
            {description}
          </p>
        )}
      </div>

      {/* Ações */}
      <div className="flex items-center gap-3">
        <button
          className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-500 transition-colors hover:border-white/[0.15] hover:text-zinc-300"
          aria-label="Pesquisar"
        >
          <Search size={14} />
          <span>Pesquisar</span>
          <span className="ml-2 flex items-center gap-1 rounded border border-white/[0.08] px-1.5 py-0.5 text-[10px]">
            <Command size={10} />
            K
          </span>
        </button>

        <button
          className="relative rounded-md p-2 text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100"
          aria-label="Notificações"
        >
          <Bell size={17} strokeWidth={1.8} />

          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-violet-500" />
        </button>
      </div>
    </header>
  );
}
