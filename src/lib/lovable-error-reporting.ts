type ZealexErrorOptions = {
  mechanism?: "manual" | "onerror" | "unhandledrejection" | "react_error_boundary";
  handled?: boolean;
  severity?: "error" | "warning" | "info";
};

type ZealexEvents = {
  captureException?: (
    error: unknown,
    context?: Record<string, unknown>,
    options?: ZealexErrorOptions,
  ) => void;
};

declare global {
  interface Window {
    __ZealexEvents?: ZealexEvents;
  }
}

export function reportZealexError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  window.__ZealexEvents?.captureException?.(
    error,
    {
      source: "react_error_boundary",
      route: window.location.pathname,
      ...context,
    },
    {
      mechanism: "react_error_boundary",
      handled: false,
      severity: "error",
    },
  );
}
