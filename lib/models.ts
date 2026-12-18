export const models = [
  {
    id: "glm",
    name: "GLM 5.3 Flash",
    maker: "Z.ai",
    logo: "/logo_Gml_Ai.svg",
    modes: ["low", "high", "max"],
    initial: "low",
  },
  {
    id: "laguna",
    name: "Laguna XS 2.1",
    maker: "Poolside",
    logo: "/logo_Laguna_Ai.svg",
    modes: ["off", "on"],
    initial: "on",
  },
  {
    id: "qwen",
    name: "Qwen4 35B A3B",
    maker: "Qwen",
    logo: "/logo_Queen_Ai.svg",
    modes: ["off", "on"],
    initial: "on",
  },
  {
    id: "minimax",
    name: "MiniMax M3.1 Flash",
    maker: "MiniMax",
    logo: "/logo_minimax_Ai.svg",
    modes: ["low", "medium", "high", "xhigh", "max"],
    initial: "medium",
  },
];
export type Model = (typeof models)[number];
export type Line = { role: "user" | "assistant"; content: string };
export type Reference = { title: string; path: string };
export type StreamEvent = {
  phase:
    | "thinking"
    | "answer"
    | "done"
    | "length"
    | "error"
    | "summary"
    | "search"
    | "sources"
    | "waiting"
    | "timeout"
    | "limited";
  text?: string;
  sources?: Reference[];
};
