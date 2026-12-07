// app\api\registrations\verify\route.ts
import { NextRequest, NextResponse } from "next/server";
import {
    createCipheriv,
    createDecipheriv,
    createHash,
    randomBytes,
} from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { sendEmail } from "@/lib/email/mailer";
import {
    createRegistrationEmail,
    createAdminRegistrationBatchEmail,
} from "@/lib/email/registration-templates";
import { generateVisitorQrCode } from "@/lib/qr/visitor-ticket";
import { getRegistrationEmailTheme } from "@/lib/data/theme";
import type { ThemeSettings } from "@/types/theme";
import type { Locale } from "@/lib/i18n/config";

// ============================================
// Constants
// ============================================

const VERIFICATIONS_COLLECTION = "registration_email_verifications";
const REGISTRATIONS_COLLECTION = "exhibition_registrations";
const TICKETS_COLLECTION = "visitor_tickets";
const OUTBOX_COLLECTION = "email_outbox";

const ADMIN_BATCH_STATE_COLLECTION = "admin_notification_batches";
const ADMIN_BATCH_STATE_ID = "state";

const ADMIN_BATCH_SIZE = 100;

// ============================================
// Types
// ============================================

type VerificationResult =
    | {
        status: "success";
        registrationId: string;
        adminBatchId?: string;
    }
    | {
        status: "already_confirmed";
        registrationId: string;
    }
    | {
        status: "already_processed";
        registrationId?: string;
    }
    | { status: "expired" }
    | { status: "invalid" };

type RegistrationEmailDetails = {
    registrationId: string;
    registrationType: "visitor" | "exhibitor";
    locale: Locale;
    theme?: ThemeSettings;
    data: Record<string, unknown>;
    exhibition: {
        title: unknown;
        start_date: unknown;
        end_date: unknown;
        location: unknown;
    };
};

// ============================================
// HTML Helpers
// ============================================

function escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, (character) => {
        const entities: Record<string, string> = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
        };

        return entities[character];
    });
}

// ============================================
// Verification Page
// ============================================

function verificationPage(
    title: string,
    message: string,
    success: boolean,
    token?: string,
) {
    const color = success ? "#16834a" : "#c0392b";

    const confirmButton = token
        ? `
            <form method="POST" action="/api/registrations/verify"
                onsubmit='
                    const button = this.querySelector("button");

                    if (!button || button.disabled) {
                        return false;
                    }

                    button.disabled = true;
                    button.setAttribute("aria-busy", "true");
                    button.textContent = "جاري تأكيد البريد الإلكتروني...";
                    button.style.opacity = "0.6";
                    button.style.cursor = "not-allowed";

                    return true;
                '
            >
                <input
                    type="hidden"
                    name="token"
                    value="${escapeHtml(token)}"
                />

                <button
                    type="submit"
                    style="background:#1677b8;color:#fff;border:0;padding:14px 28px;border-radius:6px;font-size:16px;cursor:pointer"
                >
                    تأكيد البريد الإلكتروني
                </button>
            </form>
        `
        : "";

    return new NextResponse(
        `<!DOCTYPE html>
        <html lang="ar" dir="rtl">
            <head>
                <meta charset="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <meta name="robots" content="noindex,nofollow" />

                <title>${escapeHtml(title)} | Event Maker</title>
            </head>

            <body style="margin:0;background:#f5f7fa;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;box-sizing:border-box">

                <main style="background:#fff;max-width:480px;width:100%;padding:40px 28px;border-radius:12px;text-align:center;box-shadow:0 5px 25px rgba(0,0,0,.07)">

                    <h1 style="color:${color};font-size:25px">
                        ${escapeHtml(title)}
                    </h1>

                    <p style="color:#555;line-height:1.9">
                        ${escapeHtml(message)}
                    </p>

                    ${confirmButton}

                    <p style="margin-top:30px;color:#777;font-size:14px">
                        Event Maker
                    </p>

                </main>
            </body>
        </html>`,
        {
            status: 200,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "X-Robots-Tag": "noindex, nofollow",
            },
        },
    );
}

// ============================================
// Ticket Encryption
// ============================================

/**
 * تشفير رمز التذكرة باستخدام AES-256-GCM.
 *
 * TICKET_ENCRYPTION_KEY:
 * 64 hexadecimal characters = 32 bytes.
 */
