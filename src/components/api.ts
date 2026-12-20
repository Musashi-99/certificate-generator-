export async function api<T = unknown>(
  url: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const isForm = options.body instanceof FormData;
  const response = await fetch(url, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers: { ...(isForm || options.body === undefined ? {} : { "content-type": "application/json" }), ...options.headers },
    body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
  }).catch(() => {
    throw new Error("Could not reach the server. Check your connection.");
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (response.status === 401 && !url.startsWith("/api/auth/")) window.location.href = "/login";
    throw new Error(data?.error?.message ?? "Something went wrong");
  }
  const type = response.headers.get("content-type") ?? "";
  return (type.includes("json") ? response.json() : response.blob()) as Promise<T>;
}
