import { NextRequest } from "next/server";
import {
  currentUser,
  json,
  origin,
  throttle,
  noStore,
} from "../../../lib/auth/session";
import { completion, models, type Line } from "../../../lib/models";
import { readCompletion } from "../../../lib/nvidia";
export const maxDuration = 120;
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
  const model = models.find((m) => m.id === data?.model);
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
  return completion(model, data.mode, lines);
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
  const input = await parse(req).catch(() => null);
  if (!input) return json({ error: "invalid" }, 400);
  const stop = new AbortController();
  const signal = AbortSignal.any([
    req.signal,
    stop.signal,
    AbortSignal.timeout(110000),
  ]);
  try {
    const user = await currentUser();
    if (!user) return json({ error: "session" }, 401);
    const key = process.env.NVIDIA_API_KEY?.trim();
    if (!key) return json({ error: "offline" }, 503);
    if (
      (
        await Promise.all([
          throttle(req, "chat", 30, user.id),
          throttle(req, "chat-network", 150),
        ])
      ).some(Boolean)
    )
      return json({ error: "busy" }, 429);
    const upstream = await fetch(
      "https://integrate.api.nvidia.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify(input),
        cache: "no-store",
        redirect: "error",
        signal,
      },
    );
    if (!upstream.ok || !upstream.body) {
      await upstream.body?.cancel();
      return upstream.status === 429
        ? json({ error: "busy" }, 429)
        : json({ error: "upstream" }, 502);
    }
    const encoder = new TextEncoder();
    return new Response(
      new ReadableStream({
        async start(controller) {
          const send = (ev: unknown) =>
            controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
          try {
            for await (const ev of readCompletion(upstream.body!)) send(ev);
          } catch {
            if (!stop.signal.aborted) send({ phase: "error" });
          } finally {
            if (!stop.signal.aborted) controller.close();
          }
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
