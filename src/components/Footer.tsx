'use client';

import { usePathname } from 'next/navigation';

export function Footer() {
  const pathname = usePathname();

  // The editor is a fixed full-screen (h-screen) app view; a footer appended
  // after it would add extra height below the viewport and enable a stray
  // page-level scroll that reveals a sliver of footer under the canvas.
  if (pathname?.startsWith('/editor')) {
    return null;
  }

  return (
    <footer className="fineLine">
      <span>مسارات تجريبية ونتائج محاكاة. لا يُرسل شيء خارج هذا المتصفح.</span>
      <a href="https://mdajam.com" target="_blank" rel="noopener noreferrer">
        مشاري دعجم
      </a>
    </footer>
  );
}