function encryptTicketToken(token: string): string {
    const secret = process.env.TICKET_ENCRYPTION_KEY;

    if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
        throw new Error(
            "TICKET_ENCRYPTION_KEY must be a 64-character hexadecimal key.",
        );
    }

    const key = Buffer.from(secret, "hex");
    const iv = randomBytes(12);

    const cipher = createCipheriv("aes-256-gcm", key, iv);

    const encrypted = Buffer.concat([
        cipher.update(token, "utf8"),
        cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
        iv.toString("hex"),
        authTag.toString("hex"),
        encrypted.toString("hex"),
    ].join(":");
}

/**
 * فك تشفير رمز التذكرة.
 */
function decryptTicketToken(encryptedToken: string): string {
    const secret = process.env.TICKET_ENCRYPTION_KEY;

    if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
        throw new Error(
            "TICKET_ENCRYPTION_KEY must be a 64-character hexadecimal key.",
        );
    }

    const parts = encryptedToken.split(":");

    if (parts.length !== 3) {
        throw new Error("Invalid encrypted ticket token.");
    }

    const [ivHex, authTagHex, encryptedHex] = parts;

    const key = Buffer.from(secret, "hex");
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const encrypted = Buffer.from(encryptedHex, "hex");

    const decipher = createDecipheriv("aes-256-gcm", key, iv);

    decipher.setAuthTag(authTag);

    return Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
    ]).toString("utf8");
}

/**
 * إنشاء Hash لرمز التذكرة.
 */
function hashToken(token: string) {
    return createHash("sha256")
        .update(token.toLowerCase())
        .digest("hex");
}

// ============================================
// Registration Email Details
// ============================================

function getRegistrationEmailDetails(
    registrationId: string,
    registrationData: FirebaseFirestore.DocumentData,
): RegistrationEmailDetails {
    const registrationType = registrationData.registrationType;

    if (
        registrationType !== "visitor" &&
        registrationType !== "exhibitor"
    ) {
        throw new Error("Invalid registration type.");
    }

    return {
        registrationId,
        registrationType,
        locale: registrationData.locale === "en" ? "en" : "ar",
        data: registrationData.data ?? {},
        exhibition: {
            title: registrationData.exhibition?.title ?? {},
            start_date: registrationData.exhibition?.start_date ?? "",
            end_date: registrationData.exhibition?.end_date ?? "",
            location: registrationData.exhibition?.location ?? null,
        },
    };
}

// ============================================
// Verify Registration Token
// ============================================

