export type ProfileLinks = {
  sites: { label: string; url: string }[];
  social: string[];
};
export const siteLimit = 12,
  socialLimit = 4,
  maxURL = 1024,
  maxLabel = 48;
const unsafe = /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/;

export function webURL(raw: unknown) {
  if (typeof raw !== "string" || raw.length > maxURL || unsafe.test(raw))
    return null;
  const value = raw.trim();
  if (!value || /[\s\\]/.test(value)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
    if (
      !["https:", "http:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      !u.hostname.includes(".") ||
      u.href.length > maxURL
    )
      return null;
    return u;
  } catch {
    return null;
  }
}

export function normalizeLinks(input: unknown): ProfileLinks {
  if (
    !input ||
    typeof input !== "object" ||
    !("sites" in input) ||
    !("social" in input)
  )
    throw new RangeError();
  const { sites, social } = input;
  if (
    !Array.isArray(sites) ||
    sites.length > siteLimit ||
    !Array.isArray(social) ||
    social.length > socialLimit
  )
    throw new RangeError();
  function href(value: unknown) {
    const url = webURL(value);
    if (!url) throw new RangeError();
    return url.href;
  }
  return {
    sites: sites.map((site) => {
      if (
        typeof site?.label !== "string" ||
        !site.label.trim() ||
        site.label.length > maxLabel ||
        unsafe.test(site.label)
      )
        throw new RangeError();
      return { label: site.label.trim(), url: href(site.url) };
    }),
    social: social.map(href),
  };
}
