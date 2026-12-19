export const appealId = /^[a-f0-9]{32}$/;
export const appealHash = /^[A-Za-z0-9_-]{43}$/;
export const appealsScopes = ["account", "work"] as const;
export type AppealScope = typeof appealsScopes[number];
export type AppealDecision = "upheld" | "reconsidered";
export type Appeal = {
  id: string;
  scope: AppealScope;
  title: string;
  action: "ban" | "hidden" | "deleted";
  created: number;
  filed: number | null;
  message: string | null;
  decision: AppealDecision | null;
  reply: string | null;
  resolved: number | null;
  eligible: number;
  item?: string;
  handle?: string;
};
export function appealText(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max && !value.includes("\0")
    ? value.trim()
    : "";
}