async function verifyToken(
    token: string,
): Promise<VerificationResult> {
    const verificationTokenHash = hashToken(token);

    const verificationRef = adminDb
        .collection(VERIFICATIONS_COLLECTION)
        .doc(verificationTokenHash);

    const batchStateRef = adminDb
        .collection(ADMIN_BATCH_STATE_COLLECTION)
        .doc(ADMIN_BATCH_STATE_ID);

    return adminDb.runTransaction(async (transaction) => {
        // ------------------------------------
        // 1. Read verification document
        // ------------------------------------

        const verificationDoc = await transaction.get(
            verificationRef,
        );

        if (!verificationDoc.exists) {
            return { status: "invalid" };
        }

        const verificationData = verificationDoc.data();

        if (!verificationData) {
            return { status: "invalid" };
        }

        const registrationId = verificationData.registrationId;

        if (
            typeof registrationId !== "string" ||
            !registrationId
        ) {
            return { status: "invalid" };
        }

        // ------------------------------------
        // 2. Read registration
        // ------------------------------------

        const registrationRef = adminDb
            .collection(REGISTRATIONS_COLLECTION)
            .doc(registrationId);

        const registrationDoc = await transaction.get(
            registrationRef,
        );

        if (!registrationDoc.exists) {
            return { status: "invalid" };
        }

        const registrationData = registrationDoc.data();

        if (!registrationData) {
            return { status: "invalid" };
        }

        // ------------------------------------
        // 3. Check duplicate verification
        // ------------------------------------

        if (
            verificationData.usedAt ||
            registrationData.status === "confirmed"
        ) {
            return {
                status: "already_confirmed",
                registrationId,
            };
        }

        // ------------------------------------
        // 4. Check expiration
        // ------------------------------------

        const expiresAt = verificationData.expiresAt;

        if (
            !expiresAt ||
            typeof expiresAt.toMillis !== "function" ||
            expiresAt.toMillis() <= Date.now()
        ) {
            return { status: "expired" };
        }

        // ------------------------------------
        // 5. Check registration status
        // ------------------------------------

        if (registrationData.status !== "pending_verification") {
            return {
                status: "already_processed",
                registrationId,
            };
        }

        // ------------------------------------
        // 6. Check registration type
        // ------------------------------------

        const registrationType = registrationData.registrationType;

        if (
            registrationType !== "visitor" &&
            registrationType !== "exhibitor"
        ) {
            return { status: "invalid" };
        }

        // ------------------------------------
        // 7. Read registrant confirmation job
        // ------------------------------------

        const registrantJobRef = adminDb
            .collection(OUTBOX_COLLECTION)
            .doc(`${registrationId}_registrant_confirmation`);

        const registrantJobDoc = await transaction.get(
            registrantJobRef,
        );

        // ------------------------------------
        // 8. Read visitor ticket
        // ------------------------------------

        const ticketRef = adminDb
            .collection(TICKETS_COLLECTION)
            .doc(registrationId);

        const ticketDoc =
            registrationType === "visitor"
                ? await transaction.get(ticketRef)
                : null;

        // ------------------------------------
        // 9. Read admin batch state
        // ------------------------------------

        const batchStateDoc = await transaction.get(
            batchStateRef,
        );

        const batchStateData = batchStateDoc.data();

        const currentRegistrationIds: string[] =
            Array.isArray(batchStateData?.registrationIds)
                ? batchStateData.registrationIds.filter(
                    (id: unknown): id is string =>
                        typeof id === "string",
                )
                : [];

        const currentBatchNumber =
            typeof batchStateData?.batchNumber === "number"
                ? batchStateData.batchNumber
                : 0;

        // ------------------------------------
        // 10. Prepare visitor ticket
        // ------------------------------------

        let encryptedTicketToken: string | null = null;
        let ticketTokenHash: string | null = null;

        if (registrationType === "visitor") {
            if (ticketDoc?.exists) {
                // التذكرة موجودة بالفعل.
                // نتحقق منها ولا ننشئ تذكرة أخرى.

                const existingTicket = ticketDoc.data();

                if (
                    !existingTicket ||
                    existingTicket.registrationType !== "visitor" ||
                    existingTicket.registrationId !== registrationId ||
                    existingTicket.status !== "valid" ||
                    typeof existingTicket.encryptedToken !== "string" ||
                    typeof existingTicket.tokenHash !== "string"
                ) {
                    throw new Error(
                        "Existing visitor ticket is invalid.",
                    );
                }
            } else {
                // --------------------------------
                // إنشاء تذكرة جديدة للزائر
                // --------------------------------

                const newTicketToken = randomBytes(32).toString("hex");

                encryptedTicketToken = encryptTicketToken(
                    newTicketToken,
                );

                ticketTokenHash = hashToken(newTicketToken);
            }
        }

        // ------------------------------------
        // 11. Validate recipient email
        // ------------------------------------

        const recipientEmail = registrationData.data?.email;

        if (
            typeof recipientEmail !== "string" ||
            !recipientEmail.trim()
        ) {
            throw new Error("Registration email is missing.");
        }

        // ------------------------------------
        // 12. Prepare admin notification batch
        // ------------------------------------

        const updatedRegistrationIds = [
            ...currentRegistrationIds,
            registrationId,
        ];

        const shouldCreateAdminBatch =
            updatedRegistrationIds.length >= ADMIN_BATCH_SIZE;

        let adminBatchId: string | undefined;

        if (shouldCreateAdminBatch) {
            const nextBatchNumber = currentBatchNumber + 1;

            adminBatchId = `admin_batch_${String(nextBatchNumber).padStart(6, "0")}`;
        }

        // ------------------------------------
        // 13. Determine registrant email status
        // ------------------------------------

        const registrantJobStatus =
            registrantJobDoc.data()?.status;

        const registrantEmailStatus =
            registrantJobStatus === "sent"
                ? "sent"
                : registrantJobStatus === "needs_review"
                    ? "needs_review"
                    : "queued";

        // ====================================
        // START TRANSACTION WRITES
        // ====================================

        // ------------------------------------
        // 14. Confirm registration
        // ------------------------------------

        transaction.update(registrationRef, {
            status: "confirmed",
            emailVerified: true,
            emailVerifiedAt: FieldValue.serverTimestamp(),
            registrantEmailStatus,
            adminEmailStatus: "queued",
            updatedAt: FieldValue.serverTimestamp(),
        });

        // ------------------------------------
        // 15. Consume verification token
        // ------------------------------------

        transaction.update(verificationRef, {
            usedAt: FieldValue.serverTimestamp(),
        });

        // ------------------------------------
        // 16. Create visitor ticket
        // ------------------------------------

        if (
            registrationType === "visitor" &&
            !ticketDoc?.exists &&
            encryptedTicketToken &&
            ticketTokenHash
        ) {
            transaction.set(ticketRef, {
                registrationId,
                registrationType: "visitor",

                exhibitionId:
                    registrationData.exhibition?.id ?? null,

                tokenHash: ticketTokenHash,
                encryptedToken: encryptedTicketToken,

                status: "valid",
                checkedIn: false,

                createdAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            });
        }

        // ------------------------------------
        // 17. Create registrant confirmation job
        // ------------------------------------

        if (!registrantJobDoc.exists) {
            transaction.set(registrantJobRef, {
                registrationId,
                type: "registrant_confirmation",
                recipient: recipientEmail.trim(),

                status: "pending",
                attempts: 0,

                createdAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            });
        }

        // ------------------------------------
        // 18. Update admin batch
        // ------------------------------------

        if (shouldCreateAdminBatch && adminBatchId) {
            const adminBatchRef = adminDb
                .collection(OUTBOX_COLLECTION)
                .doc(adminBatchId);

            transaction.set(adminBatchRef, {
                type: "admin_registration_batch",

                registrationIds: updatedRegistrationIds,

                recipient:
                    process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ?? "",

                status: "pending",
                attempts: 0,

                registrationCount: updatedRegistrationIds.length,
                batchNumber: currentBatchNumber + 1,

                createdAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            });

            // بدء مجموعة جديدة.
            transaction.set(batchStateRef, {
                registrationIds: [],
                batchNumber: currentBatchNumber + 1,
                updatedAt: FieldValue.serverTimestamp(),
            });
        } else {
            transaction.set(
                batchStateRef,
                {
                    registrationIds: updatedRegistrationIds,
                    batchNumber: currentBatchNumber,
                    updatedAt: FieldValue.serverTimestamp(),
                },
                { merge: true },
            );
        }

        // ------------------------------------
        // 19. Return result
        // ------------------------------------

        return {
            status: "success",
            registrationId,
            adminBatchId,
        };
    });
}

