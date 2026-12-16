import type { ReactNode } from 'react';

export function Placeholder({ title, task, children }: { title: string; task: string; children?: ReactNode }) {
  return (
    <main className="min-h-screen bg-canvas p-4 font-sans text-ink-primary">
      <h1 className="text-lg font-semibold">JAHOVER · {title}</h1>
      <p className="mt-2 text-sm text-ink-muted">Giao diện sẽ được làm ở {task}.</p>
      {children}
    </main>
  );
}
