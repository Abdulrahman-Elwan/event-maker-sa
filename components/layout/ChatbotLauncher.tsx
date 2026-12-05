// components\layout\ChatbotLauncher.tsx
"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

import type { Locale } from "@/lib/i18n/config";
import type { ContactSettings } from "@/types/siteSettings";

interface ChatbotLauncherProps {
    locale: Locale;
    contact: ContactSettings;
}

const Chatbot = dynamic(() => import("./Chatbot"), {
    ssr: false,
});

export default function ChatbotLauncher({
    locale,
    contact,
}: ChatbotLauncherProps) {
    const isArabic = locale === "ar";

    const [hasLoaded, setHasLoaded] = useState(false);
    const [isOpen, setIsOpen] = useState(false);

    function handleToggle() {
        if (!hasLoaded) {
            setHasLoaded(true);
        }

        setIsOpen((value) => !value);
    }

    return (
        <>
            {hasLoaded && (
                <Chatbot
                    locale={locale}
                    contact={contact}
                    isOpen={isOpen}
                    onClose={() => setIsOpen(false)}
                />
            )}

            <button
                type="button"
                onClick={handleToggle}
                aria-label={
                    isOpen
                        ? isArabic
                            ? "إغلاق المساعد"
                            : "Close assistant"
                        : isArabic
                            ? "افتح مساعد إيفنت ميكر"
                            : "Open Event Maker assistant"
                }
                aria-expanded={isOpen}
                className={`
                    cursor-pointer
                    fixed bottom-24 z-[100]
                    ${isArabic ? "right-5 sm:right-8" : "left-5 sm:left-8"}
                    flex h-14 w-14 items-center justify-center
                    rounded-full bg-[var(--theme-primary)] text-white
                    shadow-lg shadow-black/20
                    transition-all duration-300
                    hover:scale-110 hover:shadow-xl
                    focus-visible:outline-none
                    focus-visible:ring-4
                    focus-visible:ring-[var(--theme-primary)]/30
                `}
            >
                {isOpen ? (
                    <svg
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            d="m6 6 12 12M18 6 6 18"
                        />
                    </svg>
                ) : (
                    <svg
                        viewBox="0 0 24 24"
                        className="h-7 w-7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
                        <path d="M8 12h.01M12 12h.01M16 12h.01" />
                    </svg>
                )}
            </button>
        </>
    );
}