// ============================================
// Process Registrant Confirmation Email
// ============================================

async function processRegistrantConfirmation(
    registrationId: string,
) {
    const jobId = `${registrationId}_registrant_confirmation`;

    const jobRef = adminDb
        .collection(OUTBOX_COLLECTION)
        .doc(jobId);

    const registrationRef = adminDb
        .collection(REGISTRATIONS_COLLECTION)
        .doc(registrationId);

    // ------------------------------------
    // 1. Claim job
    // ------------------------------------

    const claimed = await adminDb.runTransaction(
        async (transaction) => {
            const jobDoc = await transaction.get(jobRef);

            if (!jobDoc.exists) {
                return false;
            }

            const jobData = jobDoc.data();

            if (
                !jobData ||
                jobData.status !== "pending"
            ) {
                return false;
            }

            transaction.update(jobRef, {
                status: "sending",
                attempts: FieldValue.increment(1),
                startedAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            });

            return true;
        },
    );

    if (!claimed) {
        return;
    }

    try {
        // --------------------------------
        // 2. Read job and registration
        // --------------------------------

        const [jobDoc, registrationDoc] = await Promise.all([
            jobRef.get(),
            registrationRef.get(),
        ]);

        const jobData = jobDoc.data();
        const registrationData = registrationDoc.data();

        if (!jobData || !registrationData) {
            throw new Error(
                "Outbox job or registration not found.",
            );
        }

        // --------------------------------
        // 3. Validate recipient
        // --------------------------------

        const recipient = jobData.recipient;

        if (
            typeof recipient !== "string" ||
            !recipient.trim()
        ) {
            throw new Error("Email recipient is missing.");
        }

        // --------------------------------
        // 4. Prepare email details
        // --------------------------------

        const details = getRegistrationEmailDetails(
            registrationId,
            registrationData,
        );

        details.theme = await getRegistrationEmailTheme(
            typeof registrationData.exhibition?.id === "string"
                ? registrationData.exhibition.id
                : "",
        );

        const email = createRegistrationEmail(details);

        // --------------------------------
        // 5. Prepare attachments
        // --------------------------------

        const attachments: Array<{
            filename: string;
            content: Buffer;
            contentType: string;
            cid?: string;
        }> = [];

        // --------------------------------
        // 6. Generate visitor QR attachment
        // --------------------------------

        if (details.registrationType === "visitor") {
            const ticketDoc = await adminDb
                .collection(TICKETS_COLLECTION)
                .doc(registrationId)
                .get();

            const ticketData = ticketDoc.data();

            if (
                !ticketDoc.exists ||
                !ticketData ||
                ticketData.registrationType !== "visitor" ||
                ticketData.status !== "valid" ||
                ticketData.registrationId !== registrationId ||
                typeof ticketData.encryptedToken !== "string" ||
                typeof ticketData.tokenHash !== "string"
            ) {
                throw new Error(
                    "Invalid or missing visitor ticket.",
                );
            }

            // فك تشفير رمز التذكرة.
            const ticketToken = decryptTicketToken(
                ticketData.encryptedToken,
            );

            // التحقق من الرمز.
            if (
                !/^[a-f0-9]{64}$/i.test(ticketToken) ||
                hashToken(ticketToken) !== ticketData.tokenHash
            ) {
                throw new Error(
                    "Visitor ticket token validation failed.",
                );
            }

            // إنشاء صورة QR.
            const qrBuffer = await generateVisitorQrCode(
                ticketToken,
            );

            attachments.push({
                filename: "event-maker-visitor-ticket.png",
                content: qrBuffer,
                contentType: "image/png",
                cid: "event-ticket",
            });
        }

        // --------------------------------
        // 7. Send confirmation email
        // --------------------------------

        await sendEmail({
            to: recipient.trim(),
            subject: email.subject,
            html: email.html,
            text: email.text,

            ...(attachments.length > 0
                ? { attachments }
                : {}),
        });

        // --------------------------------
        // 8. Mark email job as sent
        // --------------------------------

        try {
            await jobRef.update({
                status: "sent",
                sentAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
                lastError: FieldValue.delete(),
            });
        } catch (error) {
            console.error(
                `Failed to update registrant email job after successful delivery (${jobId}):`,
                error,
            );

            // SMTP أكد نجاح الإرسال.
            // لا نغيّر حالة المهمة إلى needs_review
            // ولا نحاول إرسالها تلقائيًا مرة أخرى.

            return;
        }

        // --------------------------------
        // 9. Update registration email status
        // --------------------------------

        try {
            await registrationRef.update({
                registrantEmailStatus: "sent",
                updatedAt: FieldValue.serverTimestamp(),
            });
        } catch (error) {
            console.error(
                `Failed to update registration email status (${registrationId}):`,
                error,
            );
        }
    } catch (error) {
        console.error(
            `Registrant confirmation error (${jobId}):`,
            error,
        );

        const errorMessage =
            error instanceof Error
                ? error.message.slice(0, 500)
                : "Unknown email delivery error.";

        // لا نعيد الإرسال تلقائيًا عند وجود خطأ غير محسوم.
        try {
            await jobRef.update({
                status: "needs_review",
                lastError: errorMessage,
                failedAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            });
        } catch (updateError) {
            console.error(
                `Failed to update registrant email job status (${jobId}):`,
                updateError,
            );
        }

        try {
            await registrationRef.update({
                registrantEmailStatus: "needs_review",
                updatedAt: FieldValue.serverTimestamp(),
            });
        } catch (updateError) {
            console.error(
                `Failed to update registration email status (${registrationId}):`,
                updateError,
            );
        }
    }
}

