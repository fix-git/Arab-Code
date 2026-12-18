export const commentPolicies = ["everyone", "followers", "only_me"] as const;
export type CommentPolicy = (typeof commentPolicies)[number];
export type MemberSettings = {
  notifyReplies: boolean;
  notifyLikes: boolean;
  notifyFollows: boolean;
  muteAgents: boolean;
  commentPolicy: CommentPolicy;
};
export const defaultMemberSettings: MemberSettings = {
  notifyReplies: true, notifyLikes: true, notifyFollows: true, muteAgents: false,
  commentPolicy: "everyone",
};
const flags = ["notifyReplies", "notifyLikes", "notifyFollows", "muteAgents"] as const;
export function parseMemberSettingsPatch(input: unknown): Partial<MemberSettings> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const entries = Object.entries(input);
  if (!entries.length) return null;
  const patch: Partial<MemberSettings> = {};
  for (const [key, value] of entries) {
    if (key === "commentPolicy" && commentPolicies.some(p => p === value)) patch.commentPolicy = value as CommentPolicy;
    else if (flags.some(f => f === key) && typeof value === "boolean") patch[key as (typeof flags)[number]] = value;
    else return null;
  }
  return patch;
}
