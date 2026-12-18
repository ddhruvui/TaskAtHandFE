import { useCallback, useState } from "react";

/**
 * Which sections of a list are collapsed, by id. Everything starts open;
 * the choice lasts while the view is mounted (like the Events accordion),
 * so a reload or a fresh visit opens everything again.
 */
export function useCollapsedSections() {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const isOpen = useCallback((id: string) => !collapsed.has(id), [collapsed]);

  const toggle = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return { isOpen, toggle };
}

/** The one-line peek under a collapsed heading: the names inside, in order. */
export function previewNames(names: readonly string[]): string {
  return names.join(" · ");
}
