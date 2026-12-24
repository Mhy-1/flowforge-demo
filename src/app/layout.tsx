import type { Metadata, Viewport } from 'next';
import { arabic, display, mono, sans } from './fonts';
import './globals.css';

const description =
  'Run a fictional order, take the carrier offline and retry. The stock is reserved once and the parcel ships once.';

export const metadata: Metadata = {
  metadataBase: new URL('https://flowforge-demo.vercel.app'),
  title: 'FlowForge · Reserve once, ship once',
  description,
  openGraph: { type: 'website', siteName: 'FlowForge', title: 'FlowForge · Reserve once, ship once', description },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#f3f3ef' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={[sans, mono, display, arabic].map((font) => font.variable).join(' ')}>
      <body>{children}</body>
    </html>
  );
}
