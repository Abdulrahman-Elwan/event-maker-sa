
"use client";

import {
    useEffect,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from "react";

import type { Locale } from "@/lib/i18n/config";
import type { ContactSettings } from "@/types/siteSettings";

interface ChatbotProps {
    locale: Locale;
    contact: ContactSettings;
}

interface ChatMessage {
    id: string;
    role: "user" | "assistant";
    content: string;
}

interface ChatApiResponse {
    success?: boolean;
    reply?: string;
    error?: string;
}

const INTERNAL_HOSTS = new Set([
    "event-maker.sa",
    "www.event-maker.sa",
]);

function isAllowedInternalUrl(value: string): boolean {
    try {
        const url = new URL(value);

        return (
            url.protocol === "https:" &&
            INTERNAL_HOSTS.has(url.hostname)
        );
    } catch {
        return false;
    }
}

/**
 * تحويل روابط Markdown والروابط المباشرة إلى روابط قابلة للضغط.
 * لا يسمح إلا بروابط Event Maker الرسمية.
 */
function renderMessageContent(content: string): ReactNode[] {
    const segments: ReactNode[] = [];

    const pattern =
        /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)|(https:\/\/[^\s<]+)/g;

    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let key = 0;

    while ((match = pattern.exec(content)) !== null) {
        const fullMatch = match[0];
        const markdownLabel = match[1];
        const markdownUrl = match[2];
        const directUrl = match[3];

        const url = markdownUrl ?? directUrl;

        if (!url) {
            continue;
        }

        let safeUrl = url;
        let trailingPunctuation = "";

        // إزالة علامات الترقيم التي قد تأتي بعد الرابط المباشر
        if (directUrl) {
            const punctuationMatch = safeUrl.match(/[.,!?،؛:)\]}]+$/);

            if (punctuationMatch) {
                trailingPunctuation = punctuationMatch[0];
                safeUrl = safeUrl.slice(
                    0,
                    -trailingPunctuation.length
                );
            }
        }

        if (!isAllowedInternalUrl(safeUrl)) {
            continue;
        }

        if (match.index > lastIndex) {
            segments.push(
                content.slice(lastIndex, match.index)
            );
        }

        segments.push(
            <a
                key={`link-${key++}`}
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--theme-primary)] underline underline-offset-4 transition hover:opacity-70"
            >
                {markdownLabel ?? safeUrl}
            </a>
        );

        if (trailingPunctuation) {
            segments.push(trailingPunctuation);
        }

        lastIndex = match.index + fullMatch.length;
    }

    if (lastIndex < content.length) {
        segments.push(content.slice(lastIndex));
    }

    if (!segments.length) {
        return [content];
    }

    return segments;
}

