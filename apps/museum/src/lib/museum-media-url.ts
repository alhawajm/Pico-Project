export function museumMediaUrl(value: string, mediaId: string, apiBaseUrl: string): string {
  try {
    const url = new URL(value);
    const upstream = new URL(apiBaseUrl);
    const pathname = `/v1/media/${encodeURIComponent(mediaId)}/download`;
    // Keep CDN URLs intact. Only proxy signed downloads belonging to our configured API.
    if (url.origin !== upstream.origin || url.pathname !== `${upstream.pathname.replace(/\/$/, "")}${pathname}`) return value;
    return `/api/archive${pathname}${url.search}`;
  } catch {
    return value;
  }
}
