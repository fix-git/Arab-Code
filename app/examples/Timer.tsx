"use client";
import { useState, useEffect } from "react";
export default function Timer() {
  const [left, setLeft] = useState(1500);
  const [end, setEnd] = useState<number | null>(null);
  useEffect(() => {
    if (!end) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(remaining);
      if (!remaining) setEnd(null);
    }, 200);
    return () => clearInterval(timer);
  }, [end]);
  const digits = [Math.floor(left / 60), left % 60].map((n) =>
    String(n).padStart(2, "0"),
  );
  return (
    <div
      dir="ltr"
      style={{
        containerType: "inline-size",
        background: "linear-gradient(120deg,#c1d4be,#e6ecd4)",
        display: "grid",
        alignContent: "center",
        justifyItems: "center",
        width: "100%",
        height: "100%",
        fontFamily: "Arial,sans-serif",
        color: "#24372d",
      }}
    >
      <div
        style={{
          fontSize: "2.6cqw",
          fontWeight: 700,
          letterSpacing: ".24em",
          marginBottom: "3cqw",
        }}
      >
        FOCUS TIMER
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "1cqw",
          fontSize: "12cqw",
          fontWeight: "bold",
        }}
      >
        {digits.map((digits, i) => (
          <div
            key={i}
            style={{ display: "flex", gap: "1cqw", alignItems: "center" }}
          >
            {i === 1 && ":"}
            {digits.split("").map((d, j) => (
              <span
                key={j}
                style={{
                  position: "relative",
                  textAlign: "center",
                  width: "14cqw",
                  borderRadius: "2cqw",
                  fontSize: "18cqw",
                  lineHeight: 1.26,
                  background: "#24312b",
                  color: "#fffdf5",
                  boxShadow: "0 1cqw 1.8cqw #253e3340",
                }}
              >
                {d}
                <span
                  style={{
                    position: "absolute",
                    inset: "50% 0 auto",
                    borderTop: "1px solid #121a16",
                  }}
                />
              </span>
            ))}
          </div>
        ))}
      </div>
      <div style={{ marginTop: "4cqw", display: "flex", gap: "2cqw" }}>
        {["Start", "Reset"].map((name, i) => (
          <button
            key={name}
            style={{
              background: i ? "transparent" : "#25382e",
              color: i ? "#25382e" : "white",
              fontSize: "3cqw",
              borderRadius: "5cqw",
              padding: "1.2cqw 4cqw",
              border: "1px solid #25382e",
              cursor: "pointer",
            }}
            onClick={() => {
              if (i) {
                setEnd(null);
                setLeft(1500);
              } else if (end) setEnd(null);
              else {
                setEnd(Date.now() + (left || 1500) * 1000);
                if (!left) setLeft(1500);
              }
            }}
          >
            {!i && end ? "Pause" : name}
          </button>
        ))}
      </div>
    </div>
  );
}
