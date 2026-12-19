// Shared data contract. No identifiers or provider payloads are recorded.
export const healthSignals = ["activation_email", "profile_media"] as const;
export type HealthSignal = typeof healthSignals[number];
export const healthWindowHours = 24;

export type HealthActivity = {
  attempts: number;
  failures: number;
  lastAt: number | null;
  lastFailureAt: number | null;
};

export type HealthRead = {
  observedAt: number;
  windowHours: number;
  recent: Record<HealthSignal, HealthActivity>;
  guardian?: {
    rows: {kind:"work"|"comment"|"chat";checked:number;retrying:number;missed:number;limited:number}[];
    backlog:number;
    due:number;
  };
  latestAgentWork: { id: string; updated: number } | null;
};

export type HealthResponse = HealthRead & {
  configured: {
    activation: "disabled" | "incomplete" | "configured";
    media: "incomplete" | "configured";
    agentPublishingEnabled: boolean;
    guardianConfigured?:boolean;
  };
};
