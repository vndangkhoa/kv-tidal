import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PlayerProvider } from "@/context/PlayerContext";
import { DownloadProvider } from "@/context/DownloadContext";
import { DownloadManagerDrawer } from "@/components/DownloadManagerDrawer";
import { Sidebar } from "@/components/Sidebar";
import { Header } from "@/components/Header";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { AudioPlayer } from "@/components/AudioPlayer";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F2F7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "KV-Tidal | Hi-Res Lossless Studio",
  description: "Bit-Perfect Lossless and Hi-Res FLAC music streaming for Synology NAS and web",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KV-Tidal",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://is1-ssl.mzstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://resources.tidal.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://is1-ssl.mzstatic.com" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body { background-color: #F2F2F7; }
              @media (prefers-color-scheme: dark) {
                html, body { background-color: #000000; }
              }
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var p = window.location.pathname || '/';
                  if (p === '/' || p === '') {
                    window.__KV_TIDAL_HOME_PROMISE__ = fetch('/api/home', {
                      headers: { 'Accept': 'application/json' }
                    }).then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; });
                  } else if (p.indexOf('/library') === 0) {
                    window.__KV_TIDAL_LIBRARY_PROMISE__ = fetch('/api/library', {
                      headers: { 'Accept': 'application/json' }
                    }).then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; });
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="h-[100dvh] w-full overflow-hidden bg-background text-textPrimary antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-full focus:bg-primary focus:text-onPrimary focus:text-xs focus:font-semibold focus:shadow-lg"
        >
          Skip to content
        </a>

        <PlayerProvider>
          <DownloadProvider>
            <div className="flex h-[100dvh] w-full overflow-hidden bg-background">
              {/* Convertible Liquid Glass Sidebar / Navigation Rail (sm: 78px rail, lg+: 252px sidebar) */}
              <Sidebar />

              {/* Main Application Column */}
              <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0 relative bg-background">
                {/* Adaptive Top Bar: Compact Liquid Glass (<1280px) | Apple Music Top Transport Bar (>=1280px) */}
                <Header />

                <main
                  id="main-content"
                  tabIndex={-1}
                  className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 lg:px-8 pt-4 pb-44 sm:pb-32 xl:pb-12 scroll-smooth focus:outline-none"
                >
                  <div className="max-w-[1440px] mx-auto w-full">{children}</div>
                </main>
              </div>
            </div>

            {/* Mobile Floating Liquid Glass Capsule Tab Bar (<640px) */}
            <MobileBottomNav />

            {/* Adaptive Audio Player: Mobile Mini Pill, Foldable/Tablet Floating Dock & Full-Screen 2-Pane Sheet */}
            <AudioPlayer />

            {/* Synology NAS Download Manager Drawer */}
            <DownloadManagerDrawer />

            {/* PWA Service Worker Registration & Notification Sync */}
            <ServiceWorkerRegister />
          </DownloadProvider>
        </PlayerProvider>
      </body>
    </html>
  );
}
