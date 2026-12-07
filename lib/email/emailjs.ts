
import "server-only";

import emailjs from "@emailjs/nodejs";
import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { Locale } from "@/lib/i18n/config";

const NOTIFICATIONS_COLLECTION = "admin_email_notifications";

const BRAND = {
    name: "Event Maker",
    primary: "#f07845",
    background: "#0b1b31",
    secondary: "#102440",
    text: "#ffffff",
    muted: "#d6e0eb",
    border: "rgba(255,255,255,0.14)",
};

type EmailPalette = {
    primary: string;
    background: string;
    secondary: string;
    text: string;
    muted: string;
    border: string;
};

const PALETTE: EmailPalette = {
    primary: BRAND.primary,
    background: BRAND.background,
    secondary: BRAND.secondary,
    text: BRAND.text,
    muted: BRAND.muted,
    border: BRAND.border,
};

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

type EmailSection = {
    title: string;
    fields: Array<[string, string]>;
};

type EmailLabels = {
    visitor: string;
    exhibitor: string;
    contact: string;
    name: string;
    email: string;
    phone: string;
    exhibition: string;
    exhibitionId: string;
    bookingType: string;
    opportunity: string;
    inquiries: string;
    company: string;
    jobTitle: string;
    businessType: string;
    requiredSpace: string;
    brand: string;
    message: string;
    date: string;
    visitorType: string;
    exhibitorType: string;
    contactType: string;
    registrantDetails: string;
    exhibitionDetails: string;
    contactDetails: string;
    additionalDetails: string;
    messageDetails: string;
    receivedDetails: string;
    platformDescription: string;
    automatedMessage: string;
};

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

function getLabels(locale: Locale): EmailLabels {
    if (locale === "ar") {
        return {
            visitor: "تسجيل زائر جديد",
            exhibitor: "طلب تسجيل عارض جديد",
            contact: "رسالة تواصل جديدة",

            name: "الاسم بالكامل",
            email: "البريد الإلكتروني",
            phone: "رقم الجوال",

            exhibition: "اسم المعرض",
            exhibitionId: "رقم المعرض",
            bookingType: "نوع التسجيل",

            opportunity: "نوع الفرصة المطلوبة",
            inquiries: "الاستفسارات والملاحظات",

            company: "اسم الشركة",
            jobTitle: "المسمى الوظيفي",
            businessType: "نوع النشاط أو المنتج",
            requiredSpace: "المساحة المطلوبة",

            brand: "العلامة التجارية",
            message: "نص الرسالة",
            date: "تاريخ الاستلام",

            visitorType: "زائر",
            exhibitorType: "عارض",
            contactType: "تواصل عام",

            registrantDetails: "بيانات المسجل",
            exhibitionDetails: "تفاصيل المعرض",
            contactDetails: "بيانات التواصل",
            additionalDetails: "تفاصيل إضافية",
            messageDetails: "تفاصيل الرسالة",
            receivedDetails: "بيانات الاستلام",

            platformDescription:
                "منصة تنظيم وإدارة الفعاليات والمعارض",

            automatedMessage:
                "هذه رسالة آلية لإشعار الإدارة، يرجى عدم الرد عليها مباشرة.",
        };
    }

    return {
        visitor: "New Visitor Registration",
        exhibitor: "New Exhibitor Registration",
        contact: "New Contact Message",

        name: "Full Name",
        email: "Email Address",
        phone: "Phone Number",

        exhibition: "Exhibition Name",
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

        registrantDetails: "Registrant Information",
        exhibitionDetails: "Exhibition Details",
        contactDetails: "Contact Information",
        additionalDetails: "Additional Information",
        messageDetails: "Message Details",
        receivedDetails: "Notification Details",

        platformDescription:
            "Events & Exhibitions Management Platform",

        automatedMessage:
            "This is an automated administrative notification. Please do not reply directly.",
    };
}

function getReceivedAt(locale: Locale): string {
    return new Date().toLocaleString(
        locale === "ar" ? "ar-EG" : "en-US",
        {
            dateStyle: "medium",
            timeStyle: "short",
        },
    );
}

