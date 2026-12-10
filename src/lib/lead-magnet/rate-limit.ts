const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_REQUESTS = 10;

const bucketMap = new Map<string, number[]>();

export function checkLeadCaptureRateLimit(
  key: string,
  nowMs = Date.now(),
  maxRequests = MAX_REQUESTS,
  windowMs = WINDOW_MS
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const cleanedKey = key || "unknown";
  const existing = bucketMap.get(cleanedKey) || [];
  const fresh = existing.filter((ts) => nowMs - ts < windowMs);

  if (fresh.length >= maxRequests) {
    const oldest = fresh[0] || nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((windowMs - (nowMs - oldest)) / 1000)
    );
    bucketMap.set(cleanedKey, fresh);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  fresh.push(nowMs);
  bucketMap.set(cleanedKey, fresh);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - fresh.length),
    retryAfterSeconds: 0,
  };
}

export function resetLeadCaptureRateLimitForTests(): void {
  bucketMap.clear();
}
