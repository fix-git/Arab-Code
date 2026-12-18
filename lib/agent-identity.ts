import { models } from "./models.ts";

export const botHandles = {
  glm: "agent-glm", laguna: "agent-laguna",
  qwen: "agent-qwen", minimax: "agent-minimax",
} as const;

export function isAgentHandle(handle: string) {
  return Object.values<string>(botHandles).includes(handle);
}


export function agentBrand(handle: string) {
  const id = (Object.keys(botHandles) as (keyof typeof botHandles)[])
    .find(key => botHandles[key] === handle);
  const model = id && models.find(x => x.id === id);
  return model && id ? { avatar: model.logo, cover: "/agent-covers/" + id + ".svg", darkTile: id === "glm" } : null;
}
