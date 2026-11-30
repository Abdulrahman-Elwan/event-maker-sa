// lib\security\chatRateLimit.ts

import { isIP } from "node:net";

import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

let ratelimiter: Ratelimit | null = null;

function getRateLimiter(): Ratelimit {
    if (ratelimiter) {
        return ratelimiter;
    }

    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!url || !token) {
        throw new Error("Upstash Redis environment variables are missing.");
    }

    const redis = new Redis({
        url,
        token,
    });

    ratelimiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(15, "1 m"),
        prefix: "event-maker:chat",
        analytics: false,
    });

    return ratelimiter;
}

function getClientIp(request: Request): string {
    const headers = request.headers;

    const isVercel =
        headers.has("x-vercel-id") ||
        headers.has("x-vercel-deployment-url");

    let rawIp: string | null = null;

    if (isVercel) {
        // Vercel: use its platform-provided client IP.
        const forwarded =
            headers.get("x-vercel-forwarded-for") ||
            headers.get("x-forwarded-for");

        rawIp =
            forwarded?.split(",")[0]?.trim() ||
            headers.get("x-real-ip")?.trim() ||
            null;
    } else {
        // Hostinger CDN: prefer X-Real-IP.
        // Otherwise, use the last X-Forwarded-For entry.
        rawIp =
            headers.get("x-real-ip")?.trim() ||
            headers.get("x-forwarded-for")
                ?.split(",")
                .at(-1)
                ?.trim() ||
            null;
    }

    // Local development fallback only.
    if (!rawIp && process.env.NODE_ENV === "development") {
        return "127.0.0.1";
    }

    if (!rawIp || isIP(rawIp) === 0) {
        throw new Error("Unable to determine a valid client IP address.");
    }

    return rawIp;
}

export async function checkChatRateLimit(request: Request) {
    const ip = getClientIp(request);
    const limiter = getRateLimiter();

    return limiter.limit(ip);
}
