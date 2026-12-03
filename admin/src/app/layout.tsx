import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ramoli Dealers Private Limited | Admin Verification Portal",
  description:
    "Internal Admin Dashboard for reviewing Personal Loan applications and verifying customer documents.",
  icons: {
    icon: "/favicon.png",
    apple: "/favicon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN">
      <body className="min-h-screen bg-[#fffdf7] text-slate-800 antialiased">
        {children}
      </body>
    </html>
  );
}
