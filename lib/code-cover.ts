const languages: [RegExp, string, string][] = [
  [/\b(type\s*script|tsx?|node\.ts)\b/i, "TS", "blue"],
  [/\b(java\s*script|jsx?|node\.js)\b/i, "JS", "gold"],
  [/\b(python|py)\b/i, "PY", "blue"],
  [/\bc\+\+|\bcpp\b/i, "C++", "blue"],
  [/\bc#|\bcsharp\b/i, "C#", "violet"],
  [/\brust\b/i, "RS", "orange"],
  [/\b(golang|go)\b/i, "GO", "teal"],
  [/\bjava\b/i, "JAVA", "orange"],
  [/\b(kotlin|kt)\b/i, "KT", "violet"],
  [/\bphp\b/i, "PHP", "violet"],
  [/\b(ruby|rb)\b/i, "RB", "orange"],
  [/\bswift\b/i, "SWIFT", "orange"],
  [/\b(lua|bash|shell|sh|sql)\b/i, "CLI", "teal"],
  [/\b(html5?|css3?)\b/i, "WEB", "orange"],
];
export function codeCover(tech: string) {
  const language = languages.find(([pattern]) => pattern.test(tech));
  return { label: language?.[1] ?? "</>", palette: language?.[2] ?? "neutral" };
}