/**
 * إنشاء صفوف البيانات داخل القسم.
 */
function createInfoRows(
    fields: Array<[string, string]>,
    isArabic: boolean,
    palette: EmailPalette,
): string {
    return fields
        .map(
            ([label, value]) => `
                <tr bgcolor="${palette.background}">
                    <td
                        align="${isArabic ? "right" : "left"}"
                        width="38%"
                        bgcolor="${palette.background}"
                        style="
                            padding:13px 14px;
                            width:38%;
                            color:${palette.muted};
                            font-size:13px;
                            font-weight:600;
                            border-bottom:1px solid ${palette.border};
                            vertical-align:top;
                            background-color:${palette.background};
                        "
                    >
                        ${escapeHtml(label)}
                    </td>

                    <td
                        align="${isArabic ? "right" : "left"}"
                        bgcolor="${palette.background}"
                        style="
                            padding:13px 14px;
                            color:${palette.text};
                            font-size:14px;
                            font-weight:600;
                            border-bottom:1px solid ${palette.border};
                            vertical-align:top;
                            word-break:break-word;
                            background-color:${palette.background};
                        "
                    >
                        ${escapeHtml(getText(value))}
                    </td>
                </tr>
            `,
        )
        .join("");
}

/**
 * إنشاء قسم مستقل يحتوي على عنوان وجدول بيانات.
 */
function createSection(
    title: string,
    fields: Array<[string, string]>,
    isArabic: boolean,
    palette: EmailPalette,
): string {
    if (!fields.length) return "";

    return `
        <table
            role="presentation"
            width="100%"
            cellpadding="0"
            cellspacing="0"
            border="0"
            bgcolor="${palette.background}"
            style="
                width:100%;
                margin-bottom:25px;
                background-color:${palette.background};
                border:1px solid ${palette.border};
                border-radius:12px;
                border-collapse:separate;
                border-spacing:0;
                overflow:hidden;
            "
        >
            <tr bgcolor="${palette.background}">
                <td
                    colspan="2"
                    align="${isArabic ? "right" : "left"}"
                    bgcolor="${palette.background}"
                    style="
                        padding:16px;
                        color:${palette.primary};
                        font-size:15px;
                        font-weight:700;
                        background-color:${palette.background};
                        border-bottom:2px solid ${palette.primary};
                    "
                >
                    ${escapeHtml(title)}
                </td>
            </tr>

            ${createInfoRows(fields, isArabic, palette)}
        </table>
    `;
}

/**
 * الهيكل الأساسي الموحد لجميع رسائل الإدارة.
 */
