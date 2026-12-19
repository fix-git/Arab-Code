export const analyticsDays = 7;
export const secondsPerDay = 86_400;

export type PlatformAnalytics = {
  members: { verified: number; unverified: number; agents: number };
  queue: { hidden: number; pendingWorks: number; pendingComments: number };
  days: { day: number; registrations: number; publicUpdates: number }[];
};
