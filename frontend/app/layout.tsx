import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DeviceHub — Device Intelligence Dashboard",
  description: "Cross-Platform Device Monitoring and Analysis Suite",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" />
      </head>
      <body>
        <div className="min-h-screen flex flex-col">
          {children}
        </div>
      </body>
    </html>
  );
}
