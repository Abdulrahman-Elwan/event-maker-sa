// app\[locale]\layout.tsx
import { Suspense, type CSSProperties } from "react";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Geist, Geist_Mono } from "next/font/google";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { locales, type Locale } from "@/lib/i18n/config";
import { getActiveTheme } from "@/lib/data/theme";
import { getHomepageSettings } from "@/lib/data/homepage";
import { getServices } from "@/lib/data/services";
import { getContactSettings, getSocialSettings, getCompanyProfileUrl } from "@/lib/data/siteSettings";
import "../globals.css";
import WhatsappIcon from "@/components/layout/WhatsappIcon";
import CookieConsent from "@/components/layout/CookieConsent";
import { SITE_URL } from "@/lib/site";
import GoogleFontsLoader from "@/components/layout/GoogleFontsLoader";
import { Toaster } from "sonner";
import Chatbot from "@/components/layout/Chatbot";

/* Google Fonts URL */
function getGoogleFontsUrl(arabicFont: string, englishFont: string) {
  const params = new URLSearchParams();
  params.append("family", arabicFont);
  if (englishFont !== arabicFont) {
    params.append("family", englishFont);
  }
  params.append("display", "swap");
  return `https://fonts.googleapis.com/css2?${params.toString()}`;
}

/* Metadata */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default: "Event Maker",
    template: "%s | Event Maker",
  },
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

interface LocaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

async function getCurrentYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

/* Locale Layout */
export default async function LocaleLayout({ children, params, }: LocaleLayoutProps) {
  const { locale } = await params;

  if (!locales.includes(locale as Locale)) {
    notFound();
  }

  const currentLocale = locale as Locale;
  const isArabic = currentLocale === "ar";

  /* Global Website Data */
  const [homepageSettings, services, contactSettings, socialSettings, companyProfileUrl, currentYear,] = await Promise.all([
    getHomepageSettings(),
    getServices(),
    getContactSettings(),
    getSocialSettings(),
    getCompanyProfileUrl(),
    getCurrentYear(),
  ]);
  /* Active Theme */
  const theme = await getActiveTheme(homepageSettings);

  /* Google Fonts */
  const googleFontsUrl = getGoogleFontsUrl(theme.arabicFont, theme.englishFont);

  /* Theme Variables */
  const themeStyles = {
    "--theme-primary": theme.primaryColor,
    "--theme-secondary": theme.secondaryColor,
    "--theme-background": theme.backgroundColor,
    "--theme-text": theme.textColor,
    "--theme-font-ar": `"${theme.arabicFont}"`,
    "--theme-font-en": `"${theme.englishFont}"`,
  } as CSSProperties;

  return (
    <html lang={isArabic ? "ar" : "en"} dir={isArabic ? "rtl" : "ltr"} className={`h-full antialiased`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />

        <GoogleFontsLoader href={googleFontsUrl} />
      </head>

      <body className="min-h-full flex flex-col" style={themeStyles}>
        <Toaster
          position="top-center"
          dir={locale === "ar" ? "rtl" : "ltr"}
          theme="light"
          duration={4500}
          closeButton={false}
          visibleToasts={1}
          toastOptions={{
            className: "registration-toast",
            style: {
              fontFamily: "inherit",
              fontSize: "14px",
              borderRadius: "10px",
              padding: "12px 16px",
              border: "1px solid #e5e7eb",
              boxShadow: "0 4px 14px rgba(0,0,0,0.08)",
            },
          }}
        />
        <Suspense fallback={<div className="h-20" aria-hidden="true" />}>
          <Navbar locale={currentLocale} companyProfileUrl={companyProfileUrl} />
        </Suspense>

        {children}

        <Footer
          locale={currentLocale}
          contact={contactSettings}
          socials={socialSettings}
          services={services}
          currentYear={currentYear}
        />

        <WhatsappIcon locale={currentLocale} contact={contactSettings} />
        <Chatbot locale={currentLocale} contact={contactSettings} />
        <CookieConsent locale={currentLocale} />
      </body>
    </html>
  );
}
