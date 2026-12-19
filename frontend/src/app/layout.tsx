import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/providers/AuthProvider";
import "./globals.scss";
export const metadata: Metadata = { title: "SAANE Business Platform", description: "An integrated modular business management platform by SAANE Technologies." };
export default function RootLayout({ children }: { children: ReactNode }) { return <html lang="en"><body><AuthProvider>{children}</AuthProvider></body></html>; }
