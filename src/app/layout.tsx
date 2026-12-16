import type { Metadata, Viewport } from "next";
import { Prompt } from "next/font/google";
import NavbarWrapper from "./component/NavbarWrapper";
import Footer from "./component/Footer";
import { GlobalContextProvider } from "../context/GlobalContext";
import { Suspense } from "react";
import { ContainerLoading } from "./component/Loading";
import { SocketProvider } from "../context/SocketContext";
import "../lib/fontawesome";
import "./globals.css";
import "react-toastify/ReactToastify.css";
import Provider from "./provider";
import { ICON_PNG_PATH, SHARE_IMAGE_PATH, STORE_NAME } from "../lib/brand";
const prompt = Prompt({
  weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  // Android Chrome: shrink the layout viewport when the keyboard opens so
  // fixed/dvh elements (modals) resize instead of being covered.
  interactiveWidget: "resizes-content",
  themeColor: "#708090",
};

export const metadata: Metadata = {
  title: {
    default: `${STORE_NAME} - Online Store`,
    template: `%s | ${STORE_NAME}`,
  },
  description: `${STORE_NAME} - Your trusted online store for quality products. Shop the latest collections and enjoy seamless shopping experience.`,
  keywords: ["online store", "e-commerce", "shopping", "products", STORE_NAME],
  authors: [{ name: "Zumi" }],
  creator: "Zumi",
  publisher: STORE_NAME,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000",
  ),
  openGraph: {
    title: `${STORE_NAME} - Online Store`,
    description:
      "Your trusted online store for quality products. Shop the latest collections.",
    url: "/",
    siteName: STORE_NAME,
    images: [
      {
        url: SHARE_IMAGE_PATH,
        width: 1200,
        height: 630,
        alt: `${STORE_NAME} logo`,
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${STORE_NAME} - Online Store`,
    description:
      "Your trusted online store for quality products. Shop the latest collections.",
    images: [SHARE_IMAGE_PATH],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  // Files in public/ are served from the site root ("/Image/..."), never
  // "../../public/...". Apple touch icons must be PNG, not .ico.
  icons: {
    icon: [
      { url: "/Image/favicon.ico", sizes: "any" },
      { url: ICON_PNG_PATH, type: "image/png", sizes: "512x512" },
    ],
    apple: ICON_PNG_PATH,
    shortcut: "/Image/favicon.ico",
  },
  verification: {
    // Add your verification tokens here
    // google: "google-site-verification-token",
    // yandex: "yandex-verification-token",
    // bing: "bing-verification-token",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- Font Awesome kit must load before first paint */}
        <script
          src="https://kit.fontawesome.com/3a73dd3b99.js"
          crossOrigin="anonymous"
        ></script>
      </head>
      <body
        className={prompt.className}
        style={{
          minHeight: "100vh",
          height: "100%",
          width: "100%",
        }}
      >
        <Provider>
          <GlobalContextProvider>
            {/* NextUIProvider not needed for HeroUI */}
            <Suspense fallback={<ContainerLoading />}>
              <SocketProvider>
                <div id="main" className="w-full h-full relative">
                  <NavbarWrapper />
                  {children}
                  <Footer />
                </div>
              </SocketProvider>
            </Suspense>
          </GlobalContextProvider>
        </Provider>
      </body>
    </html>
  );
}
