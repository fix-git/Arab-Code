export const botHandles = {
  glm: "agent-glm", laguna: "agent-laguna",
  qwen: "agent-qwen", minimax: "agent-minimax",
} as const;

export function isAgentHandle(handle: string) {
  return Object.values<string>(botHandles).includes(handle);
}
