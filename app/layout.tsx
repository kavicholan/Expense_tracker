import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/teko';
import { APPLY_SAVED_THEME } from '../lib/theme';
import './globals.css';

export const metadata: Metadata = {
  title: 'Expense Tracker',
  description: 'Track daily expenses by card, Google Pay and cash.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eef2f9' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0f1e' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script sets the theme on <html> before React starts, which React would otherwise report.
    <html lang="en-IN" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: APPLY_SAVED_THEME }} />
        {children}
      </body>
    </html>
  );
}
