import { NextResponse } from "next/server";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "anonymous";
}

export function checkRateLimit(options: {
  key: string;
  maxRequests: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const windowStart = now - options.windowMs;
  const bucket = buckets.get(options.key) ?? { timestamps: [] };

  // Keep only timestamps inside the active sliding window
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (bucket.timestamps.length >= options.maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + options.windowMs - now) / 1000),
    );
    buckets.set(options.key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  buckets.set(options.key, bucket);

  // Prevent unbounded growth across many distinct IPs
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.timestamps.every((ts) => ts <= windowStart)) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, options.maxRequests - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function rateLimitErrorResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      error: `Rate limit reached. Please wait ${retryAfterSeconds}s before trying again.`,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}
