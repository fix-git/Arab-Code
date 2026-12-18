import assert from "node:assert/strict";
import { socialMark } from "../lib/social-marks.ts";
import { socialPaths } from "../lib/social-paths.ts";
for (const path of Object.values(socialPaths))
  assert.match(path, /^[Mm][a-zA-Z0-9., +\-]+$/);
for (const [host, expected] of Object.entries({
  "WWW.TIKTOK.COM": "tiktok",
  "vm.tiktok.com": "tiktok",
  "wa.me": "whatsapp",
  "chat.whatsapp.com": "whatsapp",
  "t.me": "telegram",
  "discord.gg": "discord",
  "discord.com": "discord",
  "www.threads.net": "threads",
  "threads.com": "threads",
  "bsky.app": "bluesky",
  "youtu.be": "youtube",
  "m.youtube.com": "youtube",
  "twitter.com": "x",
  "x.com": "x",
  "www.linkedin.com": "linkedin",
  "www.instagram.com": "instagram",
  "mobile.facebook.com": "facebook",
  "github.com": "github",
  "gitlab.com": "gitlab",
  "codepen.io": "codepen",
  "www.snapchat.com": "snapchat",
})) {
  assert.equal(socialMark(host).id, expected);
  assert.ok(Object.hasOwn(socialPaths, expected));
}
for (const host of [
  "",
  "example.org",
  "notgithub.com",
  "x.com.example.org",
  "instagram.com.fake.net",
]) {
  assert.equal(socialMark(host).id, undefined);
}
console.log(
  "PASS social network host matching, aliases, lookalikes and local SVG paths",
);
