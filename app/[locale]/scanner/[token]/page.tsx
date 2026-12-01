// app\[locale]\scanner\[token]\page.tsx
import { createHash } from "node:crypto";
import { connection } from "next/server";

import { adminDb } from "@/lib/firebase/admin";

export const instant = false;

export const metadata = {
    title: "بيانات تذكرة الزائر | Event Maker",
    robots: {
        index: false,
        follow: false,
        noarchive: true,
    },
};

type PageProps = {
    params: Promise<{
        locale: string;
        token: string;
    }>;
};

function getText(...values: unknown[]): string {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) {
            return value.trim();
        }
    }

    return "غير متوفر";
}

function getExhibitionTitle(
    title: unknown,
    locale: unknown,
): string {
    if (typeof title === "string") {
        return getText(title);
    }

    if (title && typeof title === "object") {
        const localizedTitle = title as Record<string, unknown>;

        return getText(
            localizedTitle[locale === "en" ? "en" : "ar"],
            localizedTitle.ar,
            localizedTitle.en,
        );
    }

    return "غير متوفر";
}

function InvalidTicket({
    message,
}: {
    message: string;
}) {
    return (
        <main
            dir="rtl"
            className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10"
        >
            <section className="w-full max-w-md rounded-2xl border border-red-100 bg-white p-8 text-center shadow-sm">
                <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-red-50 text-4xl text-red-600">
                    !
                </div>

                <h1 className="mb-3 text-2xl font-bold text-slate-900">
                    التذكرة غير صالحة
                </h1>

                <p className="leading-8 text-slate-500">
                    {message}
                </p>

                <p className="mt-8 text-sm font-semibold text-slate-400">
                    EVENT MAKER
                </p>
            </section>
        </main>
    );
}

