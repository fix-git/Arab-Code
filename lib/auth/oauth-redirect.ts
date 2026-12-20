// Adapter for the two redirect builders in @node-oauth/oauth2-server 5.3.1.
// They add fields to .query and clear .search. Keep the registered query on
// the URL itself, including repeated keys, and add only the response fields.
type Redirect = { url: URL; query: Record<string, string>; search?: null };

export function parse(value: string): Redirect {
  return { url: new URL(value), query: Object.create(null) };
}

export function format({ url, query }: Redirect): string {
  const result = new URL(url);
  for (const field of ["code", "state", "error", "error_description"]) {
    if (Object.hasOwn(query, field)) result.searchParams.set(field, query[field]);
  }
  return result.href;
}
