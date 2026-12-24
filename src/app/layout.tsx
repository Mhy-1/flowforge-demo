import type { Metadata } from 'next';
import './globals.css';

const description =
  'Step through a simulated order, change the inventory, retry a failed shipment and inspect each decision in the browser.';

export const metadata: Metadata = {
  metadataBase: new URL('https://flowforge-demo.vercel.app'),
  title: 'FlowForge · Workflow studio',
  description,
  openGraph: { type: 'website', siteName: 'FlowForge', title: 'FlowForge · Workflow studio', description },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" className="dark">
      <body>{children}</body>
    </html>
  );
}