// ============================================
// Process Admin Registration Batch
// ============================================

async function processAdminBatchJob(batchId: string) {
    const jobRef = adminDb
        .collection(OUTBOX_COLLECTION)
        .doc(batchId);

    // ------------------------------------
    // 1. Claim admin batch job
    // ------------------------------------

    const claimed = await adminDb.runTransaction(
        async (transaction) => {
            const jobDoc = await transaction.get(jobRef);

            if (!jobDoc.exists) {
                return false;
            }

            const jobData = jobDoc.data();

            if (
                !jobData ||
                jobData.status !== "pending" ||
                jobData.type !== "admin_registration_batch"
            ) {
                return false;
            }

            transaction.update(jobRef, {
                status: "sending",
                attempts: FieldValue.increment(1),
                startedAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            });

            return true;
        },
    );

    if (!claimed) {
        return;
    }

    try {
        // --------------------------------
        // 2. Read batch job
        // --------------------------------

        const jobDoc = await jobRef.get();
        const jobData = jobDoc.data();

        if (!jobData) {
            throw new Error(
                "Admin batch job was not found.",
            );
        }

        // --------------------------------
        // 3. Validate registration IDs
        // --------------------------------

        const registrationIds: string[] =
            Array.isArray(jobData.registrationIds)
                ? jobData.registrationIds.filter(
                    (id: unknown): id is string =>
                        typeof id === "string",
                )
                : [];

        if (registrationIds.length !== ADMIN_BATCH_SIZE) {
            throw new Error(
                `Invalid admin batch size: expected ${ADMIN_BATCH_SIZE}, received ${registrationIds.length}.`,
            );
        }

        // --------------------------------
        // 4. Get recipient
        // --------------------------------

        const recipient =
            typeof jobData.recipient === "string" &&
                jobData.recipient.trim()
                ? jobData.recipient.trim()
                : process.env.ADMIN_NOTIFICATION_EMAIL?.trim();

        if (!recipient) {
            throw new Error(
                "ADMIN_NOTIFICATION_EMAIL is missing.",
            );
        }

        // --------------------------------
        // 5. Fetch registrations
        // --------------------------------

        const registrationDocs = await Promise.all(
            registrationIds.map((registrationId) =>
                adminDb
                    .collection(REGISTRATIONS_COLLECTION)
                    .doc(registrationId)
                    .get(),
            ),
        );

        const registrations: RegistrationEmailDetails[] =
            registrationDocs.map((registrationDoc, index) => {
                if (!registrationDoc.exists) {
                    throw new Error(
                        `Registration ${registrationIds[index]} was not found.`,
                    );
                }

                const registrationData = registrationDoc.data();

                if (!registrationData) {
                    throw new Error(
                        `Registration ${registrationIds[index]} has no data.`,
                    );
                }

                return getRegistrationEmailDetails(
                    registrationIds[index],
                    registrationData,
                );
            });

        // --------------------------------
        // 6. Build admin email
        // --------------------------------

        const email = createAdminRegistrationBatchEmail(
            registrations,
        );

        // --------------------------------
        // 7. Send admin email
        // --------------------------------

        await sendEmail({
            to: recipient,
            subject: email.subject,
            html: email.html,
            text: email.text,
        });

        // --------------------------------
        // 8. Mark batch as sent
        // --------------------------------

        await jobRef.update({
            status: "sent",
            sentAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            lastError: FieldValue.delete(),
        });

        // --------------------------------
        // 9. Update registration statuses
        // --------------------------------

        await Promise.all(
            registrationIds.map((registrationId) =>
                adminDb
                    .collection(REGISTRATIONS_COLLECTION)
                    .doc(registrationId)
                    .update({
                        adminEmailStatus: "sent",
                        adminEmailBatchId: batchId,
                        updatedAt: FieldValue.serverTimestamp(),
                    }),
            ),
        );
    } catch (error) {
        console.error(
            `Admin batch email error (${batchId}):`,
            error,
        );

        const errorMessage =
            error instanceof Error
                ? error.message.slice(0, 500)
                : "Unknown admin batch delivery error.";

        // --------------------------------
        // 10. Mark batch for review
        // --------------------------------

        try {
            await jobRef.update({
                status: "needs_review",
                lastError: errorMessage,
                failedAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            });
        } catch (updateError) {
            console.error(
                `Failed to update admin batch job (${batchId}):`,
                updateError,
            );
        }

        // --------------------------------
        // 11. Update related registrations
        // --------------------------------

        try {
            const jobDoc = await jobRef.get();
            const jobData = jobDoc.data();

            const registrationIds: string[] =
                Array.isArray(jobData?.registrationIds)
                    ? jobData.registrationIds.filter(
                        (id: unknown): id is string =>
                            typeof id === "string",
                    )
                    : [];

            await Promise.all(
                registrationIds.map((registrationId) =>
                    adminDb
                        .collection(REGISTRATIONS_COLLECTION)
                        .doc(registrationId)
                        .update({
                            adminEmailStatus: "needs_review",
                            adminEmailBatchId: batchId,
                            updatedAt: FieldValue.serverTimestamp(),
                        }),
                ),
            );
        } catch (updateError) {
            console.error(
                `Failed to update registrations for admin batch (${batchId}):`,
                updateError,
            );
        }
    }
}

