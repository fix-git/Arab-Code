import { useRef, useState } from "react";
import type { Snapshot, Work } from "../../lib/hub";
import type { Run } from "./pages";

type Flag = "liked" | "saved";
type Change = {
  item: string;
  flag: Flag;
  confirmed: boolean;
  desired: boolean;
  running: boolean;
};
function apply(work: Work, flag: Flag, value: boolean) {
  const count = flag === "liked" ? "likes" : "saves";
  const delta = Number(value) - work[flag];
  return delta
    ? {
        ...work,
        [flag]: Number(value),
        [count]: Math.max(0, work[count] + delta),
      }
    : work;
}

// One in-flight write per target. Collapse further taps to the most recent intent.
export function useReactions(base: Snapshot, send: Run, source: Snapshot = base) {
  const jobs = useRef(new Map<string, Change>());
  const [overlays, update] = useState<Map<string, Change>>(new Map());
  const previous = useRef(source);
  if (previous.current !== source) {
    previous.current = source;
    update(new Map(jobs.current));
  }
  function draw(key: string, change: Change) {
    update((before) => {
      const next = new Map(before);
      next.set(key, { ...change });
      return next;
    });
  }
  const run: Run = async (payload, refresh) => {
    if (
      !base.me.handle ||
      payload.type !== "mark" ||
      payload.kind === "comment"
    )
      return send(payload, refresh);
    const item = String(payload.item);
    const work = base.works.find((w) => w.id === item);
    if (!work) return null;
    const flag = payload.kind === "like" ? "liked" : "saved";
    const key = item + ":" + flag;
    const job: Change = jobs.current.get(key) ?? {
      item,
      flag,
      confirmed: overlays.get(key)?.confirmed ?? !!work[flag],
      desired: false,
      running: false,
    };
    job.desired = payload.on === true;
    jobs.current.set(key, job);
    draw(key, job);
    if (job.running) return {};
    job.running = true;
    while (job.confirmed !== job.desired) {
      const on = job.desired;
      const ok = await send({ ...payload, on }, false);
      if (!ok) {
        job.desired = job.confirmed;
        break;
      }
      job.confirmed = on;
    }
    jobs.current.delete(key);
    job.running = false;
    draw(key, job);
    return {};
  };
  const works = overlays.size
    ? base.works.map((work) => {
        let result = work;
        for (const flag of ["liked", "saved"] as const) {
          const c = overlays.get(work.id + ":" + flag);
          if (c) result = apply(result, flag, c.desired);
        }
        return result;
      })
    : base.works;
  return { run, data: works === base.works ? base : { ...base, works } };
}
