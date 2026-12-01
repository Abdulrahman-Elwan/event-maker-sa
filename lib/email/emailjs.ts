// lib\email\emailjs.ts
import "server-only";

import emailjs from "@emailjs/nodejs";
import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { Locale } from "@/lib/i18n/config";

const NOTIFICATIONS_COLLECTION = "admin_email_notifications";

type CommonNotification = {
    notificationId: string;
    name: string;
    email: string;
    phone: string;
    locale: Locale;
};

type VisitorNotification = CommonNotification & {
    type: "visitor";
    exhibitionName: string;
    exhibitionId: string;
    opportunityType: string;
    inquiries: string;
};

type ExhibitorNotification = CommonNotification & {
    type: "exhibitor";
    exhibitionName: string;
    exhibitionId: string;
    companyName: string;
    jobTitle: string;
    businessType: string;
    requiredSpace: string;
    inquiries: string;
};

type ContactNotification = {
    notificationId: string;
    type: "contact";
    locale: Locale;
    name: string;
    email: string;
    phone: string;
    brandName: string;
    message: string;
};

export type AdminNotificationInput =
    | VisitorNotification
    | ExhibitorNotification
    | ContactNotification;

function escapeHtml(value: string): string {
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

function getText(value: string | undefined): string {
    return value?.trim() || "—";
}

function getLabels(locale: Locale) {
    if (locale === "ar") {
        return {
            visitor: "حجز زائر جديد",
            exhibitor: "طلب حجز عارض جديد",
            contact: "رسالة تواصل جديدة",
            name: "اسم الشخص",
            email: "البريد الإلكتروني",
            phone: "رقم الجوال",
            exhibition: "المعرض",
            exhibitionId: "رقم المعرض",
            bookingType: "نوع الحجز",
            opportunity: "نوع الفرصة المطلوبة",
            inquiries: "الاستفسارات",
            company: "اسم الشركة",
            jobTitle: "المسمى الوظيفي",
            businessType: "نوع النشاط أو المنتج",
            requiredSpace: "المساحة المطلوبة",
            brand: "العلامة التجارية",
            message: "الرسالة",
            date: "تاريخ الاستلام",
            visitorType: "زائر",
            exhibitorType: "عارض",
            contactType: "تواصل عام",
        };
    }

    return {
        visitor: "New Visitor Registration",
        exhibitor: "New Exhibitor Registration",
        contact: "New Contact Message",
        name: "Full Name",
        email: "Email Address",
        phone: "Phone Number",
        exhibition: "Exhibition",
        exhibitionId: "Exhibition ID",
        bookingType: "Registration Type",
        opportunity: "Opportunity Type",
        inquiries: "Inquiries",
        company: "Company Name",
        jobTitle: "Job Title",
        businessType: "Business Type",
        requiredSpace: "Required Space",
        brand: "Brand Name",
        message: "Message",
        date: "Received At",
        visitorType: "Visitor",
        exhibitorType: "Exhibitor",
        contactType: "General Contact",
    };
}

function createEmailLayout(
    title: string,
    subtitle: string,
    rows: Array<{ label: string; value: string }>,
    locale: Locale,
) {
    const isArabic = locale === "ar";

    const rowsHtml = rows
        .map(
            ({ label, value }) => `
                <tr>
                    <td style="padding:12px;border-bottom:1px solid #e8e8e8;color:#666;width:36%;font-weight:bold">
                        ${escapeHtml(label)}
                    </td>
                    <td style="padding:12px;border-bottom:1px solid #e8e8e8;color:#222;word-break:break-word">
                        ${escapeHtml(getText(value))}
                    </td>
                </tr>
            `,
        )
        .join("");

    return `
        <div dir="${isArabic ? "rtl" : "ltr"}" style="margin:0;padding:30px 12px;background:#f4f5f7;font-family:Arial,Tahoma,sans-serif;color:#222">
            <div style="max-width:650px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e8e8e8">
                <div style="padding:25px 28px;background:#14202b;color:#ffffff">
                    <div style="font-size:13px;letter-spacing:2px;color:#d7b56d;font-weight:bold">
                        EVENT MAKER
                    </div>
                    <h2 style="margin:14px 0 6px;font-size:23px;color:#ffffff">
                        ${escapeHtml(title)}
                    </h2>
                    <p style="margin:0;color:#d9e0e6;font-size:14px">
                        ${escapeHtml(subtitle)}
                    </p>
                </div>

                <div style="padding:25px 28px">
                    <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.7">
                        <tbody>
                            ${rowsHtml}
                        </tbody>
                    </table>
                </div>

                <div style="padding:17px 28px;background:#f8f8f8;color:#888;font-size:12px;text-align:center">
                    Event Maker - Automated Notification
                </div>
            </div>
        </div>
    `;
}

function createVisitorEmail(input: VisitorNotification) {
    const labels = getLabels(input.locale);

    return createEmailLayout(
        labels.visitor,
        labels.visitorType,
        [
            { label: labels.name, value: input.name },
            { label: labels.bookingType, value: labels.visitorType },
            { label: labels.exhibition, value: input.exhibitionName },
            { label: labels.exhibitionId, value: input.exhibitionId },
            { label: labels.phone, value: input.phone },
            { label: labels.email, value: input.email },
            { label: labels.opportunity, value: input.opportunityType },
            { label: labels.inquiries, value: input.inquiries },
            {
                label: labels.date,
                value: new Date().toLocaleString(
                    input.locale === "ar" ? "ar-EG" : "en-US",
                    { dateStyle: "medium", timeStyle: "short" },
                ),
            },
        ],
        input.locale,
    );
}

function createExhibitorEmail(input: ExhibitorNotification) {
    const labels = getLabels(input.locale);

    return createEmailLayout(
        labels.exhibitor,
        labels.exhibitorType,
        [
            { label: labels.name, value: input.name },
            { label: labels.bookingType, value: labels.exhibitorType },
            { label: labels.company, value: input.companyName },
            { label: labels.jobTitle, value: input.jobTitle },
            { label: labels.businessType, value: input.businessType },
            { label: labels.requiredSpace, value: input.requiredSpace },
            { label: labels.exhibition, value: input.exhibitionName },
            { label: labels.exhibitionId, value: input.exhibitionId },
            { label: labels.phone, value: input.phone },
            { label: labels.email, value: input.email },
            { label: labels.inquiries, value: input.inquiries },
            {
                label: labels.date,
                value: new Date().toLocaleString(
                    input.locale === "ar" ? "ar-EG" : "en-US",
                    { dateStyle: "medium", timeStyle: "short" },
                ),
            },
        ],
        input.locale,
    );
}

function createContactEmail(input: ContactNotification) {
    const labels = getLabels(input.locale);

    return createEmailLayout(
        labels.contact,
        labels.contactType,
        [
            { label: labels.name, value: input.name },
            { label: labels.brand, value: input.brandName },
            { label: labels.phone, value: input.phone },
            { label: labels.email, value: input.email },
            { label: labels.message, value: input.message },
            {
                label: labels.date,
                value: new Date().toLocaleString(
                    input.locale === "ar" ? "ar-EG" : "en-US",
                    { dateStyle: "medium", timeStyle: "short" },
                ),
            },
        ],
        input.locale,
    );
}

function buildNotification(input: AdminNotificationInput) {
    const labels = getLabels(input.locale);

    switch (input.type) {
        case "visitor":
            return {
                subject: `${labels.visitor} - ${input.name}`,
                html: createVisitorEmail(input),
                replyTo: input.email,
            };

        case "exhibitor":
            return {
                subject: `${labels.exhibitor} - ${input.name}`,
                html: createExhibitorEmail(input),
                replyTo: input.email,
            };

        case "contact":
            return {
                subject: `${labels.contact} - ${input.name}`,
                html: createContactEmail(input),
                replyTo: input.email,
            };
    }
}

/**
 * إرسال إشعار الإدارة عبر EmailJS.
 * فشل الإشعار لا يؤثر على حفظ التسجيل أو طلب التواصل.
 */
export async function sendAdminNotification(
    input: AdminNotificationInput,
): Promise<boolean> {
    const serviceId = process.env.EMAILJS_SERVICE_ID;
    const templateId = process.env.EMAILJS_TEMPLATE_ID;
    const publicKey = process.env.EMAILJS_PUBLIC_KEY;
    const privateKey = process.env.EMAILJS_PRIVATE_KEY;

    const notificationRef = adminDb
        .collection(NOTIFICATIONS_COLLECTION)
        .doc(input.notificationId);

    try {
        if (!serviceId || !templateId || !publicKey || !privateKey) {
            throw new Error("EmailJS environment variables are incomplete.");
        }

        const notification = buildNotification(input);

        await notificationRef.set(
            {
                type: input.type,
                recipient: "albatool@event-maker.sa",
                senderEmail: input.email,
                senderName: input.name,
                status: "sending",
                createdAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
        );

        await emailjs.send(
            serviceId,
            templateId,
            {
                subject: notification.subject,
                message_html: notification.html,
                reply_to: notification.replyTo,
            },
            {
                publicKey,
                privateKey,
            },
        );

        await notificationRef.set(
            {
                status: "sent",
                sentAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
                lastError: FieldValue.delete(),
            },
            { merge: true },
        );

        return true;
    } catch (error: unknown) {
        const errorDetails = {
            name: error instanceof Error ? error.name : "Unknown",
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
            raw: error,
        };

        console.error(
            "[EmailJS] Failed to send admin notification:",
            errorDetails,
        );

        const errorMessage =
            errorDetails.message ||
            JSON.stringify(errorDetails.raw) ||
            "Unknown EmailJS error.";

        try {
            await notificationRef.set(
                {
                    status: "failed",
                    lastError: errorMessage.slice(0, 1000),
                    updatedAt: FieldValue.serverTimestamp(),
                },
                { merge: true },
            );
        } catch (firestoreError) {
            console.error(
                "[EmailJS] Failed to update notification status:",
                firestoreError,
            );
        }

        return false;
    }
}
