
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
    secondary: "#35564e",
    background: "#0b1b32",
    text: "#ffffff",
    muted: "#dce7e3",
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

    if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value)
    ) {
        const localized = value as Record<string, unknown>;

        return (
            getString(localized[locale]) ||
            getString(localized.ar) ||
            getString(localized.en)
        );
    }

    return "";
}

function getSafeColor(
    value: unknown,
    fallback: string,
): string {
    if (typeof value !== "string") return fallback;

    const color = value.trim();

    const isValidColor =
        /^#[0-9a-f]{3,4}$/i.test(color) ||
        /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color) ||
        /^rgba?\(\s*[\d.%\s,]+\)$/i.test(color) ||
        /^hsla?\(\s*[\d.%\s,deg]+\)$/i.test(color);

    return isValidColor ? color : fallback;
}

function getEmailPalette(theme?: ThemeSettings): EmailPalette {
    const primary = getSafeColor(
        theme?.primaryColor,
        BRAND.primary,
    );

    const secondary = getSafeColor(
        theme?.textColor,
        BRAND.secondary,
    );

    return {
        primary,
        secondary,
        background: BRAND.background,
        text: "#ffffff",
        muted: "#d6e0e9",
        border: "rgba(255,255,255,0.18)",
    };
}

function getLocationAddress(
    value: unknown,
    locale: Locale,
): string {
    if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
    ) {
        return "";
    }

    const location = value as Record<string, unknown>;

    return getText(location.address, locale);
}

