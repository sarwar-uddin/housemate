import type { ReactNode } from "react";

export function Page({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </main>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p className="text-muted-foreground" aria-live="polite">
      {label}
    </p>
  );
}

export function FormMessage({
  error,
  message,
}: {
  error?: string;
  message?: string;
}) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  }
  if (message) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    );
  }
  return null;
}
