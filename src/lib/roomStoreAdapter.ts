/**
 * Multi-Instance Room Store Adapter
 * Synchronizes in-memory `globalThis` game room stores with Upstash Redis REST API
 * when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured,
 * while preserving 100% synchronous zero-latency local access.
 */

export async function replicateRoomStateToCluster(
  namespace: "tug" | "racing" | "puffy",
  roomPin: string,
  state: unknown,
  ttlSeconds = 7200
): Promise<void> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken || !roomPin) return;

  try {
    const key = `classplus:room:${namespace}:${roomPin.trim()}`;
    await fetch(`${redisUrl.replace(/\/$/, "")}/set/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        value: JSON.stringify(state),
        EX: ttlSeconds,
      }),
    });
  } catch {
    /* non-blocking replication fallback */
  }
}

export async function fetchRoomStateFromCluster<T>(
  namespace: "tug" | "racing" | "puffy",
  roomPin: string
): Promise<T | null> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken || !roomPin) return null;

  try {
    const key = `classplus:room:${namespace}:${roomPin.trim()}`;
    const res = await fetch(`${redisUrl.replace(/\/$/, "")}/get/${encodeURIComponent(key)}`, {
      headers: {
        Authorization: `Bearer ${redisToken}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.result) return null;
    const parsed = typeof data.result === "string" ? JSON.parse(data.result) : data.result;
    return (parsed?.value ? JSON.parse(parsed.value) : parsed) as T;
  } catch {
    return null;
  }
}
