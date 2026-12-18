// Keep redirects and OAuth callback URLs on the same trusted production host.
export const siteHost = "arabcode.bmg-inc.web.id";
export const siteOrigin = "https://" + siteHost;

// A different site from the authenticated application, even at the cookie level.
export const runnerOrigin = "https://arab-code-beta.vercel.app";
export const runnerPath = "/preview-runner";
