// lib\qr\visitor-ticket.ts
import "server-only";

import QRCode from "qrcode";

export async function generateVisitorQrCode(
    ticketToken: string,
): Promise<Buffer> {
    if (!ticketToken || !/^[a-f0-9]{64}$/i.test(ticketToken)) {
        throw new Error("Invalid visitor ticket token.");
    }

    const siteUrl = (
        process.env.NEXT_PUBLIC_SITE_URL || "https://event-maker.sa"
    ).replace(/\/+$/, "");

    const ticketUrl = `${siteUrl}/scanner/${encodeURIComponent(ticketToken)}`;

    return QRCode.toBuffer(ticketUrl, {
        type: "png",
        errorCorrectionLevel: "H",
        width: 400,
        margin: 2,
        color: {
            dark: "#000000",
            light: "#FFFFFF",
        },
    });
}