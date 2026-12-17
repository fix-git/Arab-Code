"use client";
import { useState } from "react";
const sets = [
  ["#923237", "#e26043", "#ff9c63", "#ffd389", "#fff1ce"],
  ["#3f3378", "#7758ba", "#9581da", "#d2c1ff", "#f3eaff"],
  ["#194e50", "#337367", "#80af94", "#b8dcb3", "#ecf6e1"],
];
export default function Palette() {
  const [index, setIndex] = useState(0);
  return (
    <button
      type="button"
      aria-label="Next color palette"
      onClick={() => setIndex((index + 1) % sets.length)}
      style={{
        containerType: "inline-size",
        position: "relative",
        display: "block",
        width: "100%",
        height: "100%",
        border: 0,
        background: sets[index][4],
        cursor: "pointer",
        overflow: "hidden",
      }}
    >
      {sets[index].map((color, i) => (
        <span
          key={color}
          style={{
            position: "absolute",
            background: "#fffdf7",
            padding: "1.3cqw",
            borderRadius: "1.8cqw",
            width: "23cqw",
            left: 38.5 + "%",
            bottom: "9%",
            transformOrigin: "50% 95%",
            transform: "rotate(" + (i - 2) * 26 + "deg)",
            boxShadow: "0 1.2cqw 4cqw #62382042",
          }}
        >
          <span
            style={{
              display: "block",
              height: "33cqw",
              borderRadius: ".7cqw",
              background: color,
            }}
          />
          <span
            style={{
              display: "block",
              font: "bold 2.7cqw/2 monospace",
              color: "#2d2525",
            }}
          >
            {color.toUpperCase()}
          </span>
        </span>
      ))}
    </button>
  );
}
