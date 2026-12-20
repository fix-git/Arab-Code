import { after, type NextRequest } from "next/server";
import { guardNewChatMessage } from "../../../lib/groq-guardian";
import {
  currentUser,
  json,
  origin,
  throttle,
  noStore,
} from "../../../lib/auth/session";
import { models, type StreamEvent, type Line } from "../../../lib/models";
import { readCompletion } from "../../../lib/stream";
import {
  agentTurn,
  requestedSearch,
  completion,
  connection,
  budget,
  routes,
  type Result,
} from "../../../lib/agents";
import { publicHelpReference } from "../../../lib/help-sharing";
import { publicAgentLookup } from "../../../lib/catalog";
export const maxDuration = 300;
export const runtime = "nodejs";
async function parse(req: NextRequest) {
  const reader = req.body?.getReader();
  if (!reader || Number(req.headers.get("content-length")) > 131072)
    throw new RangeError();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > 131072) {
      await reader.cancel();
      throw new RangeError();
    }
    chunks.push(value);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString());
  const model = models.find(
    (m) => m.id === data?.model || routes[m.id] === data?.model,
  );
  if (
    !model ||
    !model.modes.includes(data.mode) ||
    !Array.isArray(data.messages) ||
    data.messages.length % 2 !== 1 ||
    data.messages.length > 21
  )
    throw new RangeError();
  const lines: Line[] = data.messages.map((m: Line, i: number) => {
    const role = i % 2 ? "assistant" : "user";
    if (
      m?.role !== role ||
      typeof m.content !== "string" ||
      !m.content.trim() ||
      m.content.length > (i % 2 ? 48000 : 12000)
    )
      throw new RangeError();
    return { role, content: m.content };
  });
  return { model, mode: data.mode as string, lines, guardianNotice: data.guardianNotice };
}
export async function POST(req: NextRequest) {
  const site = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (
    req.headers.get("origin") !== site ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (req.headers.has("sec-fetch-site") &&
      req.headers.get("sec-fetch-site") !== "same-origin")
  )
    return json({ error: "origin" }, 403);
  // Authenticate before any body parsing work.
  let user: Awaited<ReturnType<typeof currentUser>>;
  try {
    user = await currentUser();
  } catch {
    return json({ error: "service" }, 503, { "Retry-After": "15" });
  }
  if (!user) return json({ error: "session" }, 401);
  const input = await parse(req).catch(() => null);
  if (!input) return json({ error: "invalid" }, 400);
  // Older tabs don't show the privacy notice for the additional processor.
  if (process.env.GROQ_API_KEY?.trim() && input.guardianNotice !== 1)
    return json({ error: "refresh_for_safety_notice" }, 409);
  const stop = new AbortController();
  const signal = AbortSignal.any([
    req.signal,
    stop.signal,
    AbortSignal.timeout(budget(input.model.id)),
  ]);
  try {
    const config = connection();
    if (!config) return json({ error: "offline" }, 503);
    if (
      (
        await Promise.all([
          throttle(req, "chat", 30, user.id),
          throttle(req, "chat-network", 150),
        ])
      ).some(Boolean)
    )
      return json({ error: "busy" }, 429);
    const encoder = new TextEncoder();
    const { url, key } = config;
    const { model, mode, lines } = input;
    // Only the new submitted message is screened, never the history or model output.
    const current = lines[lines.length - 1].content;
    after(() => guardNewChatMessage(user.id, current));
    return new Response(
      new ReadableStream({
        start(controller) {
          const send = (ev: StreamEvent) => {
            if (!stop.signal.aborted)
              controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
          };
          // Return headers immediately and keep the connection open during queueing.
          send({ phase: "waiting" });
          const ping = setInterval(() => send({ phase: "waiting" }), 15000);
          async function lookup(query: string): Promise<Result[]> {
            signal.throwIfAborted();
            send({ phase: "search" });
            const results = await publicAgentLookup(query);
            signal.throwIfAborted();
            send({
              phase: "sources",
              sources: results.map(({ title, path }) => ({ title, path })),
            });

            return results;
          }
          async function run() {
            // Keep a previous public article available for follow-up questions,
            // but don't transmit undocumented URL contents or any private source.
            let help = publicHelpReference(current);
            for (let i = lines.length - 3; !help && i >= 0; i -= 2)
              help = publicHelpReference(lines[i].content);
            const direct = requestedSearch(lines[lines.length - 1].content);
            let results: Result[] | undefined = direct
              ? await lookup(direct)
              : undefined;
            for (let round = 0; round < 2; round++) {
              const upstream = await fetch(url, {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + key,
                  "Content-Type": "application/json",
                  Accept: "text/event-stream",
                },
                body: JSON.stringify(completion(model, mode, lines, results, help)),
                signal,
                cache: "no-store",
                redirect: "error",
              });
              if (!upstream.ok || !upstream.body) {
                await upstream.body?.cancel();
                send({ phase: upstream.status === 429 ? "limited" : "error" });
                return;
              }
              const events = agentTurn(
                readCompletion(upstream.body),
                results === undefined,
              );
              let query: string | undefined;
              try {
                while (true) {
                  const next = await events.next();
                  if (next.done) {
                    query = next.value;
                    break;
                  }
                  if (mode !== "off" || next.value.phase !== "thinking")
                    send(next.value);
                }
              } finally {
                await events.return(undefined);
              }
              if (!query) return;
              results = await lookup(query);
            }
          }
          void run()
            .catch(() => send({ phase: signal.aborted ? "timeout" : "error" }))
            .finally(() => {
              clearInterval(ping);
              if (!stop.signal.aborted) controller.close();
            });
        },
        cancel() {
          stop.abort();
        },
      }),
      {
        headers: {
          ...noStore,
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "X-Accel-Buffering": "no",
          "Cache-Control": "private, no-store, no-transform",
        },
      },
    );
  } catch {
    return json({ error: "upstream" }, 502);
  }
}
