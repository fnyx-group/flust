const listeners = new Set<() => void>();

// Tells every screen that shows the filter to read its status again, for a change that happens
// without a focus or a return to the foreground, such as the resume at launch.
export function filterStatusChanged() {
  listeners.forEach((listener) => listener());
}

export function watchFilterStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
