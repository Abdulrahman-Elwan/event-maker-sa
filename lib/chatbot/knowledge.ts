
import { adminDb } from "@/lib/firebase/admin";
import { Redis } from "@upstash/redis";

type DataRecord = Record<string, unknown>;

type ExhibitionRecord = DataRecord & {
    id: string;
    is_active?: boolean;
    start_date?: unknown;
    end_date?: unknown;
};

const SITE_URL = "https://event-maker.sa";

const IGNORED_KEYS = new Set([
    "id",
    "publicid",
    "public_id",
    "url",
    "image",
    "images",
    "coverimage",
    "gallery",
    "poster",
    "video",
    "youtubeurl",
    "mapurl",
    "google_map",
    "created_at",
    "updated_at",
    "createdat",
    "updatedat",
    "categories",
    "is_active",
    "status",
]);

const MAX_SECTION_LENGTH = 3500;
const MAX_KNOWLEDGE_LENGTH = 24000;

const KNOWLEDGE_CACHE_KEY = "event-maker:chatbot:knowledge:v2";
const KNOWLEDGE_CACHE_TTL = 300;

let knowledgeRedis: Redis | null = null;

function getKnowledgeRedis(): Redis {
    if (knowledgeRedis) {
        return knowledgeRedis;
    }

    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!url || !token) {
        throw new Error("Missing Upstash Redis environment variables.");
    }

    knowledgeRedis = new Redis({ url, token });

    return knowledgeRedis;
}

function cleanText(value: string): string {
    return value
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/\s+/g, " ")
        .trim();
}

function formatKey(key: string): string {
    return key
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/[_-]/g, " ")
        .trim();
}

function getLocalizedText(value: unknown): string {
    if (typeof value === "string") {
        return cleanText(value);
    }

    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return "";
    }

    const record = value as DataRecord;

    const arabic = record.ar;
    const english = record.en;

    const parts: string[] = [];

    if (typeof arabic === "string" && arabic.trim()) {
        parts.push(`العربية: ${cleanText(arabic)}`);
    }

    if (typeof english === "string" && english.trim()) {
        parts.push(`English: ${cleanText(english)}`);
    }

    return parts.join(" | ");
}

function collectText(
    value: unknown,
    lines: string[],
    path = "",
    depth = 0
): void {
    if (lines.length >= 100 || depth > 8) {
        return;
    }

    if (typeof value === "string") {
        const text = cleanText(value);

        if (text.length > 1) {
            lines.push(path ? `${path}: ${text}` : text);
        }

        return;
    }

    if (
        typeof value === "number" ||
        typeof value === "boolean"
    ) {
        if (path) {
            lines.push(`${path}: ${String(value)}`);
        }

        return;
    }

    if (Array.isArray(value)) {
        value.forEach((item, index) => {
            collectText(
                item,
                lines,
                path ? `${path} ${index + 1}` : "",
                depth + 1
            );
        });

        return;
    }

    if (!value || typeof value !== "object") {
        return;
    }

    const object = value as DataRecord;
    const toDate = object.toDate;

    if (typeof toDate === "function") {
        const date = (toDate as () => Date)();

        if (
            date instanceof Date &&
            !Number.isNaN(date.getTime()) &&
            path
        ) {
            lines.push(`${path}: ${date.toISOString().slice(0, 10)}`);
        }

        return;
    }

    for (const [key, child] of Object.entries(object)) {
        if (IGNORED_KEYS.has(key.toLowerCase())) {
            continue;
        }

        const nextPath = path
            ? `${path} - ${formatKey(key)}`
            : formatKey(key);

        collectText(child, lines, nextPath, depth + 1);
    }
}

function createSection(
    title: string,
    data: unknown,
    maxLength = MAX_SECTION_LENGTH
): string {
    const lines: string[] = [];

    collectText(data, lines);

    const content = lines.join("\n").trim();

    if (!content) {
        return "";
    }

    return `## ${title}\n${content.slice(0, maxLength)}`;
}

function getRecordText(
    record: DataRecord,
    ...keys: string[]
): string {
    for (const key of keys) {
        const value = record[key];
        const text = getLocalizedText(value);

        if (text) {
            return text;
        }
    }

    return "";
}

function getServiceItems(data: DataRecord | null): DataRecord[] {
    if (!data) {
        return [];
    }

    const items = data.services;

    if (!Array.isArray(items)) {
        return [];
    }

    return items.filter(
        (item): item is DataRecord =>
            typeof item === "object" &&
            item !== null &&
            !Array.isArray(item)
    );
}

