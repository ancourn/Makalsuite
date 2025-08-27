import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/contexts/AuthContext";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Kaldrix Suite - Enterprise Business Platform",
  description: "Complete business platform with CRM, Mail, Documents, Chat, and Workflow Automation",
  keywords: ["Kaldrix", "CRM", "Business Platform", "Enterprise", "Workflow Automation"],
  authors: [{ name: "Kaldrix Team" }],
  openGraph: {
    title: "Kaldrix Suite",
    description: "Enterprise Business Platform",
    url: "https://kaldrix.com",
    siteName: "Kaldrix",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kaldrix Suite",
    description: "Enterprise Business Platform",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}