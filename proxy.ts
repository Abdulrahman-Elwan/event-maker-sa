// proxy.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Ignore Next.js internals and public files
    if (
        pathname.startsWith("/_next") ||
        pathname.startsWith("/api") ||
        pathname.includes(".")
    ) {
        return NextResponse.next();
    }

    let locale = "ar";

    // English URLs already match the [locale] route.
    if (pathname === "/en" || pathname.startsWith("/en/")) {
        locale = "en";
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-locale", locale);

    if (locale === "en") {
        return NextResponse.next({
            request: {
                headers: requestHeaders,
            },
        });
    }

    // Arabic is the default locale.
    // Rewrite public Arabic URLs internally to /ar/...
    const url = request.nextUrl.clone();

    if (pathname === "/") {
        url.pathname = "/ar";
    } else {
        url.pathname = `/ar${pathname}`;
    }

    return NextResponse.rewrite(url, {
        request: {
            headers: requestHeaders,
        },
    });
}

export const config = {
    matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};