export default function Chatbot({
    locale,
    contact,
}: ChatbotProps) {
    const isArabic = locale === "ar";

    const [isOpen, setIsOpen] = useState(false);
    const [message, setMessage] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [isStreaming, setIsStreaming] = useState(false);
    const [showSupport, setShowSupport] = useState(false);

    const [messages, setMessages] = useState<ChatMessage[]>(() => [
        {
            id: "welcome",
            role: "assistant",
            content: isArabic
                ? "أهلاً بك في إيفنت ميكر! 👋\nأنا مساعدك الذكي، أقدر أساعدك في معرفة خدماتنا ومعارضنا والإجابة عن استفساراتك. كيف يمكنني مساعدتك؟"
                : "Welcome to Event Maker! 👋\nI'm your virtual assistant. I can help you explore our services, exhibitions, and answer your questions. How can I help you today?",
        },
    ]);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const activePhone = contact.phones.find(
        (phone) =>
            phone.active &&
            typeof phone.number === "string" &&
            phone.number.trim().length > 0
    );

    const activeEmail = contact.emails.find(
        (email) =>
            email.active &&
            typeof email.email === "string" &&
            email.email.trim().length > 0
    );

    const whatsappNumber = activePhone?.number.replace(/\D/g, "");

    const whatsappUrl = whatsappNumber
        ? `https://wa.me/${whatsappNumber}`
        : null;

    const emailAddress = activeEmail?.email.trim();

    const emailUrl = emailAddress
        ? `mailto:${emailAddress}`
        : null;

    const quickQuestions = isArabic
        ? [
              "ما الخدمات التي تقدمونها؟",
              "ما المعارض القادمة؟",
              "كيف يمكنني حجز جناح؟",
          ]
        : [
              "What services do you offer?",
              "What are the upcoming exhibitions?",
              "How can I book a booth?",
          ];

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "end",
        });
    }, [messages, isLoading, isStreaming, showSupport]);

    useEffect(() => {
        if (isOpen && !isLoading) {
            inputRef.current?.focus();
        }
    }, [isOpen, isLoading]);

    async function sendMessage(
        event?: FormEvent<HTMLFormElement>,
        quickMessage?: string
    ) {
        event?.preventDefault();

        const text = (quickMessage ?? message).trim();

        if (!text || isLoading) {
            return;
        }

        const userMessage: ChatMessage = {
            id: `${Date.now()}-user`,
            role: "user",
            content: text,
        };

        const updatedMessages = [...messages, userMessage];

        setMessages(updatedMessages);
        setMessage("");
        setShowSupport(false);
        setIsLoading(true);
        setIsStreaming(false);

        let assistantMessageId: string | null = null;
        let streamedText = "";

        try {
            const history = updatedMessages
                .slice(-9, -1)
                .map((item) => ({
                    role:
                        item.role === "assistant"
                            ? "model"
                            : "user",
                    content: item.content,
                }));

            const response = await fetch("/api/chat/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    message: text,
                    history,
                }),
            });

            if (!response.ok) {
                let errorMessage = "Chatbot request failed";

                try {
                    const data =
                        (await response.json()) as ChatApiResponse;

                    if (data.error) {
                        errorMessage = data.error;
                    }
                } catch {
                    // استخدام رسالة الخطأ الافتراضية
                }

                throw new Error(errorMessage);
            }

            if (!response.body) {
                throw new Error(
                    "Streaming response is unavailable."
                );
            }

            assistantMessageId = `${Date.now()}-assistant`;

            setMessages((previous) => [
                ...previous,
                {
                    id: assistantMessageId!,
                    role: "assistant",
                    content: "",
                },
            ]);

            setIsStreaming(true);

            const reader = response.body.getReader();
            const decoder = new TextDecoder("utf-8");

            try {
                while (true) {
                    const { done, value } = await reader.read();

                    if (done) {
                        break;
                    }

                    const chunk = decoder.decode(value, {
                        stream: true,
                    });

                    if (!chunk) {
                        continue;
                    }

                    streamedText += chunk;

                    setMessages((previous) =>
                        previous.map((item) =>
                            item.id === assistantMessageId
                                ? {
                                      ...item,
                                      content: streamedText,
                                  }
                                : item
                        )
                    );
                }

                const remainingText = decoder.decode();

                if (remainingText) {
                    streamedText += remainingText;

                    setMessages((previous) =>
                        previous.map((item) =>
                            item.id === assistantMessageId
                                ? {
                                      ...item,
                                      content: streamedText,
                                  }
                                : item
                        )
                    );
                }
            } finally {
                reader.releaseLock();
            }

            if (!streamedText.trim()) {
                throw new Error("No response was generated.");
            }
        } catch (error) {
            console.error("Chatbot error:", error);

            if (assistantMessageId && !streamedText.trim()) {
                setMessages((previous) =>
                    previous.filter(
                        (item) => item.id !== assistantMessageId
                    )
                );
            }

            setMessages((previous) => [
                ...previous,
                {
                    id: `${Date.now()}-error`,
                    role: "assistant",
                    content: isArabic
                        ? "عذرًا، حدثت مشكلة أثناء استكمال الرد. يمكنك المحاولة مرة أخرى أو التواصل مع فريقنا مباشرة."
                        : "Sorry, something went wrong while completing the response. You can try again or contact our team directly.",
                },
            ]);

            setShowSupport(true);
        } finally {
            setIsStreaming(false);
            setIsLoading(false);
        }
    }

    function handleClose() {
        setIsOpen(false);
        setShowSupport(false);
    }

    return (
        <>
            {/* Chat Window */}
            {isOpen && (
                <section
                    dir={isArabic ? "rtl" : "ltr"}
                    aria-label={
                        isArabic
                            ? "محادثة مساعد إيفنت ميكر"
                            : "Event Maker chatbot"
                    }
                    className={`
                        fixed z-[101]
                        ${isArabic ? "right-4 sm:right-8" : "left-4 sm:left-8"}
                        bottom-5
                        flex h-[min(590px,calc(100dvh-190px))]
                        w-[calc(100vw-32px)] max-w-[390px]
                        flex-col overflow-hidden
                        rounded-2xl border border-gray-200
                        bg-white shadow-2xl shadow-black/20
                        animate-in fade-in slide-in-from-bottom-3 duration-200
                    `}
                >
                    {/* Header */}
                    <div className="relative flex shrink-0 items-center gap-3 bg-[var(--theme-primary)] px-4 py-4 text-white">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/15">
                            <svg
                                viewBox="0 0 24 24"
                                className="h-6 w-6"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                aria-hidden="true"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M12 3a7 7 0 0 0-7 7v3a2 2 0 0 0 2 2h1v-5H6m6-7a7 7 0 0 1 7 7v3a2 2 0 0 1-2 2h-1v-5h2m-6 7v1a2 2 0 0 0 2 2h1"
                                />
                                <path
                                    strokeLinecap="round"
                                    d="M9 10h.01M15 10h.01"
                                />
                            </svg>
                        </div>

                        <div className="min-w-0 flex-1">
                            <h2 className="text-base font-bold">
                                {isArabic
                                    ? "مساعد إيفنت ميكر"
                                    : "Event Maker Assistant"}
                            </h2>

                            <div className="mt-1 flex items-center gap-1.5 text-xs text-white/80">
                                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                                {isArabic
                                    ? "متاح لمساعدتك"
                                    : "Here to help you"}
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleClose}
                            aria-label={
                                isArabic
                                    ? "إغلاق المحادثة"
                                    : "Close chat"
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[var(--theme-primary)] transition"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                className="h-5 w-5"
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
                        </button>
                    </div>

                    {/* Messages */}
                    <div className="flex-1 space-y-4 overflow-y-auto bg-gray-50 px-3 py-4 sm:px-4">
                        {messages.map((item) => {
                            const isUser = item.role === "user";

                            return (
                                <div
                                    key={item.id}
                                    className={`flex ${
                                        isUser
                                            ? "justify-start"
                                            : "justify-end"
                                    }`}
                                >
                                    <div
                                        className={`
                                            max-w-[88%] whitespace-pre-wrap
                                            break-words rounded-2xl px-4 py-3
                                            text-sm leading-7
                                            ${
                                                isUser
                                                    ? "rounded-br-md bg-[var(--theme-primary)] text-white"
                                                    : "rounded-bl-md border border-gray-100 bg-white text-gray-700 shadow-sm"
                                            }
                                        `}
                                    >
                                        {item.role === "assistant"
                                            ? renderMessageContent(item.content)
                                            : item.content}
                                    </div>
                                </div>
                            );
                        })}

                        {/* Typing Indicator */}
                        {isLoading && !isStreaming && (
                            <div className="flex justify-end">
                                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-gray-100 bg-white px-4 py-4 shadow-sm">
                                    <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.3s]" />
                                    <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.15s]" />
                                    <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400" />
                                </div>
                            </div>
                        )}

                        {/* Quick Questions */}
                        {messages.length === 1 && !isLoading && (
                            <div className="space-y-2 pt-2">
                                <p className="text-xs font-semibold text-gray-500">
                                    {isArabic
                                        ? "يمكنك البدء بأحد الأسئلة التالية:"
                                        : "You can start with one of these questions:"}
                                </p>

                                {quickQuestions.map((question) => (
                                    <button
                                        key={question}
                                        type="button"
                                        onClick={() =>
                                            sendMessage(undefined, question)
                                        }
                                        className="block w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-start text-xs leading-5 text-gray-700 transition hover:border-[var(--theme-primary)] hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--theme-primary)]"
                                    >
                                        {question}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Human Support */}
                    <div className="shrink-0 border-t border-gray-100 bg-white px-3 py-3 sm:px-4">
                        {showSupport && (
                            <div className="mb-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                                <p className="mb-2 text-xs font-semibold text-gray-700">
                                    {isArabic
                                        ? "تواصل مع فريقنا مباشرة:"
                                        : "Contact our team directly:"}
                                </p>

                                <div className="flex flex-wrap gap-2">
                                    {whatsappUrl && (
                                        <a
                                            href={whatsappUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-2 rounded-lg bg-[#25D366] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#20bd5a]"
                                        >
                                            <svg
                                                viewBox="0 0 24 24"
                                                className="h-4 w-4"
                                                fill="currentColor"
                                                aria-hidden="true"
                                            >
                                                <path d="M20.52 3.48A11.85 11.85 0 0 0 12.08 0C5.5 0 .15 5.35.15 11.93c0 2.1.55 4.15 1.6 5.96L0 24l6.27-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.93-5.35 11.93-11.93a11.85 11.85 0 0 0-3.49-8.43ZM12.08 21.8h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.72.98.99-3.63-.23-.37a9.88 9.88 0 0 1-1.52-5.26c0-5.46 4.45-9.91 9.91-9.91a9.84 9.84 0 0 1 7.01 2.9 9.84 9.84 0 0 1 2.9 7.01c0 5.46-4.45 9.87-9.93 9.87Zm5.44-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.09 4.49.71.31 1.27.5 1.7.64.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
                                            </svg>
                                            WhatsApp
                                        </a>
                                    )}

                                    {emailUrl && (
                                        <a
                                            href={emailUrl}
                                            className="inline-flex items-center gap-2 rounded-lg bg-[var(--theme-primary)] px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                                        >
                                            <svg
                                                viewBox="0 0 24 24"
                                                className="h-4 w-4"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.8"
                                                aria-hidden="true"
                                            >
                                                <rect
                                                    x="3"
                                                    y="5"
                                                    width="18"
                                                    height="14"
                                                    rx="2"
                                                />
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    d="m4 7 8 6 8-6"
                                                />
                                            </svg>
                                            {isArabic
                                                ? "البريد الإلكتروني"
                                                : "Email"}
                                        </a>
                                    )}

                                    {!whatsappUrl && !emailUrl && (
                                        <p className="text-xs text-gray-500">
                                            {isArabic
                                                ? "لا تتوفر بيانات تواصل مباشرة حاليًا."
                                                : "No direct contact details are currently available."}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="mb-2 flex items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() =>
                                    setShowSupport((value) => !value)
                                }
                                className="text-xs font-medium text-gray-500 transition hover:text-[var(--theme-primary)]"
                            >
                                {showSupport
                                    ? isArabic
                                        ? "إخفاء خيارات التواصل"
                                        : "Hide contact options"
                                    : isArabic
                                      ? "تحتاج مساعدة من فريقنا؟"
                                      : "Need help from our team?"}
                            </button>

                            <span className="text-[10px] text-gray-400">
                                {isArabic
                                    ? "مدعوم بالذكاء الاصطناعي"
                                    : "AI-powered"}
                            </span>
                        </div>

                        {/* Message Input */}
                        <form
                            onSubmit={sendMessage}
                            className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-1.5 transition focus-within:border-[var(--theme-primary)] focus-within:ring-2 focus-within:ring-[var(--theme-primary)]/10"
                        >
                            <input
                                ref={inputRef}
                                type="text"
                                value={message}
                                onChange={(event) =>
                                    setMessage(event.target.value)
                                }
                                placeholder={
                                    isArabic
                                        ? "اكتب رسالتك هنا..."
                                        : "Type your message..."
                                }
                                maxLength={1500}
                                disabled={isLoading}
                                className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-gray-800 outline-none placeholder:text-gray-400 disabled:opacity-60"
                            />

                            <button
                                type="submit"
                                disabled={!message.trim() || isLoading}
                                aria-label={
                                    isArabic
                                        ? "إرسال الرسالة"
                                        : "Send message"
                                }
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--theme-primary)] text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    className={`h-5 w-5 ${
                                        isArabic ? "" : "rotate-360"
                                    }`}
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="m22 2-7 20-4-9-9-4Z" />
                                    <path d="M22 2 11 13" />
                                </svg>
                            </button>
                        </form>
                    </div>
                </section>
            )}

            {/* Floating Chat Button */}
            <button
                type="button"
                onClick={() => setIsOpen((value) => !value)}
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
