
import "server-only";

import type { Locale } from "@/lib/i18n/config";
import type { ThemeSettings } from "@/types/theme";

export type RegistrationEmailDetails = {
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

const BRAND = {
    name: "Event Maker",
    primary: "#d6a64f",
    secondary: "#123b35",
    background: "#0b211e",
    text: "#ffffff",
    muted: "#d5e1dc",
    border: "#35564e",
};

type EmailPalette = {
    primary: string;
    secondary: string;
    background: string;
    text: string;
    muted: string;
    border: string;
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

function getString(value: unknown): string {
    if (typeof value === "string") return value.trim();

    if (typeof value === "number" || typeof value === "boolean") {
        return String(value);
    }

    return "";
}

function getText(value: unknown, locale: Locale): string {
    if (typeof value === "string") return value.trim();

    if (value && typeof value === "object" && !Array.isArray(value)) {
        const localized = value as Record<string, unknown>;

        return (
            getString(localized[locale]) ||
            getString(localized.ar) ||
            getString(localized.en)
        );
    }

    return "";
}

function getSafeColor(value: unknown, fallback: string): string {
    if (typeof value !== "string") return fallback;

    const color = value.trim();

    const isValidColor =
        /^#[0-9a-f]{3,8}$/i.test(color) ||
        /^rgba?\(\s*[\d.%\s,]+\)$/i.test(color) ||
        /^hsla?\(\s*[\d.%\s,deg]+\)$/i.test(color);

    return isValidColor ? color : fallback;
}

/**
 * تجهيز ألوان الإيميل من ثيم المعرض.
 * في حالة عدم توفر الثيم أو وجود لون غير صالح،
 * يتم استخدام ألوان الهوية الافتراضية.
 */
function getEmailPalette(theme?: ThemeSettings): EmailPalette {
    const primary = getSafeColor(
        theme?.primaryColor,
        BRAND.primary,
    );

    const secondary = getSafeColor(
        theme?.secondaryColor,
        BRAND.secondary,
    );

    const background = getSafeColor(
        theme?.backgroundColor,
        BRAND.background,
    );

    const text = getSafeColor(
        theme?.textColor,
        BRAND.text,
    );

    return {
        primary,
        secondary,
        background,
        text,
        muted: theme?.textColor
            ? getSafeColor(theme.textColor, BRAND.muted)
            : BRAND.muted,
        border: BRAND.border,
    };
}

function getLocationAddress(value: unknown, locale: Locale): string {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return "";
    }

    const location = value as Record<string, unknown>;

    return getText(location.address, locale);
}

function getRegistrationTypeLabel(
    registrationType: RegistrationEmailDetails["registrationType"],
    locale: Locale,
) {
    if (locale === "ar") {
        return registrationType === "visitor" ? "زائر" : "عارض";
    }

    return registrationType === "visitor" ? "Visitor" : "Exhibitor";
}

function getRegistrationFields(
    details: RegistrationEmailDetails,
    locale: Locale,
): Array<[string, string]> {
    const { data, registrationType } = details;

    const fields: Array<[string, string]> = [
        [
            locale === "ar" ? "الاسم بالكامل" : "Full Name",
            getString(data.name),
        ],
        [
            locale === "ar" ? "البريد الإلكتروني" : "Email Address",
            getString(data.email),
        ],
        [
            locale === "ar" ? "رقم الهاتف" : "Phone Number",
            getString(data.phone),
        ],
    ];

    if (registrationType === "visitor") {
        fields.push([
            locale === "ar" ? "نوع الاهتمام" : "Opportunity Type",
            getString(data.opportunity_type),
        ]);
    } else {
        fields.push(
            [
                locale === "ar" ? "اسم الشركة" : "Company Name",
                getString(data.company_name),
            ],
            [
                locale === "ar" ? "المسمى الوظيفي" : "Job Title",
                getString(data.job_title),
            ],
            [
                locale === "ar" ? "مجال العمل" : "Business Type",
                getString(data.business_type),
            ],
            [
                locale === "ar" ? "المساحة المطلوبة" : "Required Space",
                getString(data.required_space),
            ],
        );
    }

    if (data.inquiries) {
        fields.push([
            locale === "ar" ? "الاستفسارات والملاحظات" : "Inquiries",
            getString(data.inquiries),
        ]);
    }

    return fields.filter(([, value]) => value !== "");
}

function getExhibitionFields(
    details: RegistrationEmailDetails,
    locale: Locale,
): Array<[string, string]> {
    const { exhibition } = details;

    const fields: Array<[string, string]> = [
        [
            locale === "ar" ? "اسم المعرض" : "Exhibition Name",
            getText(exhibition.title, locale),
        ],
        [
            locale === "ar" ? "تاريخ البداية" : "Start Date",
            getText(exhibition.start_date, locale),
        ],
        [
            locale === "ar" ? "تاريخ النهاية" : "End Date",
            getText(exhibition.end_date, locale),
        ],
        [
            locale === "ar" ? "موقع المعرض" : "Exhibition Location",
            getLocationAddress(exhibition.location, locale),
        ],
    ];

    return fields.filter(([, value]) => value !== "");
}

/**
 * إنشاء صفوف البيانات داخل جداول الإيميل.
 */
function createInfoRows(
    fields: Array<[string, string]>,
    isArabic: boolean,
    palette: EmailPalette,
): string {
    return fields
        .map(
            ([label, value]) => `
                <tr>
                    <td
                        align="${isArabic ? "right" : "left"}"
                        style="
                            padding:12px 14px;
                            width:38%;
                            color:${palette.muted};
                            font-size:13px;
                            font-weight:600;
                            border-bottom:1px solid ${palette.border};
                            vertical-align:top;
                        "
                    >
                        ${escapeHtml(label)}
                    </td>

                    <td
                        align="${isArabic ? "right" : "left"}"
                        style="
                            padding:12px 14px;
                            color:${palette.text};
                            font-size:14px;
                            font-weight:600;
                            border-bottom:1px solid ${palette.border};
                            vertical-align:top;
                            word-break:break-word;
                        "
                    >
                        ${escapeHtml(value)}
                    </td>
                </tr>
            `,
        )
        .join("");
}

/**
 * إنشاء قسم بيانات المسجل أو تفاصيل المعرض.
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
            style="
                width:100%;
                border:1px solid ${palette.border};
                border-radius:12px;
                border-collapse:separate;
                border-spacing:0;
                overflow:hidden;
                margin-bottom:22px;
                background:${palette.secondary};
            "
        >
            <tr>
                <td
                    colspan="2"
                    align="${isArabic ? "right" : "left"}"
                    style="
                        padding:15px 16px;
                        background:${palette.background};
                        color:${palette.primary};
                        font-size:15px;
                        font-weight:700;
                        border-bottom:1px solid ${palette.border};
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
 * الإطار الرئيسي للإيميل.
 */
function createEmailLayout(options: {
    locale: Locale;
    preheader: string;
    content: string;
    theme?: ThemeSettings;
}) {
    const isArabic = options.locale === "ar";
    const direction = isArabic ? "rtl" : "ltr";
    const align = isArabic ? "right" : "left";

    const palette = getEmailPalette(options.theme);

    return `
        <!DOCTYPE html>
        <html lang="${isArabic ? "ar" : "en"}" dir="${direction}">
            <head>
                <meta charset="UTF-8" />
                <meta
                    name="viewport"
                    content="width=device-width, initial-scale=1.0"
                />
                <meta name="color-scheme" content="dark" />
                <meta name="supported-color-schemes" content="dark" />
                <title>${BRAND.name}</title>
            </head>

            <body
                style="
                    margin:0;
                    padding:0;
                    background:${palette.background};
                    font-family:Arial,Helvetica,sans-serif;
                    color:${palette.text};
                "
            >
                <div
                    style="
                        display:none;
                        max-height:0;
                        overflow:hidden;
                        opacity:0;
                        color:transparent;
                    "
                >
                    ${escapeHtml(options.preheader)}
                </div>

                <table
                    role="presentation"
                    width="100%"
                    cellpadding="0"
                    cellspacing="0"
                    border="0"
                    style="
                        width:100%;
                        background:${palette.background};
                    "
                >
                    <tr>
                        <td align="center" style="padding:24px 10px">

                            <table
                                role="presentation"
                                width="100%"
                                cellpadding="0"
                                cellspacing="0"
                                border="0"
                                style="
                                    max-width:620px;
                                    width:100%;
                                    background:${palette.background};
                                    border:1px solid ${palette.border};
                                    border-radius:14px;
                                    overflow:hidden;
                                "
                            >

                                <!-- Header -->
                                <tr>
                                    <td
                                        align="center"
                                        style="
                                            padding:28px 18px;
                                            background:${palette.secondary};
                                            border-bottom:4px solid ${palette.primary};
                                        "
                                    >
                                        <div
                                            style="
                                                color:${palette.text};
                                                font-size:25px;
                                                font-weight:800;
                                                letter-spacing:.4px;
                                            "
                                        >
                                            ${BRAND.name}
                                        </div>

                                        <div
                                            style="
                                                margin-top:7px;
                                                color:${palette.muted};
                                                font-size:12px;
                                                line-height:1.7;
                                            "
                                        >
                                            ${isArabic
                                                ? "منصة تنظيم وإدارة الفعاليات والمعارض"
                                                : "Events & Exhibitions Management"}
                                        </div>
                                    </td>
                                </tr>

                                <!-- Content -->
                                <tr>
                                    <td
                                        align="${align}"
                                        dir="${direction}"
                                        style="
                                            padding:26px 20px;
                                            color:${palette.text};
                                        "
                                    >
                                        ${options.content}
                                    </td>
                                </tr>

                                <!-- Footer -->
                                <tr>
                                    <td
                                        align="center"
                                        style="
                                            padding:22px 15px;
                                            background:${palette.secondary};
                                            border-top:2px solid ${palette.primary};
                                        "
                                    >
                                        <div
                                            style="
                                                color:${palette.primary};
                                                font-size:14px;
                                                font-weight:700;
                                            "
                                        >
                                            ${BRAND.name}
                                        </div>

                                        <div
                                            style="
                                                margin-top:7px;
                                                color:${palette.muted};
                                                font-size:11px;
                                                line-height:1.8;
                                            "
                                        >
                                            ${isArabic
                                                ? "هذه رسالة آلية، يرجى عدم الرد عليها مباشرة."
                                                : "This is an automated email. Please do not reply directly."}
                                        </div>
                                    </td>
                                </tr>
                            </table>

                            <div
                                style="
                                    max-width:600px;
                                    margin-top:14px;
                                    color:${palette.muted};
                                    font-size:11px;
                                    line-height:1.7;
                                    text-align:center;
                                "
                            >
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
 * رسالة تأكيد تسجيل الزائر أو العارض.
 */
export function createRegistrationEmail(
    details: RegistrationEmailDetails,
) {
    const { locale, registrationType, data } = details;

    const isArabic = locale === "ar";
    const isVisitor = registrationType === "visitor";

    const theme = details.theme;
    const palette = getEmailPalette(theme);

    const personName = getString(data.name);
    const exhibitionName = getText(details.exhibition.title, locale);

    const registrationFields = getRegistrationFields(details, locale);
    const exhibitionFields = getExhibitionFields(details, locale);

    const registrationLabel = getRegistrationTypeLabel(
        registrationType,
        locale,
    );

    const subject = isArabic
        ? isVisitor
            ? "تم تأكيد تسجيلك كزائر - Event Maker"
            : "تم تأكيد تسجيلك كعارض - Event Maker"
        : isVisitor
            ? "Your Visitor Registration Is Confirmed - Event Maker"
            : "Your Exhibitor Registration Is Confirmed - Event Maker";

    const heading = isArabic
        ? "تم تأكيد تسجيلك بنجاح"
        : "Your Registration Is Confirmed";

    const greeting = isArabic
        ? `مرحبًا ${escapeHtml(personName)}،`
        : `Hello ${escapeHtml(personName)},`;

    const introduction = isArabic
        ? "يسعدنا تأكيد تسجيلك في الفعالية. نرفق لك أدناه ملخص بيانات التسجيل وتفاصيل المعرض."
        : "We are pleased to confirm your registration. Below is a summary of your registration and exhibition details.";

    /**
     * بطاقة QR للزائر فقط.
     * الخلفية الخارجية من الثيم، بينما مساحة QR بيضاء لضمان وضوح المسح.
     */
    const ticketNotice = `
        <table
            role="presentation"
            width="100%"
            cellpadding="0"
            cellspacing="0"
            border="0"
            style="
                width:100%;
                margin:0 0 25px;
                background:${palette.secondary};
                border:2px solid ${palette.primary};
                border-radius:12px;
                border-collapse:separate;
                border-spacing:0;
            "
        >
            <tr>
                <td align="center" style="padding:22px 12px">

                    <div
                        style="
                            color:${palette.primary};
                            font-size:17px;
                            font-weight:700;
                            margin-bottom:16px;
                        "
                    >
                        ${isArabic ? "تذكرة دخول الزائر" : "Visitor Entry Ticket"}
                    </div>

                    <div
                        style="
                            display:inline-block;
                            padding:10px;
                            background:#ffffff;
                            border-radius:10px;
                        "
                    >
                        <img
                            src="cid:event-ticket"
                            width="230"
                            height="230"
                            alt="${isArabic ? "رمز QR الخاص بالتذكرة" : "Visitor Ticket QR Code"}"
                            style="
                                display:block;
                                width:230px;
                                max-width:100%;
                                height:auto;
                            "
                        />
                    </div>

                    <div
                        style="
                            margin-top:15px;
                            color:${palette.muted};
                            font-size:13px;
                            line-height:1.9;
                        "
                    >
                        ${isArabic
                            ? "احتفظ برمز QR وأظهره عند مدخل المعرض لتسجيل الدخول. التذكرة صالحة للاستخدام مرة واحدة فقط."
                            : "Keep your QR code and present it at the exhibition entrance. This ticket can only be used once."}
                    </div>

                </td>
            </tr>
        </table>
    `;

    const content = `
        ${isVisitor ? ticketNotice : ""}

        <!-- Exhibition Card -->
        <div
            style="
                margin:0 0 22px;
                padding:22px 15px;
                text-align:center;
                background:${palette.secondary};
                border:1px solid ${palette.border};
                border-radius:12px;
            "
        >
            <div
                style="
                    display:inline-block;
                    padding:6px 14px;
                    margin-bottom:12px;
                    background:${palette.primary};
                    color:${palette.background};
                    border-radius:20px;
                    font-size:12px;
                    font-weight:700;
                "
            >
                ${escapeHtml(registrationLabel)}
            </div>

            <div
                style="
                    color:${palette.text};
                    font-size:21px;
                    font-weight:800;
                    line-height:1.7;
                "
            >
                ${escapeHtml(exhibitionName || (isArabic ? "المعرض" : "Exhibition"))}
            </div>

            <div
                style="
                    margin-top:8px;
                    color:${palette.muted};
                    font-size:13px;
                "
            >
                ${isArabic
                    ? "تم تسجيل بياناتك بنجاح"
                    : "Your registration has been confirmed"}
            </div>
        </div>

        <!-- Confirmation Heading -->
        <h1
            style="
                margin:0 0 12px;
                color:${palette.primary};
                font-size:22px;
                line-height:1.7;
                text-align:${isArabic ? "right" : "left"};
            "
        >
            ${heading}
        </h1>

        <p
            style="
                margin:0 0 18px;
                color:${palette.text};
                font-size:14px;
                line-height:1.9;
            "
        >
            ${greeting}
            <br />
            ${introduction}
        </p>

        ${createSection(
            isArabic ? "بيانات المسجل" : "Registrant Information",
            registrationFields,
            isArabic,
            palette,
        )}

        ${createSection(
            isArabic ? "تفاصيل المعرض" : "Exhibition Details",
            exhibitionFields,
            isArabic,
            palette,
        )}

        <!-- Notice -->
        <div
            style="
                margin-top:24px;
                padding:17px 14px;
                background:${palette.secondary};
                border-radius:10px;
                border-${isArabic ? "right" : "left"}:4px solid ${palette.primary};
                color:${palette.text};
                font-size:13px;
                line-height:1.9;
            "
        >
            ${isVisitor
                ? isArabic
                    ? "نتطلع إلى رؤيتك في المعرض. يرجى الاحتفاظ برمز QR وإظهاره عند الوصول."
                    : "We look forward to seeing you. Please keep your QR code ready for entry."
                : isArabic
                    ? "سيقوم فريق التنظيم بمراجعة بياناتك والتواصل معك عند الحاجة لاستكمال إجراءات المشاركة."
                    : "Our organizing team will review your information and contact you if any further details are required."}
        </div>

        <p
            style="
                margin:24px 0 0;
                color:${palette.text};
                font-size:13px;
                line-height:1.8;
                text-align:center;
            "
        >
            ${isArabic
                ? "شكرًا لاختيارك Event Maker."
                : "Thank you for choosing Event Maker."}
        </p>
    `;

    const html = createEmailLayout({
        locale,
        preheader: isArabic
            ? "تم تأكيد تسجيلك بنجاح في المعرض."
            : "Your exhibition registration has been confirmed.",
        content,
        theme,
    });

    const text = [
        `${isArabic ? "مرحبًا" : "Hello"} ${personName},`,
        "",
        heading,
        introduction,
        "",
        `${isArabic ? "نوع التسجيل" : "Registration Type"}: ${registrationLabel}`,
        "",
        isArabic ? "بيانات المسجل:" : "Registrant Information:",
        ...registrationFields.map(([label, value]) => `${label}: ${value}`),
        "",
        isArabic ? "تفاصيل المعرض:" : "Exhibition Details:",
        ...exhibitionFields.map(([label, value]) => `${label}: ${value}`),
        "",
        isVisitor
            ? isArabic
                ? "رمز QR الخاص بتذكرتك مرفق مع الرسالة. يرجى الاحتفاظ به وإظهاره عند مدخل المعرض."
                : "Your visitor ticket QR code is attached. Please keep it and present it at the exhibition entrance."
            : isArabic
                ? "سيقوم فريقنا بمراجعة بياناتك والتواصل معك عند الحاجة."
                : "Our team will review your details and contact you if needed.",
        "",
        isArabic
            ? "شكرًا لاختيارك Event Maker."
            : "Thank you for choosing Event Maker.",
    ].join("\n");

    return {
        subject,
        html,
        text,
        exhibitionName,
    };
}

/**
 * تقرير إداري مجمع لعدة تسجيلات.
 * يستخدم لاحقًا لإرسال رسالة واحدة لكل 100 تسجيل.
 */
export function createAdminRegistrationBatchEmail(
    registrations: RegistrationEmailDetails[],
) {
    if (!registrations.length) {
        throw new Error("At least one registration is required.");
    }

    const isArabic = registrations[0].locale === "ar";
    const locale = registrations[0].locale;

    const visitorCount = registrations.filter(
        (item) => item.registrationType === "visitor",
    ).length;

    const exhibitorCount = registrations.filter(
        (item) => item.registrationType === "exhibitor",
    ).length;

    /**
     * لو التقرير يحتوي على تسجيل واحد فقط،
     * نستخدم ثيم المعرض الخاص به.
     *
     * لو يحتوي على تسجيلات من معارض مختلفة،
     * نستخدم ألوان الهوية الافتراضية للتقرير.
     */
    const reportTheme =
        registrations.length === 1
            ? registrations[0].theme
            : undefined;

    const palette = getEmailPalette(reportTheme);

    const registrationCards = registrations
        .map((details, index) => {
            const itemLocale = details.locale;
            const itemIsArabic = itemLocale === "ar";

            const fields = getRegistrationFields(details, itemLocale);
            const exhibitionFields = getExhibitionFields(
                details,
                itemLocale,
            );

            const name = getString(details.data.name);

            const type = getRegistrationTypeLabel(
                details.registrationType,
                itemLocale,
            );

            return `
                <table
                    role="presentation"
                    width="100%"
                    cellpadding="0"
                    cellspacing="0"
                    border="0"
                    style="
                        width:100%;
                        margin-bottom:16px;
                        border:1px solid ${palette.border};
                        border-radius:10px;
                        border-collapse:separate;
                        border-spacing:0;
                        overflow:hidden;
                        background:${palette.secondary};
                    "
                >
                    <tr>
                        <td
                            align="${itemIsArabic ? "right" : "left"}"
                            style="
                                padding:14px 15px;
                                background:${palette.background};
                                border-bottom:1px solid ${palette.border};
                            "
                        >
                            <div
                                style="
                                    color:${palette.primary};
                                    font-size:15px;
                                    font-weight:700;
                                "
                            >
                                ${index + 1}. ${escapeHtml(
                                    name || (itemIsArabic ? "بدون اسم" : "Unnamed"),
                                )}
                            </div>

                            <div
                                style="
                                    margin-top:5px;
                                    color:${palette.muted};
                                    font-size:12px;
                                "
                            >
                                ${escapeHtml(type)}
                            </div>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding:12px 15px">
                            <table
                                role="presentation"
                                width="100%"
                                cellpadding="0"
                                cellspacing="0"
                                border="0"
                            >
                                ${createInfoRows(
                                    fields,
                                    itemIsArabic,
                                    palette,
                                )}
                            </table>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding:12px 15px">
                            <div
                                style="
                                    margin-bottom:8px;
                                    color:${palette.primary};
                                    font-size:13px;
                                    font-weight:700;
                                "
                            >
                                ${itemIsArabic ? "المعرض" : "Exhibition"}
                            </div>

                            <table
                                role="presentation"
                                width="100%"
                                cellpadding="0"
                                cellspacing="0"
                                border="0"
                            >
                                ${createInfoRows(
                                    exhibitionFields,
                                    itemIsArabic,
                                    palette,
                                )}
                            </table>
                        </td>
                    </tr>
                </table>
            `;
        })
        .join("");

    const content = `
        <h1
            style="
                margin:0 0 10px;
                color:${palette.primary};
                font-size:22px;
                line-height:1.5;
            "
        >
            ${isArabic
                ? "تقرير التسجيلات الجديدة"
                : "New Registrations Report"}
        </h1>

        <p
            style="
                margin:0 0 22px;
                color:${palette.text};
                font-size:14px;
                line-height:1.8;
            "
        >
            ${isArabic
                ? "فيما يلي تفاصيل مجموعة التسجيلات المؤكدة الأخيرة."
                : "Below are the details of the latest confirmed registrations."}
        </p>

        <!-- Summary -->
        <table
            role="presentation"
            width="100%"
            cellpadding="0"
            cellspacing="0"
            border="0"
            style="width:100%;margin-bottom:24px"
        >
            <tr>
                <td
                    width="33%"
                    align="center"
                    style="
                        padding:14px 5px;
                        background:${palette.secondary};
                        border:1px solid ${palette.border};
                    "
                >
                    <div
                        style="
                            font-size:22px;
                            font-weight:700;
                            color:${palette.primary};
                        "
                    >
                        ${registrations.length}
                    </div>

                    <div
                        style="
                            margin-top:5px;
                            font-size:11px;
                            color:${palette.muted};
                        "
                    >
                        ${isArabic ? "إجمالي التسجيلات" : "Total"}
                    </div>
                </td>

                <td width="4"></td>

                <td
                    width="33%"
                    align="center"
                    style="
                        padding:14px 5px;
                        background:${palette.secondary};
                        border:1px solid ${palette.border};
                    "
                >
                    <div
                        style="
                            font-size:22px;
                            font-weight:700;
                            color:${palette.primary};
                        "
                    >
                        ${visitorCount}
                    </div>

                    <div
                        style="
                            margin-top:5px;
                            font-size:11px;
                            color:${palette.muted};
                        "
                    >
                        ${isArabic ? "زوار" : "Visitors"}
                    </div>
                </td>

                <td width="4"></td>

                <td
                    width="33%"
                    align="center"
                    style="
                        padding:14px 5px;
                        background:${palette.secondary};
                        border:1px solid ${palette.border};
                    "
                >
                    <div
                        style="
                            font-size:22px;
                            font-weight:700;
                            color:${palette.primary};
                        "
                    >
                        ${exhibitorCount}
                    </div>

                    <div
                        style="
                            margin-top:5px;
                            font-size:11px;
                            color:${palette.muted};
                        "
                    >
                        ${isArabic ? "عارضون" : "Exhibitors"}
                    </div>
                </td>
            </tr>
        </table>

        <h2
            style="
                margin:0 0 15px;
                color:${palette.primary};
                font-size:16px;
            "
        >
            ${isArabic ? "تفاصيل التسجيلات" : "Registration Details"}
        </h2>

        ${registrationCards}
    `;

    const html = createEmailLayout({
        locale,
        preheader: isArabic
            ? "تقرير التسجيلات الجديدة المؤكدة."
            : "New confirmed registrations report.",
        content,
        theme: reportTheme,
    });

    const text = registrations
        .map((details, index) => {
            const itemLocale = details.locale;
            const isItemArabic = itemLocale === "ar";

            const fields = getRegistrationFields(details, itemLocale);

            const exhibitionFields = getExhibitionFields(
                details,
                itemLocale,
            );

            return [
                `${index + 1}. ${getString(details.data.name)}`,
                `${isItemArabic ? "نوع التسجيل" : "Registration Type"}: ${getRegistrationTypeLabel(
                    details.registrationType,
                    itemLocale,
                )}`,
                ...fields.map(([label, value]) => `${label}: ${value}`),
                isItemArabic ? "بيانات المعرض:" : "Exhibition Details:",
                ...exhibitionFields.map(
                    ([label, value]) => `${label}: ${value}`,
                ),
            ].join("\n");
        })
        .join("\n\n------------------------------\n\n");

    return {
        subject: isArabic
            ? `تقرير تسجيلات Event Maker (${registrations.length} تسجيل)`
            : `Event Maker Registrations Report (${registrations.length})`,

        html,

        text: [
            isArabic
                ? "تقرير التسجيلات الجديدة"
                : "New Registrations Report",

            `${isArabic ? "الإجمالي" : "Total"}: ${registrations.length}`,
            `${isArabic ? "زوار" : "Visitors"}: ${visitorCount}`,
            `${isArabic ? "عارضون" : "Exhibitors"}: ${exhibitorCount}`,
            "",
            text,
        ].join("\n"),
    };
}

/**
 * للتوافق مع الكود الحالي.
 * يستخدم تقرير الدفعات لتسجيل واحد.
 */
export function createAdminRegistrationEmail(
    details: RegistrationEmailDetails,
) {
    const email = createAdminRegistrationBatchEmail([details]);

    return {
        subject: email.subject,
        html: email.html,
        text: email.text,
    };
}