function createEmailLayout(options: {
    locale: Locale;
    preheader: string;
    content: string;
}) {
    const isArabic = options.locale === "ar";
    const direction = isArabic ? "rtl" : "ltr";
    const align = isArabic ? "right" : "left";

    const palette = PALETTE;

    return `
        <!DOCTYPE html>
        <html
            lang="${isArabic ? "ar" : "en"}"
            dir="${direction}"
        >
            <head>
                <meta charset="UTF-8" />

                <meta
                    name="viewport"
                    content="width=device-width, initial-scale=1.0"
                />

                <meta name="color-scheme" content="dark" />

                <meta
                    name="supported-color-schemes"
                    content="dark"
                />

                <title>${BRAND.name}</title>
            </head>

            <body
                bgcolor="${palette.background}"
                style="
                    margin:0;
                    padding:0;
                    background-color:${palette.background};
                    font-family:Arial,Helvetica,Tahoma,sans-serif;
                    color:${palette.text};
                "
            >
                <!-- Preheader -->
                <div style="
                    display:none;
                    max-height:0;
                    overflow:hidden;
                    opacity:0;
                    color:transparent;
                ">
                    ${escapeHtml(options.preheader)}
                </div>

                <table
                    role="presentation"
                    width="100%"
                    cellpadding="0"
                    cellspacing="0"
                    border="0"
                    bgcolor="${palette.background}"
                    style="
                        width:100%;
                        background-color:${palette.background};
                        border-collapse:collapse;
                    "
                >
                    <tr>
                        <td
                            align="center"
                            bgcolor="${palette.background}"
                            style="
                                padding:28px 12px;
                                background-color:${palette.background};
                            "
                        >

                            <!-- Main Container -->
                            <table
                                role="presentation"
                                width="100%"
                                cellpadding="0"
                                cellspacing="0"
                                border="0"
                                bgcolor="${palette.background}"
                                style="
                                    max-width:640px;
                                    width:100%;
                                    background-color:${palette.background};
                                    border:1px solid ${palette.border};
                                    border-radius:16px;
                                    border-collapse:separate;
                                    border-spacing:0;
                                    overflow:hidden;
                                "
                            >

                                <!-- HEADER -->
                                <tr>
                                    <td
                                        align="center"
                                        dir="${direction}"
                                        bgcolor="${palette.background}"
                                        style="
                                            padding:32px 20px 28px;
                                            background-color:${palette.background};
                                            border-bottom:3px solid ${palette.primary};
                                        "
                                    >
                                        <div style="
                                            color:${palette.text};
                                            font-size:27px;
                                            font-weight:800;
                                            letter-spacing:.4px;
                                        ">
                                            ${BRAND.name}
                                        </div>

                                        <div style="
                                            margin-top:9px;
                                            color:${palette.muted};
                                            font-size:12px;
                                            line-height:1.8;
                                        ">
                                            ${isArabic
                                                ? "منصة تنظيم وإدارة الفعاليات والمعارض"
                                                : "Events & Exhibitions Management Platform"}
                                        </div>

                                        <div style="
                                            margin-top:18px;
                                            display:inline-block;
                                            padding:7px 17px;
                                            border:1px solid ${palette.primary};
                                            border-radius:30px;
                                            color:${palette.primary};
                                            font-size:12px;
                                            font-weight:700;
                                        ">
                                            ${isArabic
                                                ? "إشعار إداري"
                                                : "ADMIN NOTIFICATION"}
                                        </div>
                                    </td>
                                </tr>

                                <!-- BODY -->
                                <tr>
                                    <td
                                        align="${align}"
                                        dir="${direction}"
                                        bgcolor="${palette.background}"
                                        style="
                                            padding:28px 22px;
                                            background-color:${palette.background};
                                            color:${palette.text};
                                        "
                                    >
                                        ${options.content}
                                    </td>
                                </tr>

                                <!-- FOOTER -->
                                <tr>
                                    <td
                                        align="center"
                                        bgcolor="${palette.background}"
                                        style="
                                            padding:23px 16px;
                                            background-color:${palette.background};
                                            border-top:1px solid ${palette.border};
                                        "
                                    >
                                        <div style="
                                            color:${palette.primary};
                                            font-size:15px;
                                            font-weight:800;
                                        ">
                                            ${BRAND.name}
                                        </div>
                                    </td>
                                </tr>

                            </table>

                            <!-- Copyright -->
                            <div style="
                                max-width:600px;
                                margin-top:15px;
                                color:${palette.muted};
                                font-size:11px;
                                line-height:1.8;
                                text-align:center;
                            ">
                                © ${new Date().getFullYear()} ${BRAND.name}
                            </div>

                        </td>
                    </tr>
                </table>
            </body>
        </html>
    `;
}

/**
 * بناء محتوى الإشعار حسب نوعه.
 */
