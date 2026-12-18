"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, Maximize } from "lucide-react";

export default function Tour({
  en,
  onTry,
}: {
  en: boolean;
  onTry: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const manual = useRef<boolean | null>(null);
  const base = "/tour/" + (en ? "en" : "ar");
  useEffect(() => {
    const el = video.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const save = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    let visible = false;
    function update() {
      if (
        visible &&
        !document.hidden &&
        (manual.current ?? (!reduced.matches && !save))
      ) {
        void el.play().catch(() => {});
      } else el.pause();
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        update();
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", update);
      el.pause();
    };
  }, []);
  function toggle() {
    const el = video.current!;
    manual.current = el.paused;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }
  const play = en ? "Play" : "تشغيل",
    pause = en ? "Pause" : "إيقاف مؤقت";
  return (
    <div className="tour">
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="none"
        poster={base + ".webp?v=96208bd"}
        src={base + ".mp4?v=96208bd"}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
        onClick={toggle}
        aria-label={
          en
            ? "Choose Orbit, preview the page and copy the HTML"
            : "اختيار مشروع أوربت ومعاينة الصفحة ونسخ الكود"
        }
      />
      <div className="tourControls">
        {failed ? (
          <button onClick={onTry}>{en ? "Try the demo" : "جرّب المثال"}</button>
        ) : (
          <>
            <button aria-label={playing ? pause : play} onClick={toggle}>
              {playing ? <Pause /> : <Play />}
            </button>
            <button
              aria-label={en ? "Full screen" : "ملء الشاشة"}
              onClick={() => {
                const el = video.current! as HTMLVideoElement & {
                  webkitEnterFullscreen?: () => void;
                };
                if (el.requestFullscreen)
                  void el
                    .requestFullscreen()
                    .catch(() => el.webkitEnterFullscreen?.());
                else el.webkitEnterFullscreen?.();
              }}
            >
              <Maximize />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
