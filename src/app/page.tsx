import Studio from '@/components/studio/Studio';
import '@/components/studio/studio.css';

type Query = Promise<{ lang?: string; view?: string }>;
export default async function Home({ searchParams }: { searchParams: Query }) {
  const { lang, view } = await searchParams;
  return (
    <Studio
      initial={{
        lang: lang === 'ar' ? 'ar' : 'en',
        page: view === 'dash' || view === 'history' ? view : 'edit',
      }}
    />
  );
}
