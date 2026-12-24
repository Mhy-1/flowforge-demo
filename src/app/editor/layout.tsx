import LibraryShell from '@/components/LibraryShell';
export const metadata = { title: 'FlowForge · المنشئ' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <LibraryShell>{children}</LibraryShell>;
}