function createServicesLinksSection(
    services: DataRecord[]
): string {
    const lines: string[] = [];

    for (const service of services) {
        const slug =
            typeof service.slug === "string"
                ? service.slug.trim()
                : "";

        const title = getLocalizedText(service.title);

        if (!slug || !title) {
            continue;
        }

        const link = `${SITE_URL}/services/${encodeURIComponent(slug)}/`;

        lines.push(`الخدمة: ${title}`);
        lines.push(`رابط صفحة الخدمة: ${link}`);

        const shortDescription = getLocalizedText(
            service.shortDescription
        );

        if (shortDescription) {
            lines.push(`نبذة مختصرة: ${shortDescription}`);
        }

        const introduction = service.introduction;

        if (
            introduction &&
            typeof introduction === "object" &&
            !Array.isArray(introduction)
        ) {
            const description = getLocalizedText(
                (introduction as DataRecord).description
            );

            if (description) {
                lines.push(`مقدمة الخدمة: ${description}`);
            }
        }

        const mainDescription = getLocalizedText(
            service.mainDescription
        );

        if (mainDescription) {
            lines.push(`تفاصيل الخدمة: ${mainDescription}`);
        }

        const content = service.content;

        if (
            content &&
            typeof content === "object" &&
            !Array.isArray(content)
        ) {
            const contentRecord = content as DataRecord;
            const features = contentRecord.features;

            if (
                features &&
                typeof features === "object" &&
                !Array.isArray(features)
            ) {
                const featureRecord = features as DataRecord;

                const featureTitle = getLocalizedText(
                    featureRecord.title
                );

                const featureDescription = getLocalizedText(
                    featureRecord.description
                );

                if (featureTitle) {
                    lines.push(`عنوان المميزات: ${featureTitle}`);
                }

                if (featureDescription) {
                    lines.push(`وصف المميزات: ${featureDescription}`);
                }

                if (Array.isArray(featureRecord.items)) {
                    const featureItems = featureRecord.items
                        .slice(0, 12)
                        .map((item) => getLocalizedText(item))
                        .filter(Boolean);

                    if (featureItems.length) {
                        lines.push(
                            `مميزات الخدمة: ${featureItems.join("؛ ")}`
                        );
                    }
                }
            }

            const usageFields = contentRecord.usageFields;

            if (
                usageFields &&
                typeof usageFields === "object" &&
                !Array.isArray(usageFields)
            ) {
                const usageRecord = usageFields as DataRecord;

                if (Array.isArray(usageRecord.items)) {
                    const usageItems = usageRecord.items
                        .slice(0, 12)
                        .map((item) => getLocalizedText(item))
                        .filter(Boolean);

                    if (usageItems.length) {
                        lines.push(
                            `مجالات الاستخدام: ${usageItems.join("؛ ")}`
                        );
                    }
                }
            }
        }

        lines.push("---");
    }

    return lines.length
        ? `## الخدمات وروابط صفحاتها\n${lines.join("\n")}`
        : "";
}

function createExhibitionsLinksSection(
    exhibitions: ExhibitionRecord[]
): string {
    const lines: string[] = [];

    for (const exhibition of exhibitions) {
        const slug =
            typeof exhibition.slug === "string"
                ? exhibition.slug.trim()
                : "";

        const title = getLocalizedText(exhibition.title);

        if (!slug || !title) {
            continue;
        }

        const link = `${SITE_URL}/exhibitions/${encodeURIComponent(slug)}/`;

        lines.push(`اسم المعرض: ${title}`);
        lines.push(`رابط صفحة المعرض: ${link}`);

        const description = getLocalizedText(exhibition.description);

        if (description) {
            lines.push(`وصف المعرض: ${description.slice(0, 1200)}`);
        }

        const meta = getLocalizedText(exhibition.meta);

        if (meta) {
            lines.push(`نبذة مختصرة: ${meta}`);
        }

        const startDate = normalizeDateOnly(exhibition.start_date);
        const endDate = normalizeDateOnly(exhibition.end_date);

        if (startDate) {
            lines.push(`تاريخ بداية المعرض: ${startDate}`);
        }

        if (endDate) {
            lines.push(`تاريخ نهاية المعرض: ${endDate}`);
        }

        const location = exhibition.location;

        if (
            location &&
            typeof location === "object" &&
            !Array.isArray(location)
        ) {
            const address = getLocalizedText(
                (location as DataRecord).address
            );

            if (address) {
                lines.push(`موقع المعرض: ${address}`);
            }
        }

        lines.push("---");
    }

    return lines.length
        ? `## المعارض النشطة والقادمة وروابط صفحاتها\n${lines.join("\n")}`
        : "";
}

async function getSiteContent(
    documentId: string
): Promise<DataRecord | null> {
    const snapshot = await adminDb
        .collection("site_content")
        .doc(documentId)
        .get();

    return snapshot.exists
        ? (snapshot.data() as DataRecord)
        : null;
}

async function getSiteSetting(
    documentId: string
): Promise<DataRecord | null> {
    const snapshot = await adminDb
        .collection("site_settings")
        .doc(documentId)
        .get();

    return snapshot.exists
        ? (snapshot.data() as DataRecord)
        : null;
}

function getCairoToday(): string {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());

    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;

    return `${year}-${month}-${day}`;
}

