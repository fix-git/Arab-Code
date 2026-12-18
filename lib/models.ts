export const models = [
  {
    id: "z-ai/glm-5.3-flash",
    name: "GLM 5.3 Flash",
    maker: "Z.ai",
    logo: "/logo_Gml_Ai.svg",
    modes: ["low", "high", "max"],
    initial: "high",
  },
  {
    id: "poolside/laguna-xs-2.1",
    name: "Laguna XS 2.1",
    maker: "Poolside",
    logo: "/logo_Laguna_Ai.svg",
    modes: ["off", "on"],
    initial: "on",
  },
  {
    id: "qwen/qwen4-35b-a3b",
    name: "Qwen4 35B A3B",
    maker: "Qwen",
    logo: "/logo_Queen_Ai.svg",
    modes: ["off", "on"],
    initial: "on",
  },
];
export type Model = (typeof models)[number];
export type Line = { role: "user" | "assistant"; content: string };
export type StreamEvent = {
  phase: "thinking" | "answer" | "done" | "length" | "error";
  text?: string;
};
export function completion(model: Model, mode: string, messages: Line[]) {
  const glm = model === models[0];
  return {
    model: model.id,
    stream: true,
    max_tokens: 8192,
    temperature: model === models[1] ? 1 : 0.5,
    ...(glm
      ? {
          reasoning_effort: mode,
          chat_template_kwargs: { clear_thinking: true },
        }
      : { chat_template_kwargs: { enable_thinking: mode === "on" } }),
    messages: [
      {
        role: "system",
        content:
          "You are Arab code, a programming assistant. Answer in the language of the user. Give concise, useful answers. Use fenced code blocks with language labels for code. Return only your final response in the answer, without hidden reasoning or internal notes.",
      },
      ...messages,
    ],
  };
}