export default async function ScannerPage({ params, }: PageProps) {
    await connection();

    const { token } = await params;

    // التأكد من أن الرمز يتكون من 64 خانة Hex.
    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
        return (
            <InvalidTicket message="رابط التذكرة غير صحيح أو غير مكتمل." />
        );
    }

    try {
        // حساب Hash للرمز لمطابقته مع المخزن في Firestore.
        const tokenHash = createHash("sha256")
            .update(token)
            .digest("hex");

        // البحث عن التذكرة باستخدام رقم التسجيل.
        const ticketsSnapshot = await adminDb
            .collection("visitor_tickets")
            .where("tokenHash", "==", tokenHash)
            .limit(1)
            .get();

        if (ticketsSnapshot.empty) {
            return (
                <InvalidTicket message="لم يتم العثور على تذكرة بهذا الرمز." />
            );
        }

        const ticketDoc = ticketsSnapshot.docs[0];
        const ticketData = ticketDoc.data();

        // السماح بتذاكر الزوار الصالحة فقط.
        if (
            ticketData.registrationType !== "visitor" ||
            ticketData.status !== "valid"
        ) {
            return (
                <InvalidTicket message="هذه التذكرة غير صالحة للدخول." />
            );
        }

        const registrationId = ticketData.registrationId;

        if (
            typeof registrationId !== "string" ||
            !registrationId.trim()
        ) {
            return (
                <InvalidTicket message="بيانات التسجيل المرتبطة بالتذكرة غير صحيحة." />
            );
        }

        // جلب بيانات التسجيل.
        const registrationDoc = await adminDb
            .collection("exhibition_registrations")
            .doc(registrationId)
            .get();

        if (!registrationDoc.exists) {
            return (
                <InvalidTicket message="بيانات الزائر غير موجودة." />
            );
        }

        const registration = registrationDoc.data();

        if (
            !registration ||
            registration.registrationType !== "visitor" ||
            registration.status !== "confirmed" ||
            registration.emailVerified !== true
        ) {
            return (
                <InvalidTicket message="التسجيل غير مؤكد أو غير صالح." />
            );
        }

        // استخراج بيانات الزائر.
        const data = registration.data ?? {};

        const fullName = getText(
            data.fullName,
            data.full_name,
            data.name,
            data.visitorName,
            data.customerName,
        );

        const firstName = getText(
            data.firstName,
            data.first_name,
        );

        const lastName = getText(
            data.lastName,
            data.last_name,
        );

        const visitorName =
            fullName !== "غير متوفر"
                ? fullName
                : [firstName, lastName]
                    .filter((value) => value !== "غير متوفر")
                    .join(" ") || "غير متوفر";

        const email = getText(
            data.email,
        );

        const phone = getText(
            data.phone,
            data.mobile,
            data.phoneNumber,
            data.phone_number,
            data.mobileNumber,
        );

        const exhibitionName = getExhibitionTitle(
            registration.exhibition?.title,
            registration.locale,
        );

        return (
            <main
                dir="rtl"
                className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10"
            >
                <section className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">

                    {/* Header */}
                    <div className="bg-slate-950 px-6 py-8 text-center text-white">
                        <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-3xl text-emerald-400">
                            ✓
                        </div>

                        <h1 className="text-2xl font-bold">
                            تم التحقق من التذكرة
                        </h1>

                        <p className="mt-2 text-sm text-slate-300">
                            بيانات الزائر المسجل في المعرض
                        </p>
                    </div>

                    {/* Visitor Information */}
                    <div className="space-y-5 p-6 sm:p-8">

                        <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-center">
                            <p className="text-sm font-medium text-emerald-700">
                                حالة التذكرة
                            </p>

                            <p className="mt-1 text-xl font-bold text-emerald-800">
                                تذكرة صالحة
                            </p>
                        </div>

                        <div className="space-y-4">

                            <div>
                                <p className="mb-1 text-sm text-slate-500">
                                    اسم الزائر
                                </p>

                                <p className="text-lg font-bold text-slate-900">
                                    {visitorName}
                                </p>
                            </div>

                            <div className="h-px bg-slate-100" />

                            <div>
                                <p className="mb-1 text-sm text-slate-500">
                                    البريد الإلكتروني
                                </p>

                                <p
                                    dir="ltr"
                                    className="break-all text-left font-semibold text-slate-800"
                                >
                                    {email}
                                </p>
                            </div>

                            <div className="h-px bg-slate-100" />

                            <div>
                                <p className="mb-1 text-sm text-slate-500">
                                    رقم الجوال
                                </p>

                                <p
                                    dir="ltr"
                                    className="text-left font-semibold text-slate-800"
                                >
                                    {phone}
                                </p>
                            </div>

                            <div className="h-px bg-slate-100" />

                            <div>
                                <p className="mb-1 text-sm text-slate-500">
                                    نوع الحجز
                                </p>

                                <p className="font-bold text-slate-900">
                                    زائر
                                </p>
                            </div>

                            <div className="h-px bg-slate-100" />

                            <div>
                                <p className="mb-1 text-sm text-slate-500">
                                    المعرض المسجل به
                                </p>

                                <p className="font-bold text-slate-900">
                                    {exhibitionName}
                                </p>
                            </div>

                        </div>

                        <div className="rounded-xl bg-slate-50 p-4 text-center">
                            <p className="text-sm leading-7 text-slate-500">
                                تم التأكد من تسجيل هذا الزائر وتأكيد بريده الإلكتروني.
                            </p>
                        </div>

                    </div>

                    {/* Footer */}
                    <div className="border-t border-slate-100 px-6 py-5 text-center">
                        <p className="text-sm font-bold tracking-widest text-slate-400">
                            EVENT MAKER
                        </p>
                    </div>

                </section>
            </main>
        );

    } catch (error) {
        console.error("Visitor scanner error:", error);

        return (
            <InvalidTicket message="حدث خطأ أثناء التحقق من التذكرة. يرجى المحاولة مرة أخرى." />
        );
    }
}