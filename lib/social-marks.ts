import type { socialPaths } from "./social-paths";
const brands = [
  { id: "github", name: "GitHub", domains: ["github.com", "gist.github.com"] },
  { id: "gitlab", name: "GitLab", domains: ["gitlab.com"] },
  { id: "x", name: "X", domains: ["x.com", "twitter.com"] },
  { id: "linkedin", name: "LinkedIn", domains: ["linkedin.com", "lnkd.in"] },
  {
    id: "youtube",
    name: "YouTube",
    domains: ["youtube.com", "youtu.be", "youtube-nocookie.com"],
  },
  {
    id: "instagram",
    name: "Instagram",
    domains: ["instagram.com", "instagr.am"],
  },
  {
    id: "facebook",
    name: "Facebook",
    domains: ["facebook.com", "fb.com", "fb.me", "fb.watch"],
  },
  {
    id: "telegram",
    name: "Telegram",
    domains: ["t.me", "telegram.me", "telegram.org", "telegram.dog"],
  },
  { id: "twitch", name: "Twitch", domains: ["twitch.tv"] },
  { id: "tiktok", name: "TikTok", domains: ["tiktok.com"] },
  {
    id: "whatsapp",
    name: "WhatsApp",
    domains: ["whatsapp.com", "wa.me", "whatsapp.net"],
  },
  {
    id: "discord",
    name: "Discord",
    domains: ["discord.com", "discordapp.com", "discord.gg", "discordapp.net"],
  },
  { id: "dribbble", name: "Dribbble", domains: ["dribbble.com"] },
  { id: "threads", name: "Threads", domains: ["threads.com", "threads.net"] },
  { id: "bluesky", name: "Bluesky", domains: ["bsky.app", "bsky.social"] },
  { id: "codepen", name: "CodePen", domains: ["codepen.io", "cdpn.io"] },
  { id: "snapchat", name: "Snapchat", domains: ["snapchat.com", "snap.com"] },
  { id: "reddit", name: "Reddit", domains: ["reddit.com", "redd.it"] },
  { id: "pinterest", name: "Pinterest", domains: ["pinterest.com", "pin.it"] },
  { id: "behance", name: "Behance", domains: ["behance.net", "be.net"] },
  {
    id: "stackoverflow",
    name: "Stack Overflow",
    domains: ["stackoverflow.com"],
  },
  { id: "medium", name: "Medium", domains: ["medium.com"] },
  { id: "devdotto", name: "dev.to", domains: ["dev.to"] },
  {
    id: "hashnode",
    name: "Hashnode",
    domains: ["hashnode.com", "hashnode.dev"],
  },
  {
    id: "mastodon",
    name: "Mastodon",
    domains: ["mastodon.social", "mastodon.online"],
  },
  {
    id: "steam",
    name: "Steam",
    domains: ["steamcommunity.com", "steampowered.com"],
  },
  { id: "kick", name: "Kick", domains: ["kick.com"] },
  { id: "spotify", name: "Spotify", domains: ["spotify.com", "spotify.link"] },
  { id: "soundcloud", name: "SoundCloud", domains: ["soundcloud.com"] },
  { id: "messenger", name: "Messenger", domains: ["messenger.com", "m.me"] },
  { id: "linktree", name: "Linktree", domains: ["linktr.ee"] },
  { id: "patreon", name: "Patreon", domains: ["patreon.com"] },
  {
    id: "buymeacoffee",
    name: "Buy Me A Coffee",
    domains: ["buymeacoffee.com"],
  },
  { id: "kofi", name: "Ko-fi", domains: ["ko-fi.com"] },
  { id: "figma", name: "Figma", domains: ["figma.com"] },
  { id: "codesandbox", name: "CodeSandbox", domains: ["codesandbox.io"] },
  { id: "replit", name: "Replit", domains: ["replit.com", "repl.it"] },
  { id: "bitbucket", name: "Bitbucket", domains: ["bitbucket.org"] },
  { id: "hackerrank", name: "HackerRank", domains: ["hackerrank.com"] },
  { id: "leetcode", name: "LeetCode", domains: ["leetcode.com"] },
  { id: "codeforces", name: "Codeforces", domains: ["codeforces.com"] },
  { id: "huggingface", name: "Hugging Face", domains: ["huggingface.co"] },
  { id: "kaggle", name: "Kaggle", domains: ["kaggle.com"] },
  { id: "upwork", name: "Upwork", domains: ["upwork.com"] },
  { id: "fiverr", name: "Fiverr", domains: ["fiverr.com"] },
  { id: "vk", name: "VK", domains: ["vk.com", "vk.ru"] },
] satisfies { id: keyof typeof socialPaths; name: string; domains: string[] }[];

export function socialMark(hostname: string) {
  const host = hostname
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^www\./, "");
  const match = brands.find(({ domains }) =>
    domains.some((domain) => host === domain || host.endsWith("." + domain)),
  );
  return { name: match?.name ?? host, id: match?.id };
}
