import { readFileSync } from "node:fs";
import { join } from "node:path";
import Home from "../Home";
import { currentUser } from "../../lib/auth/session";
export default async function Page() {
  const sources = ["Dunes.tsx", "Orbit.html", "Timer.tsx", "Palette.tsx"].map(
    (file) =>
      readFileSync(join(process.cwd(), "app", "examples", file), "utf8"),
  );
  const user = await currentUser().catch(() => null);
  return <Home sources={sources} signedIn={!!user} />;
}
