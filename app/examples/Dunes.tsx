"use client";
import { useEffect, useRef } from "react";

// A moving landscape drawn as a stack of occluding contours.
export default function Dunes({ paused = false }: { paused?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const { sin, cos, PI } = Math;
    const W = 800,
      H = 440;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const sky = ctx.createRadialGradient(406, 202, 18, 406, 176, 435);
    sky.addColorStop(0, "#a7472d");
    sky.addColorStop(0.35, "#4c2726");
    sky.addColorStop(0.76, "#1e181d");
    sky.addColorStop(1, "#141317");
    const sun = ctx.createLinearGradient(0, 72, 0, 231);
    sun.addColorStop(0, "#ffecae");
    sun.addColorStop(0.46, "#ffaf58");
    sun.addColorStop(1, "#ff492b");
    function draw(c: CanvasRenderingContext2D, t: number) {
      c.fillStyle = sky;
      c.fillRect(0, 0, W, H);
      for (let i = 1; i < 265; i++) {
        const x = (i * 451.43) % W,
          y = (i * i * 13.51) % 283;
        c.fillStyle =
          "rgba(255,223,193," + (0.5 + 0.33 * sin(i * 191 + t)) + ")";
        c.beginPath();
        c.arc(x, y, i % 11 === 0 ? 1.34 : 0.72, 0, 2 * PI);
        c.fill();
      }
      c.save();
      c.beginPath();
      c.arc(405, 155, 84, 0, PI * 2);
      c.clip();
      c.fillStyle = sun;
      c.fillRect(310, 66, 185, 71);
      for (let i = 0; i < 10; i++)
        c.fillRect(310, 139 + i * 11, 185, 9.6 - i * 0.75);
      c.restore();
      for (let i = 0; i < 78; i++) {
        const z = i / 77;
        c.beginPath();
        for (let x = -5; x <= 805; x += 4) {
          const u = x / 800;
          const ripple =
            18 * sin(u * 12 + z * 9 + t) +
            7 * cos(u * 20 - z * 13 + t * 0.5) +
            3 * sin(36 * u + z * 16);
          const ridge =
            71 * cos(6.4 * u + z * 5 - 0.35 + t * 0.4) * cos(z * 4.5) +
            27 * sin(u * 9 - z * 8 - t * 0.7);
          const y = 200 + z * 302 - ridge - ripple;
          c.lineTo(x, y);
        }
        c.lineTo(805, 550);
        c.lineTo(-5, 550);
        c.closePath();
        c.fillStyle = "#1b151a";
        c.fill();
        c.strokeStyle =
          "hsl(" +
          (12 + 9 * sin(i * 0.15)) +
          " 95% " +
          (59 + 11 * cos(i * 0.23 + t)) +
          "%)";
        c.lineWidth = 1.3;
        c.stroke();
      }
    }
    let id = 0,
      last = 0,
      visible = true;
    const frame = (now: number) => {
      if (now - last > 40) {
        phase.current += Math.min(now - last, 80) * 0.00032;
        last = now;
        draw(ctx, phase.current);
      }
      if (visible && !paused) id = requestAnimationFrame(frame);
    };
    draw(ctx, phase.current);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(id);
      if (visible && !paused) id = requestAnimationFrame(frame);
    });
    observer.observe(ctx.canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(id);
    };
  }, [paused]);
  return (
    <canvas
      ref={canvas}
      width="1600"
      height="880"
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        objectFit: "cover",
      }}
    />
  );
}