function normalizeDateOnly(value: unknown): string | null {
    if (typeof value === "string") {
        const match = value.match(/^\d{4}-\d{2}-\d{2}/);
        return match ? match[0] : null;
    }

    let date: Date | null = null;

    if (value instanceof Date) {
        date = value;
    } else if (value && typeof value === "object") {
        const toDate = (value as DataRecord).toDate;

        if (typeof toDate === "function") {
            date = (toDate as () => Date)();
        }
    }

    if (!date || Number.isNaN(date.getTime())) {
        return null;
    }

    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);

    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;

    return `${year}-${month}-${day}`;
}

async function buildChatbotKnowledge(): Promise<string> {
    const [
        services,
        about,
        home,
        sessions,
        exhibitionContent,
        contactSettings,
        socialSettings,
        homepageSettings,
        blogSnapshot,
        exhibitionsSnapshot,
    ] = await Promise.all([
        getSiteContent("services"),
        getSiteContent("about"),
        getSiteContent("home"),
        getSiteContent("sessions"),
        getSiteContent("exhibitions"),
        getSiteSetting("settings_contact"),
        getSiteSetting("settings_social"),
        getSiteSetting("settings_homepage"),

        adminDb
            .collection("blog_posts")
            .where("status", "==", "published")
            .orderBy("created_at", "desc")
            .limit(8)
            .get(),

        adminDb
            .collection("exhibitions")
            .limit(30)
            .get(),
    ]);

    const sections: string[] = [];

    const addSection = (
        title: string,
        data: unknown,
        maxLength?: number
    ) => {
        const section = createSection(title, data, maxLength);

        if (section) {
            sections.push(section);
        }
    };

    addSection("خدمات Event Maker", services);
    addSection("عن Event Maker", about);
    addSection("معلومات الصفحة الرئيسية", home);
    addSection("الجلسات والمحتوى المرئي", sessions);
    addSection("معلومات قسم المعارض", exhibitionContent);
    addSection("معلومات التواصل الرسمية", contactSettings);
    addSection("روابط التواصل الاجتماعي", socialSettings);
    addSection("إعدادات الصفحة الرئيسية", homepageSettings);

    // تفاصيل الخدمات وروابط صفحاتها
    const serviceItems = getServiceItems(services);
    const serviceLinksSection =
        createServicesLinksSection(serviceItems);

    if (serviceLinksSection) {
        sections.push(serviceLinksSection);
    }

    // المعارض النشطة والقادمة حسب تاريخ القاهرة
    const today = getCairoToday();

    const activeExhibitions: ExhibitionRecord[] =
        exhibitionsSnapshot.docs
            .map((doc): ExhibitionRecord => ({
                ...doc.data(),
                id: doc.id,
            }))
            .filter((exhibition) => {
                if (exhibition.is_active === false) {
                    return false;
                }

                const startDate = normalizeDateOnly(
                    exhibition.start_date
                );

                const endDate = normalizeDateOnly(
                    exhibition.end_date
                );

                if (!startDate || !endDate) {
                    return false;
                }

                return endDate >= today;
            })
            .sort((a, b) => {
                const dateA =
                    normalizeDateOnly(a.start_date) ?? "";

                const dateB =
                    normalizeDateOnly(b.start_date) ?? "";

                return dateA.localeCompare(dateB);
            });

    addSection(
        `المعارض النشطة والقادمة اعتبارًا من ${today}`,
        activeExhibitions,
        7000
    );

    // روابط المعارض مع بياناتها الأساسية
    const exhibitionsLinksSection =
        createExhibitionsLinksSection(activeExhibitions);

    if (exhibitionsLinksSection) {
        sections.push(exhibitionsLinksSection);
    }

    // أحدث 8 مقالات منشورة
    const publishedPosts = blogSnapshot.docs.map((doc) => {
        const data = doc.data();

        return {
            title: data.title,
            content: data.content,
            categories: data.categories,
            seo: data.seo,
            created_at: data.created_at,
        };
    });

    addSection(
        "مقالات المدونة المنشورة - أحدث 8 مقالات",
        publishedPosts,
        7000
    );

    return sections
        .join("\n\n")
        .slice(0, MAX_KNOWLEDGE_LENGTH);
}

export async function getChatbotKnowledge(): Promise<string> {
    let redis: Redis | null = null;

    try {
        redis = getKnowledgeRedis();

        const cachedKnowledge = await redis.get<string>(
            KNOWLEDGE_CACHE_KEY
        );

        if (
            typeof cachedKnowledge === "string" &&
            cachedKnowledge.trim()
        ) {
            return cachedKnowledge;
        }
    } catch (error) {
        console.error(
            "Chatbot knowledge cache read error:",
            error
        );
    }

    const knowledge = await buildChatbotKnowledge();

    if (!knowledge.trim()) {
        return knowledge;
    }

    if (redis) {
        try {
            await redis.set(
                KNOWLEDGE_CACHE_KEY,
                knowledge,
                { ex: KNOWLEDGE_CACHE_TTL }
            );
        } catch (error) {
            console.error(
                "Chatbot knowledge cache write error:",
                error
            );
        }
    }

    return knowledge;
}