function getRegistrationTypeLabel(registrationType: RegistrationEmailDetails["registrationType"], locale: Locale,): string {
    if (locale === "ar") {
        return registrationType === "visitor"
            ? "زائر"
            : "عارض";
    }

    return registrationType === "visitor"
        ? "Visitor"
        : "Exhibitor";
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
            locale === "ar"
                ? "الاستفسارات والملاحظات"
                : "Inquiries",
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
                        ${escapeHtml(value)}
                    </td>
                </tr>
            `,
        )
        .join("");
}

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
                        padding:16px 16px;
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

function createEmailLayout(options: {
    locale: Locale;
    preheader: string;
    content: string;
    theme?: ThemeSettings;
    headerContent?: string;
}) {
    const isArabic = options.locale === "ar";
    const direction = isArabic ? "rtl" : "ltr";
    const align = isArabic ? "right" : "left";

    const palette = getEmailPalette(options.theme);

    const headerContent = options.headerContent || `
        <div style="
            color:${palette.muted};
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
            : "Events & Exhibitions Management"}
        </div>
    `;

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
                <meta name="supported-color-schemes" content="dark" />
                <title>${BRAND.name}</title>
            </head>

            <body
                bgcolor="${palette.background}"
                style="
                    margin:0;
                    padding:0;
                    background-color:${palette.background};
                    font-family:Arial,Helvetica,sans-serif;
                    color:#ffffff;
                "
            >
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
                                        ${headerContent}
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
                                            color:#ffffff;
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

                                        <div style="
                                            margin-top:9px;
                                            color:${palette.muted};
                                            font-size:11px;
                                            line-height:1.9;
                                        ">
                                            ${isArabic
            ? "هذه رسالة آلية، يرجى عدم الرد عليها مباشرة."
            : "This is an automated email. Please do not reply directly."}
                                        </div>
                                    </td>
                                </tr>

                            </table>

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
 * رسالة تأكيد تسجيل الزائر أو العارض.
 */
export function createRegistrationEmail(details: RegistrationEmailDetails,) {
    const { locale, registrationType, data } = details;

    const isArabic = locale === "ar";
    const isVisitor = registrationType === "visitor";

    const palette = getEmailPalette(details.theme);

    const personName = getString(data.name);
    const exhibitionName = getText(details.exhibition.title, locale);
    const registrationFields = getRegistrationFields(details, locale,);
    const exhibitionFields = getExhibitionFields(details, locale,);
    const registrationLabel = getRegistrationTypeLabel(registrationType, locale,);
    const registrationHeader = `
        <div style="
            color:#ffffff;
            font-size:25px;
            font-weight:800;
            letter-spacing:.3px;
        ">
            ${BRAND.name}
        </div>

        <div style="
            margin-top:8px;
            color:${palette.muted};
            font-size:12px;
            line-height:1.8;
        ">
            ${isArabic
            ? "منصة تنظيم وإدارة الفعاليات والمعارض"
            : "Events & Exhibitions Management"}
        </div>

        ${isVisitor ? `
            <div style="
                display:inline-block;
                margin:25px auto;
                padding:10px;
                background:#ffffff;
                border-radius:12px;
            ">
                <img
                    src="cid:event-ticket"
                    width="150"
                    height="150"
                    alt="${isArabic ? "رمز تذكرة دخول الزائر" : "Visitor Ticket QR Code"}"
                    style="
                        width:150px;
                        height:150px;
                        max-width:100%;
                        border:0;
                    "
                />
            </div>
        ` : ""}

        <br/>

        <div style="
            margin: 20px auto;
            display:inline-block;
            padding:7px 17px;
            border:1px solid ${palette.primary};
            border-radius:30px;
            color:${palette.primary};
            font-size:18px;
            font-weight:700;
        ">
            ${escapeHtml(registrationLabel)}
        </div>

        <div style="
            color:${palette.primary};
            font-size:33px;
            font-weight:800;
            line-height:1.7;
        ">
            ${escapeHtml(exhibitionName || (isArabic ? "المعرض" : "Exhibition"))}
        </div>

        <div style="
            margin-top:7px;
            color:${palette.muted};
            font-size:14px;
            line-height:1.8;
        ">
            ${isArabic
            ? "تم تأكيد تسجيلك بنجاح"
            : "Your registration has been confirmed"}
        </div>
    `;

    const subject = isArabic
        ? isVisitor
            ? "تم تأكيد تسجيلك كزائر - Event Maker"
            : "تم تأكيد تسجيلك كعارض - Event Maker"
        : isVisitor
            ? "Your Visitor Registration Is Confirmed - Event Maker"
            : "Your Exhibitor Registration Is Confirmed - Event Maker";

    const greeting = isArabic ? `مرحبًا ${escapeHtml(personName)}،` : `Hello ${escapeHtml(personName)},`;

    const introduction = isArabic ? "يسعدنا تأكيد تسجيلك في الفعالية. نرفق لك أدناه ملخص بيانات التسجيل وتفاصيل المعرض." : "We are pleased to confirm your registration. Below is a summary of your registration and exhibition details.";

    const content = `
        <!-- Confirmation Heading -->

        <p style="
            margin:0 0 25px;
            color:#ffffff;
            font-size:14px;
            line-height:2;
        ">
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
        <table
            role="presentation"
            width="100%"
            cellpadding="0"
            cellspacing="0"
            border="0"
            bgcolor="${palette.background}"
            style="
                width:100%;
                margin-top:24px;
                background-color:${palette.background};
                border:1px solid ${palette.border};
                border-${isArabic ? "right" : "left"}:4px solid ${palette.primary};
                border-radius:10px;
            "
        >
            <tr>
                <td
                    bgcolor="${palette.background}"
                    style="
                        padding:17px;
                        color:#ffffff;
                        font-size:13px;
                        line-height:2;
                        background-color:${palette.background};
                    "
                >
                    ${isVisitor
            ? isArabic
                ? "نتطلع إلى رؤيتك في المعرض. يرجى الاحتفاظ برمز QR وإظهاره عند الوصول."
                : "We look forward to seeing you. Please keep your QR code ready for entry."
            : isArabic
                ? "سيقوم فريق التنظيم بمراجعة بياناتك والتواصل معك عند الحاجة لاستكمال إجراءات المشاركة."
                : "Our organizing team will review your information and contact you if any further details are required."}
                </td>
            </tr>
        </table>
    `;

    const html = createEmailLayout({
        locale,
        preheader: isArabic
            ? "تم تأكيد تسجيلك بنجاح في المعرض."
            : "Your exhibition registration has been confirmed.",
        content,
        theme: details.theme,
        headerContent: registrationHeader,
    });

    const text = [
        `${isArabic ? "مرحبًا" : "Hello"} ${personName},`,
        "",
        introduction,
        "",
        `${isArabic ? "نوع التسجيل" : "Registration Type"}: ${registrationLabel}`,
        "",
        isArabic ? "بيانات المسجل:" : "Registrant Information:",
        ...registrationFields.map(
            ([label, value]) => `${label}: ${value}`,
        ),
        "",
        isArabic ? "تفاصيل المعرض:" : "Exhibition Details:",
        ...exhibitionFields.map(
            ([label, value]) => `${label}: ${value}`,
        ),
        "",
        isVisitor
            ? isArabic
                ? "رمز QR الخاص بتذكرتك مرفق مع الرسالة. يرجى الاحتفاظ به وإظهاره عند مدخل المعرض."
                : "Your visitor ticket QR code is attached. Please keep it and present it at the exhibition entrance."
            : isArabic
                ? "سيقوم فريقنا بمراجعة بياناتك والتواصل معك عند الحاجة."
                : "Our team will review your details and contact you if needed.",
        "",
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

    const reportTheme =
        registrations.length === 1
            ? registrations[0].theme
            : undefined;

    const palette = getEmailPalette(reportTheme);

    const registrationCards = registrations
        .map((details, index) => {
            const itemLocale = details.locale;
            const itemIsArabic = itemLocale === "ar";

            const fields = getRegistrationFields(
                details,
                itemLocale,
            );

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
                    bgcolor="${palette.background}"
                    style="
                        width:100%;
                        margin-bottom:18px;
                        background-color:${palette.background};
                        border:1px solid ${palette.border};
                        border-radius:12px;
                        border-collapse:separate;
                        border-spacing:0;
                        overflow:hidden;
                    "
                >
                    <tr>
                        <td
                            align="${itemIsArabic ? "right" : "left"}"
                            bgcolor="${palette.background}"
                            style="
                                padding:16px;
                                background-color:${palette.background};
                                border-bottom:2px solid ${palette.primary};
                            "
                        >
                            <div
                                style="
                                    color:${palette.primary};
                                    font-size:15px;
                                    font-weight:800;
                                "
                            >
                                ${index + 1}.
                                ${escapeHtml(
                name ||
                (itemIsArabic ? "بدون اسم" : "Unnamed"),
            )}
                            </div>

                            <div
                                style="
                                    margin-top:7px;
                                    color:${palette.muted};
                                    font-size:12px;
                                    line-height:1.8;
                                "
                            >
                                ${escapeHtml(type)}
                                ·
                                <span dir="ltr">
                                    ${escapeHtml(details.registrationId)}
                                </span>
                            </div>
                        </td>
                    </tr>

                    <tr>
                        <td
                            bgcolor="${palette.background}"
                            style="
                                padding:13px 15px;
                                background-color:${palette.background};
                            "
                        >
                            <div
                                style="
                                    margin-bottom:9px;
                                    color:${palette.primary};
                                    font-size:13px;
                                    font-weight:800;
                                "
                            >
                                ${itemIsArabic
                    ? "بيانات المسجل"
                    : "Registrant Information"
                }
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
                                "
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
                        <td
                            bgcolor="${palette.background}"
                            style="
                                padding:13px 15px;
                                background-color:${palette.background};
                            "
                        >
                            <div
                                style="
                                    margin-bottom:9px;
                                    color:${palette.primary};
                                    font-size:13px;
                                    font-weight:800;
                                "
                            >
                                ${itemIsArabic
                    ? "تفاصيل المعرض"
                    : "Exhibition Details"
                }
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
                                "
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
                margin:0 0 12px;
                color:${palette.primary};
                font-size:23px;
                font-weight:800;
                line-height:1.6;
            "
        >
            ${isArabic
            ? "تقرير التسجيلات الجديدة"
            : "New Registrations Report"
        }
        </h1>

        <p
            style="
                margin:0 0 24px;
                color:#ffffff;
                font-size:14px;
                line-height:1.9;
            "
        >
            ${isArabic
            ? "فيما يلي تفاصيل مجموعة التسجيلات المؤكدة الأخيرة."
            : "Below are the details of the latest confirmed registrations."
        }
        </p>

        <!-- Summary -->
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
            "
        >
            <tr>
                <td
                    width="33%"
                    align="center"
                    bgcolor="${palette.background}"
                    style="
                        padding:17px 5px;
                        background-color:${palette.background};
                        border-${isArabic ? "left" : "right"}:1px solid ${palette.border};
                    "
                >
                    <div
                        style="
                            font-size:23px;
                            font-weight:800;
                            color:${palette.primary};
                        "
                    >
                        ${registrations.length}
                    </div>

                    <div
                        style="
                            margin-top:7px;
                            font-size:11px;
                            color:${palette.muted};
                        "
                    >
                        ${isArabic ? "إجمالي التسجيلات" : "Total"}
                    </div>
                </td>

                <td
                    width="33%"
                    align="center"
                    bgcolor="${palette.background}"
                    style="
                        padding:17px 5px;
                        background-color:${palette.background};
                        border-${isArabic ? "left" : "right"}:1px solid ${palette.border};
                    "
                >
                    <div
                        style="
                            font-size:23px;
                            font-weight:800;
                            color:${palette.primary};
                        "
                    >
                        ${visitorCount}
                    </div>

                    <div
                        style="
                            margin-top:7px;
                            font-size:11px;
                            color:${palette.muted};
                        "
                    >
                        ${isArabic ? "زوار" : "Visitors"}
                    </div>
                </td>

                <td
                    width="33%"
                    align="center"
                    bgcolor="${palette.background}"
                    style="
                        padding:17px 5px;
                        background-color:${palette.background};
                    "
                >
                    <div
                        style="
                            font-size:23px;
                            font-weight:800;
                            color:${palette.primary};
                        "
                    >
                        ${exhibitorCount}
                    </div>

                    <div
                        style="
                            margin-top:7px;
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
                margin:0 0 17px;
                color:${palette.primary};
                font-size:17px;
                font-weight:800;
            "
        >
            ${isArabic
            ? "تفاصيل التسجيلات"
            : "Registration Details"
        }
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

            const fields = getRegistrationFields(
                details,
                itemLocale,
            );

            const exhibitionFields = getExhibitionFields(
                details,
                itemLocale,
            );

            return [
                `${index + 1}. ${getString(details.data.name)}`,
                `${isItemArabic
                    ? "نوع التسجيل"
                    : "Registration Type"
                }: ${getRegistrationTypeLabel(
                    details.registrationType,
                    itemLocale,
                )}`,
                ...fields.map(
                    ([label, value]) => `${label}: ${value}`,
                ),
                isItemArabic
                    ? "بيانات المعرض:"
                    : "Exhibition Details:",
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
