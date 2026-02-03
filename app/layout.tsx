import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "语音转录应用",
  description: "使用AI进行语音转文字",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
