

import { Construction } from "lucide-react";

interface PlaceholderPageProps {
  title: string;
  description: string;
}

export default function PlaceholderPage({
  title,
  description,
}: PlaceholderPageProps) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-4xl flex-col items-center justify-center text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03]">
        <Construction size={24} className="text-violet-400" />
      </div>

      <h1 className="mt-5 text-xl font-semibold text-zinc-100">
        {title}
      </h1>

      <p className="mt-2 max-w-md text-sm leading-6 text-zinc-500">
        {description}
      </p>

      <span className="mt-6 rounded-full border border-violet-500/20 bg-violet-500/[0.08] px-3 py-1 text-xs text-violet-300">
        Em desenvolvimento
      </span>
    </div>
  );
}
