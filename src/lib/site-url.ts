export function getSiteUrl(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NODE_ENV === "production"
    ? "https://zealexexchange.com"
    : "http://localhost:3000";
}
