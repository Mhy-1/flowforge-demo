'use client';

/**
 * Dashboard Page
 * ==============
 * Library showing saved flows and recent execution history
 */

import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import {
  Copy,
  Download,
  History,
  LayoutDashboard,
  Library,
  Plus,
  Search,
  Trash2,
  Upload,
  Workflow,
} from 'lucide-react';
import { libraryWrite } from '@/lib/library-write';
import { downloadWorkflow } from '@/lib/download';
import { DemoBadge } from '@/components/DemoBadge';
import { Brand } from '@/components/Brand';
import { FlowPreview } from '@/components/FlowPreview';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  getLibrarySnapshot,
  subscribeToLibrary,
  createFlow,
  deleteFlow,
  duplicateFlow,
  exportFlow,
  initializeMockData,
} from '@/lib/mock-db';
import { ImportFlowDialog } from '@/components/ImportFlowDialog';

const getServerLibrarySnapshot = () => null;
// Imports update the library through the storage subscription.
const handleImported = () => {};

const statusLabels: Record<string, string> = {
  cancelled: 'ملغى',
  completed: 'مكتمل',
  success: 'نجاح',
  failed: 'فشل',
  running: 'قيد التشغيل',
  pending: 'معلق',
};

function RunStatus({ status }: { status: string }) {
  return (
    <span className="runStatus" data-state={status === 'completed' ? 'success' : status}>
      <i />
      {statusLabels[status] || status}
    </span>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const library = useSyncExternalStore(subscribeToLibrary, getLibrarySnapshot, getServerLibrarySnapshot);
  const [warning, setWarning] = useState('');
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    void libraryWrite(initializeMockData);
  }, []);

  const handleCreateFlow = useCallback(async () => {
    const newFlow = await libraryWrite(() =>
      createFlow({
        name: 'مسار جديد',
        description: '',
        nodes: [],
        edges: [],
        settings: {},
        status: 'draft',
      }),
    );
    router.push(`/editor/${newFlow.id}`);
  }, [router]);

  const handleDeleteFlow = useCallback(async (flowId: string, updatedAt: string, name: string) => {
    if (!confirm('حذف «' + name + '» وسجل تشغيله من هذا المتصفح؟')) return;
    const deleted = await libraryWrite(() => deleteFlow(flowId, updatedAt));
    setWarning(deleted ? '' : 'تغيّر المسار في تبويب آخر. راجع أحدث نسخة قبل تأكيد الحذف مجددًا.');
  }, []);

  const handleDuplicateFlow = useCallback((flowId: string) => {
    void libraryWrite(() => duplicateFlow(flowId));
  }, []);

  const handleExportFlow = useCallback(
    (flowId: string) => {
      const json = exportFlow(flowId);
      if (!json) return;
      const flow = library?.flows.find((f) => f.id === flowId);
      if (!flow?.nodes.length) {
        setWarning('افتح المسار وأضف عقدة قبل التصدير.');
        return;
      }
      downloadWorkflow(flow?.name || 'flow', json);
    },
    [library],
  );

  if (!library) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  const { flows, runs } = library;

  // Filter flows by search
  const filteredFlows = flows.filter((flow) =>
    flow.name.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );

  const startedAt = (run: (typeof runs)[number]) => Date.parse(run.startedAt || run.createdAt);
  const newestRuns = [...runs].sort((a, b) => startedAt(b) - startedAt(a));

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ar-SA', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="libraryPage">
      <header className="libraryHeader">
        <Link href="/?lang=ar" className="brand" aria-label="FlowForge" dir="ltr">
          <Brand />
        </Link>
        <nav aria-label="مساحة العمل">
          <Link href="/?lang=ar&view=dash">
            <LayoutDashboard size={16} />
            الطلبات
          </Link>
          <Link href="/?lang=ar&view=edit">
            <Workflow size={16} />
            المحرّر
          </Link>
          <Link href="/?lang=ar&view=history">
            <History size={16} />
            سجل التشغيل
          </Link>
          <Link href="/library" aria-current="page">
            <Library size={16} />
            مكتبة المسارات
          </Link>
        </nav>
        <DemoBadge />
      </header>

      {warning && (
        <div role="alert" className="conflict">
          {warning}
          <button onClick={() => setWarning('')}>إغلاق</button>
        </div>
      )}
      <main>
        <div className="libraryIntro">
          <div>
            <h1>مكتبة المسارات</h1>
            <p>افتح مثالًا أو ابنِ مسارك من الصفر. تُحفظ المسارات في هذا المتصفح فقط.</p>
          </div>
          <button
            className="secondary"
            aria-label="استيراد مسار"
            onClick={() => setShowImportDialog(true)}
          >
            <Upload size={16} />
            استيراد
          </button>
          <button className="primary" aria-label="مسار جديد" onClick={handleCreateFlow}>
            <Plus size={17} />
            مسار جديد
          </button>
        </div>
        <div className="libraryColumns">
          {/* Flows Section */}
          <section>
            <div className="sectionHead">
              <h2>
                مساراتك <bdi>{flows.length}</bdi>
              </h2>
              <label className="librarySearch">
                <Search size={16} aria-hidden="true" />
                <input
                  type="text"
                  placeholder="البحث في المسارات..."
                  aria-label="البحث في المسارات"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </label>
            </div>

            {filteredFlows.length === 0 && searchQuery.trim() ? (
              <div className="emptySearch">
                <h3>لا توجد نتائج مطابقة</h3>
                <p>جرّب اسمًا آخر أو اعرض كل المسارات.</p>
                <button onClick={() => setSearchQuery('')}>مسح البحث</button>
              </div>
            ) : filteredFlows.length === 0 ? (
              <div className="emptySearch">
                <h3>لا توجد مسارات بعد</h3>
                <p>أنشئ مسارك الأول أو استورد ملف JSON.</p>
                <button onClick={handleCreateFlow}>إنشاء مسار</button>
              </div>
            ) : (
              <div className="libraryList">
                {filteredFlows.map((flow) => {
                  const lastRun = newestRuns.find((run) => run.flowId === flow.id);
                  const runCount = runs.filter((run) => run.flowId === flow.id).length;

                  return (
                    <div key={flow.id} className="libraryItem">
                      <Link href={`/editor/${flow.id}`} title={flow.name}>
                        <FlowPreview nodes={flow.nodes} edges={flow.edges} />
                        <h3>{flow.name}</h3>
                        <p>
                          عدد العقد {flow.nodes.length} · الوصلات {flow.edges.length} · نتائج محفوظة{' '}
                          {runCount}
                        </p>
                      </Link>
                      <div className="itemFoot">
                        {lastRun && <RunStatus status={lastRun.status} />}
                        <small>آخر تحديث {formatDate(flow.updatedAt)}</small>
                        <button
                          onClick={() => handleExportFlow(flow.id)}
                          aria-label={'تصدير ' + flow.name}
                          title="تصدير"
                        >
                          <Download size={16} />
                        </button>
                        <button
                          onClick={() => handleDuplicateFlow(flow.id)}
                          aria-label={'تكرار ' + flow.name}
                          title="تكرار"
                        >
                          <Copy size={16} />
                        </button>
                        <button
                          className="danger"
                          onClick={() => handleDeleteFlow(flow.id, flow.updatedAt, flow.name)}
                          aria-label={'حذف ' + flow.name}
                          title="حذف"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Runs Section */}
          <section>
            <div className="sectionHead">
              <h2>
                التشغيلات الأخيرة <bdi>{runs.length}</bdi>
              </h2>
            </div>

            {runs.length === 0 ? (
              <p className="emptySearch">شغّل أي مسار لتظهر نتيجته هنا.</p>
            ) : (
              <div className="runList">
                {newestRuns.slice(0, 5).map((run) => {
                  const flow = flows.find((f) => f.id === run.flowId);

                  return (
                    <div key={run.id} data-run={run.id}>
                      <div className="runHead">
                        <Link href={`/editor/${run.flowId}`} title="فتح المسار الحالي">
                          {flow?.name || 'مسار غير معروف'}
                        </Link>
                        <RunStatus status={run.status} />
                      </div>
                      <div className="runMeta">
                        <span>{formatDate(run.startedAt || run.createdAt)}</span>
                        {typeof run.durationMs === 'number' && (
                          <bdi dir="ltr" title={run.durationMs + ' ms'}>
                            {(run.durationMs / 1000).toFixed(1)} s
                          </bdi>
                        )}
                      </div>
                      <button
                        className="historyToggle"
                        aria-expanded={detail === run.id}
                        onClick={() => setDetail(detail === run.id ? null : run.id)}
                      >
                        {detail === run.id ? 'إخفاء التفاصيل' : 'تفاصيل التشغيل'}{' '}
                        <bdi>{run.id.startsWith('run-') ? 'مثال' : null}</bdi>
                      </button>
                      {detail === run.id && (
                        <div className="historyTrace">
                          <strong>
                            <bdi>{run.flowName}</bdi>
                          </strong>
                          <small>
                            <bdi dir="ltr">
                              {new Date(run.startedAt ?? run.createdAt)
                                .toISOString()
                                .replace('T', ' ')
                                .replace('Z', ' UTC')}
                            </bdi>
                            {' · '}
                            <bdi dir="ltr">{run.durationMs == null ? '—' : run.durationMs + ' ms'}</bdi>
                          </small>
                          {!run.logs.length && <p>لا تتوفر تفاصيل لهذا التشغيل.</p>}
                          <ol>
                            {run.logs.map((log) => (
                              <li key={log.id} className={log.level === 'error' ? 'text-error' : ''}>
                                <bdi dir="ltr">
                                  {Date.parse(log.createdAt) -
                                    Date.parse(run.startedAt || run.createdAt)}{' '}
                                  ms
                                </bdi>
                                <span>{log.message}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Import Dialog */}
      <ImportFlowDialog
        isOpen={showImportDialog}
        onClose={() => setShowImportDialog(false)}
        onImported={handleImported}
      />
    </div>
  );
}