function buildNotificationContent(
    input: AdminNotificationInput,
): string {
    const labels = getLabels(input.locale);
    const isArabic = input.locale === "ar";

    const sections: EmailSection[] = [];

    let title = "";
    let subtitle = "";

    switch (input.type) {
        case "visitor": {
            title = labels.visitor;
            subtitle = labels.visitorType;

            sections.push(
                {
                    title: labels.registrantDetails,
                    fields: [
                        [labels.name, input.name],
                        [labels.bookingType, labels.visitorType],
                        [labels.opportunity, input.opportunityType],
                    ],
                },
                {
                    title: labels.exhibitionDetails,
                    fields: [
                        [labels.exhibition, input.exhibitionName],
                        [labels.exhibitionId, input.exhibitionId],
                    ],
                },
                {
                    title: labels.contactDetails,
                    fields: [
                        [labels.phone, input.phone],
                        [labels.email, input.email],
                    ],
                },
            );

            if (input.inquiries?.trim()) {
                sections.push({
                    title: labels.additionalDetails,
                    fields: [
                        [labels.inquiries, input.inquiries],
                    ],
                });
            }

            break;
        }

        case "exhibitor": {
            title = labels.exhibitor;
            subtitle = labels.exhibitorType;

            sections.push(
                {
                    title: labels.registrantDetails,
                    fields: [
                        [labels.name, input.name],
                        [labels.bookingType, labels.exhibitorType],
                        [labels.company, input.companyName],
                        [labels.jobTitle, input.jobTitle],
                        [labels.businessType, input.businessType],
                        [labels.requiredSpace, input.requiredSpace],
                    ],
                },
                {
                    title: labels.exhibitionDetails,
                    fields: [
                        [labels.exhibition, input.exhibitionName],
                        [labels.exhibitionId, input.exhibitionId],
                    ],
                },
                {
                    title: labels.contactDetails,
                    fields: [
                        [labels.phone, input.phone],
                        [labels.email, input.email],
                    ],
                },
            );

            if (input.inquiries?.trim()) {
                sections.push({
                    title: labels.additionalDetails,
                    fields: [
                        [labels.inquiries, input.inquiries],
                    ],
                });
            }

            break;
        }

        case "contact": {
            title = labels.contact;
            subtitle = labels.contactType;

            sections.push(
                {
                    title: labels.contactDetails,
                    fields: [
                        [labels.name, input.name],
                        [labels.brand, input.brandName],
                        [labels.phone, input.phone],
                        [labels.email, input.email],
                    ],
                },
                {
                    title: labels.messageDetails,
                    fields: [
                        [labels.message, input.message],
                    ],
                },
            );

            break;
        }
    }

    sections.push({
        title: labels.receivedDetails,
        fields: [
            [labels.date, getReceivedAt(input.locale)],
        ],
    });

    const sectionsHtml = sections
        .map((section) =>
            createSection(
                section.title,
                section.fields,
                isArabic,
                PALETTE,
            ),
        )
        .join("");

    const heading = `
        <h1 style="
            margin:0 0 10px;
            color:${PALETTE.primary};
            font-size:23px;
            font-weight:800;
            line-height:1.7;
            text-align:${isArabic ? "right" : "left"};
        ">
            ${escapeHtml(title)}
        </h1>

        <p style="
            margin:0 0 25px;
            color:${PALETTE.muted};
            font-size:14px;
            line-height:2;
        ">
            ${isArabic
                ? `تم استلام ${escapeHtml(subtitle)} جديد على منصة Event Maker.`
                : `A new ${escapeHtml(subtitle.toLowerCase())} has been received on Event Maker.`}
        </p>
    `;

    return `
        ${heading}
        ${sectionsHtml}
    `;
}

/**
 * إنشاء إشعار الإدارة وإرجاع بيانات الإرسال.
 */
function buildNotification(input: AdminNotificationInput) {
    const labels = getLabels(input.locale);

    let subject: string;

    switch (input.type) {
        case "visitor":
            subject = `${labels.visitor} - ${input.name}`;
            break;

        case "exhibitor":
            subject = `${labels.exhibitor} - ${input.name}`;
            break;

        case "contact":
            subject = `${labels.contact} - ${input.name}`;
            break;
    }

    const html = createEmailLayout({
        locale: input.locale,
        preheader: subject,
        content: buildNotificationContent(input),
    });

    return {
        subject,
        html,
        replyTo: input.email,
    };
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
            throw new Error(
                "EmailJS environment variables are incomplete.",
            );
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
            message:
                error instanceof Error
                    ? error.message
                    : String(error),
            stack:
                error instanceof Error
                    ? error.stack
                    : undefined,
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