// ============================================
// GET - Display Verification Page
// ============================================

export async function GET(request: NextRequest) {
    const token = request.nextUrl.searchParams.get("token");

    if (
        !token ||
        !/^[a-f0-9]{64}$/i.test(token)
    ) {
        return verificationPage(
            "رابط غير صالح",
            "رابط التحقق غير صحيح أو غير مكتمل.",
            false,
        );
    }

    return verificationPage(
        "تأكيد البريد الإلكتروني",
        "اضغط على الزر أدناه لتأكيد ملكيتك للبريد الإلكتروني وإكمال التسجيل.",
        true,
        token,
    );
}

// ============================================
// POST - Confirm Email Verification
// ============================================

export async function POST(request: NextRequest) {
    try {
        // --------------------------------
        // 1. Read form data
        // --------------------------------

        const formData = await request.formData();
        const token = formData.get("token");

        if (
            typeof token !== "string" ||
            !/^[a-f0-9]{64}$/i.test(token)
        ) {
            return verificationPage(
                "رابط غير صالح",
                "رابط التحقق غير صحيح أو غير مكتمل.",
                false,
            );
        }

        // --------------------------------
        // 2. Verify token and registration
        // --------------------------------

        const result = await verifyToken(token);

        // --------------------------------
        // 3. Handle successful verification
        // --------------------------------

        if (
            result.status === "success" ||
            result.status === "already_confirmed"
        ) {
            const tasks: Promise<void>[] = [
                processRegistrantConfirmation(
                    result.registrationId,
                ),
            ];

            // إرسال تقرير الإدارة فقط
            // عند إنشاء مجموعة جديدة.

            if (
                result.status === "success" &&
                result.adminBatchId
            ) {
                tasks.push(
                    processAdminBatchJob(result.adminBatchId),
                );
            }

            await Promise.all(tasks);

            return verificationPage(
                "تم تأكيد بريدك الإلكتروني بنجاح",

                result.status === "already_confirmed"
                    ? "تم تأكيد بريدك الإلكتروني وتسجيلك بالفعل. لا تحتاج إلى اتخاذ أي إجراء إضافي، وشكرًا لانضمامك إلينا!"
                    : "شكرًا لك! تم التحقق من بريدك الإلكتروني وتأكيد تسجيلك. إذا لم تصلك رسالة التأكيد، فقد تكون قيد المعالجة.",

                true,
            );
        }

        // --------------------------------
        // 4. Already processed
        // --------------------------------

        if (result.status === "already_processed") {
            return verificationPage(
                "تمت معالجة هذا التسجيل",
                "تم استخدام رابط التحقق من قبل أو تمت معالجة التسجيل بالفعل.",
                false,
            );
        }

        // --------------------------------
        // 5. Expired token
        // --------------------------------

        if (result.status === "expired") {
            return verificationPage(
                "انتهت صلاحية الرابط",
                "انتهت صلاحية رابط التحقق. يرجى طلب رابط تحقق جديد.",
                false,
            );
        }

        // --------------------------------
        // 6. Invalid token
        // --------------------------------

        return verificationPage(
            "رابط التحقق غير صالح",
            "تعذر التحقق من هذا الرابط. تأكد من استخدام الرابط الصحيح.",
            false,
        );
    } catch (error) {
        console.error(
            "Email verification error:",
            error,
        );

        return verificationPage(
            "حدث خطأ",
            "تم استلام طلبك، لكن حدث خطأ أثناء إكمال العملية. حاول مرة أخرى لاحقًا.",
            false,
        );
    }
}
