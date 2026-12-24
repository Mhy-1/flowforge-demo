import LibraryShell from '@/components/LibraryShell';
export const metadata = { title: 'FlowForge · مكتبة المسارات' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <LibraryShell>{children}</LibraryShell>;
}
