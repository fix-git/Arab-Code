import { readFileSync } from "node:fs";
import { join } from "node:path";
import Home from "./Home";

export default function Page() {
  // Ship each live example's actual source along with the static page.
  const sources = ["Dunes.tsx", "Orbit.html", "Timer.tsx", "Palette.tsx"].map(
    (file) =>
      readFileSync(join(process.cwd(), "app", "examples", file), "utf8"),
  );
  return <Home sources={sources} />;
}
