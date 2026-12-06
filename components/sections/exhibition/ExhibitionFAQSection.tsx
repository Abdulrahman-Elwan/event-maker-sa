
"use client";

import { useId, useState } from "react";
import type { Locale } from "@/lib/i18n/config";
import type { ExhibitionFAQ } from "@/types/landingPage/exhibition";

interface ExhibitionFAQSectionProps {
    locale: Locale;
    faqs: ExhibitionFAQ[];
}

export default function ExhibitionFAQSection({
    locale,
    faqs,
}: ExhibitionFAQSectionProps) {
    const [openIndex, setOpenIndex] = useState<number | null>(null);
    const sectionId = useId();

    const isArabic = locale === "ar";

    if (!Array.isArray(faqs) || faqs.length === 0) {
        return null;
    }

    const getText = (
        value?: { ar: string; en: string } | null
    ): string => {
        if (!value) return "";

        return value[locale] || value.en || value.ar || "";
    };

    const toggleQuestion = (index: number) => {
        setOpenIndex((current) =>
            current === index ? null : index
        );
    };

    return (
        <section
            id="exhibition-faqs"
            dir={isArabic ? "rtl" : "ltr"}
            aria-labelledby={`${sectionId}-title`}
            className="relative overflow-hidden py-10 md:py-16"
        >
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-32 -end-32 h-80 w-80 rounded-full opacity-[0.06] blur-3xl"
                style={{
                    backgroundColor: "var(--theme-primary)",
                }}
            />

            <div className="relative mx-auto w-full max-w-5xl px-5 sm:px-8">

                <div className="mx-auto mb-12 max-w-2xl text-center md:mb-16">
                    <span
                        className="mb-4 block text-sm font-bold tracking-[0.16em] sm:text-base"
                        style={{ color: "var(--theme-primary)" }}
                    >
                        {isArabic ? "لديك سؤال؟" : "HAVE A QUESTION?"}
                    </span>

                    <h2
                        id={`${sectionId}-title`}
                        className="mb-5 text-3xl font-extrabold leading-tight sm:text-4xl md:text-5xl"
                        style={{
                            color: "var(--theme-text)",
                        }}
                    >
                        {isArabic
                            ? "الأسئلة الشائعة"
                            : "Frequently Asked Questions"}
                    </h2>

                    <p
                        className="mx-auto max-w-xl text-sm leading-8 opacity-65 sm:text-base"
                        style={{
                            color: "var(--theme-text)",
                        }}
                    >
                        {isArabic
                            ? "جمعنا لك إجابات أهم الأسئلة والاستفسارات المتعلقة بالمعرض، لمساعدتك على معرفة كل ما تحتاج إليه."
                            : "Find answers to the most common questions about the exhibition and everything you need to know before attending."}
                    </p>
                </div>

                <div className="mx-auto max-w-4xl space-y-3">
                    {faqs.map((faq, index) => {
                        const isOpen = openIndex === index;

                        const question = getText(faq.question);
                        const answer = getText(faq.answer);

                        if (!question && !answer) {
                            return null;
                        }

                        const questionId =
                            `${sectionId}-question-${index}`;

                        const answerId =
                            `${sectionId}-answer-${index}`;

                        return (
                            <div
                                key={questionId}
                                className="overflow-hidden rounded-2xl border transition-all duration-300"
                                style={{
                                    borderColor: isOpen
                                        ? "color-mix(in srgb, var(--theme-primary) 55%, transparent)"
                                        : "color-mix(in srgb, var(--theme-text) 12%, transparent)",
                                    backgroundColor: "var(--theme-background)",
                                    boxShadow: isOpen
                                        ? "0 12px 35px rgba(0,0,0,0.045)"
                                        : "none",
                                }}
                            >
                                <button
                                    id={questionId}
                                    type="button"
                                    aria-expanded={isOpen}
                                    aria-controls={answerId}
                                    onClick={() => toggleQuestion(index)}
                                    className="group flex w-full items-center justify-between gap-5 px-5 py-5 text-start sm:px-7 sm:py-6"
                                >
                                    <span className="flex min-w-0 items-start gap-4">
                                        <span
                                            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors duration-300"
                                            style={{
                                                color: isOpen
                                                    ? "#ffffff"
                                                    : "var(--theme-primary)",
                                                backgroundColor: isOpen
                                                    ? "var(--theme-primary)"
                                                    : "color-mix(in srgb, var(--theme-primary) 12%, transparent)",
                                            }}
                                        >
                                            {String(index + 1).padStart(2, "0")}
                                        </span>

                                        <span
                                            className="pt-1 text-sm font-bold leading-7 transition-colors duration-300 sm:text-base"
                                            style={{
                                                color: isOpen
                                                    ? "var(--theme-primary)"
                                                    : "var(--theme-text)",
                                            }}
                                        >
                                            {question}
                                        </span>
                                    </span>

                                    <span
                                        aria-hidden="true"
                                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-300"
                                        style={{
                                            color: isOpen
                                                ? "#ffffff"
                                                : "var(--theme-primary)",
                                            backgroundColor: isOpen
                                                ? "var(--theme-primary)"
                                                : "color-mix(in srgb, var(--theme-primary) 10%, transparent)",
                                            transform: isOpen
                                                ? "rotate(180deg)"
                                                : "rotate(0deg)",
                                        }}
                                    >
                                        {isOpen ? (
                                            <svg
                                                width="18"
                                                height="18"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <path d="M5 12h14" />
                                            </svg>
                                        ) : (
                                            <svg
                                                width="18"
                                                height="18"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <path d="M12 5v14" />
                                                <path d="M5 12h14" />
                                            </svg>
                                        )}
                                    </span>
                                </button>

                                <div
                                    id={answerId}
                                    role="region"
                                    aria-labelledby={questionId}
                                    hidden={!isOpen}
                                >
                                    <div
                                        className="mx-5 border-t pb-5 pt-4 sm:mx-7 sm:pb-6 sm:pt-5"
                                        style={{
                                            borderColor:
                                                "color-mix(in srgb, var(--theme-text) 10%, transparent)",
                                        }}
                                    >
                                        <p
                                            className="text-sm leading-8 opacity-70 sm:text-base sm:leading-9"
                                            style={{
                                                color: "var(--theme-text)",
                                            }}
                                        >
                                            {answer}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}