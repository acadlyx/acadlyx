import type { ReactNode } from "react";

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  eyebrow?: string;
}

export function SectionHeader({ title, action }: SectionHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
      <h2 className="text-lg font-semibold tracking-tight text-slate-950">{title}</h2>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
