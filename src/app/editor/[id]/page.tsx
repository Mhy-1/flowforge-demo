'use client';

/**
 * Flow Editor Page
 * ================
 * Main visual editor for creating and editing flows
 */

import { use, useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type ReactFlowInstance,
} from '@xyflow/react';
import {
  getFlow,
  updateFlow,
  serializeFlow,
  getFlowRuns,
  createFlow,
  initializeMockData,
} from '@/lib/mock-db';
import { fromReactFlowEdges, toReactFlowEdges } from '@/components/flow-editor/types';
import { StepStrip } from '@/components/flow-editor/StepStrip';
import { Modal } from '@/components/Modal';
import { libraryWrite } from '@/lib/library-write';
import { downloadWorkflow } from '@/lib/download';
import { executeMockFlow } from '@/lib/mock-executor';
import { allNodeDefinitions } from '@/data/node-definitions';
import {
  FlowCanvas,
  FlowToolbar,
  NodePalette,
  NodeConfigPanel,
  ExecutionPanel,
} from '@/components/flow-editor';
import { ImportFlowDialog } from '@/components/ImportFlowDialog';
import type { FlowEditorNode, FlowEditorEdge, FlowNodeData } from '@/components/flow-editor/types';
import { linksTaken } from '@/lib/run-trace';
import type { Flow, Run, ExecutionLog, LogEntry, NodeDefinition } from '@/types';

/** Which mobile bottom sheet (if any) is currently open. Desktop ignores this entirely. */
type MobileSheet = 'none' | 'palette' | 'config';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function EditorPage({ params }: PageProps) {
  const flowId = use(params).id;
  return <Builder key={flowId} flowId={flowId} />;
}

// In-tab drafts survive App Router navigation, independently of persistent workflows.
const openDrafts = new Map<string, Flow>();

function Builder({ flowId }: { flowId: string }) {
  const router = useRouter();
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState(false);
  const [confirmBack, setConfirmBack] = useState(false);
  const [lastRun, setLastRun] = useState<Run | null>(null);
  const [pendingImport, setPendingImport] = useState<Flow | null>(null);
  const baseline = useRef('');
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.current?.abort();
    };
  }, []);

  // Flow state
  const [flow, setFlow] = useState<Flow | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowEditorNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEditorEdge>([]);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance<
    FlowEditorNode,
    FlowEditorEdge
  > | null>(null);

  // UI state
  const [selectedNode, setSelectedNode] = useState<FlowEditorNode | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>('none');

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [currentRun, setCurrentRun] = useState<Run | null>(null);
  const [executionLogs, setExecutionLogs] = useState<ExecutionLog[]>([]);
  // The links as they were when the run began, and what it has logged since. Links drawn later stay bare.
  const [trail, setTrail] = useState<{ edges: Flow['edges']; logs: LogEntry[] }>({ edges: [], logs: [] });
  const taken = useMemo(() => linksTaken(trail.edges, trail.logs), [trail]);

  // Node definitions map
  const allNodeDefinitionsMap = useMemo(() => {
    const map = new Map();
    allNodeDefinitions.forEach((def) => map.set(def.id, def));
    return map;
  }, []);

  // Load flow on mount
  useEffect(() => {
    let mounted = true;
    void libraryWrite(initializeMockData).then(() => {
      if (!mounted) return;
      const cached = openDrafts.get(flowId);
      const loadedFlow = cached ?? getFlow(flowId);
      if (!loadedFlow) {
        router.replace('/library');
        return;
      }

      setFlow(loadedFlow);
      baseline.current = loadedFlow.updatedAt;
      setLastRun(getFlowRuns(flowId)[0] ?? null);

      // Keep the saved category and the executable node type distinct.
      const rfNodes: FlowEditorNode[] = loadedFlow.nodes.map((node) => ({
        id: node.id,
        type: node.data.category,
        position: node.position,
        data: {
          nodeType: node.data.nodeType,
          label: node.data.label,
          category: node.data.category,
          icon: node.data.icon,
          properties: node.data.properties || {},
        },
      }));

      const rfEdges = toReactFlowEdges(loadedFlow.edges).map((edge) => ({
        ...edge,
        type: 'default',
      }));
      setNodes(rfNodes);
      setEdges(rfEdges);
      setHasUnsavedChanges(!!cached);
      if (cached) setNotice('استعدنا مسودة غير محفوظة من هذا التبويب.');
    });
    return () => {
      mounted = false;
    };
  }, [flowId, router, setNodes, setEdges]);

  // Unsaved changes are flagged explicitly at each real mutation site below
  // (node/edge changes, connections, additions, property edits, renames)
  // rather than via a generic effect watching nodes/edges — watching the
  // whole arrays fired the moment the flow's own nodes were first loaded,
  // marking a freshly opened, untouched flow as "unsaved".
  const handleNodesChange = useCallback(
    (changes: NodeChange<FlowEditorNode>[]) => {
      onNodesChange(changes);
      if (changes.some((c) => c.type === 'remove' && c.id === selectedNode?.id)) {
        setSelectedNode(null);
        setMobileSheet('none');
      }
      if (changes.some((c) => c.type !== 'select' && c.type !== 'dimensions')) {
        setHasUnsavedChanges(true);
      }
    },
    [onNodesChange, selectedNode?.id],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange<FlowEditorEdge>[]) => {
      onEdgesChange(changes);
      if (changes.some((c) => c.type !== 'select')) {
        setHasUnsavedChanges(true);
      }
    },
    [onEdgesChange],
  );

  // Handle node connection
  const handleConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) => addEdge({ ...connection, type: 'default' }, eds));
      setHasUnsavedChanges(true);
    },
    [setEdges],
  );

  // Handle node selection
  const handleNodeClick = useCallback((node: FlowEditorNode) => {
    setSelectedNode(node);
    // On mobile/tablet the config panel lives in a bottom sheet instead of the sidebar
    if (window.innerWidth < 1024) setMobileSheet('config');
  }, []);

  // Handle pane click (deselect)
  const handlePaneClick = useCallback(() => {
    setSelectedNode(null);
    setMobileSheet('none');
  }, []);

  // Close whichever mobile bottom sheet is open
  const closeMobileSheet = useCallback(() => {
    setMobileSheet('none');
  }, []);

  // Handle adding new node
  const handleNodeAdd = useCallback(
    (nodeType: string, position: { x: number; y: number }, data: FlowNodeData) => {
      const newNode: FlowEditorNode = {
        id: `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        type: nodeType,
        position,
        data,
      };
      setNodes((nds) => [...nds, newNode]);
      setHasUnsavedChanges(true);
    },
    [setNodes],
  );

  // Keyboard, click and touch share the same placement path.
  const insertNode = useCallback(
    (definition: NodeDefinition) => {
      const bounds = document.querySelector('.react-flow')?.getBoundingClientRect();
      const center =
        reactFlowInstance && bounds
          ? reactFlowInstance.screenToFlowPosition({
              x: bounds.left + bounds.width / 2,
              y: bounds.top + bounds.height / 2,
            })
          : { x: 250, y: 200 };
      const position = { x: center.x - 102, y: center.y - 46 };
      while (
        nodes.some(
          (n) => Math.abs(n.position.x - position.x) < 215 && Math.abs(n.position.y - position.y) < 114,
        )
      )
        position.y += 128;
      handleNodeAdd(definition.category, position, {
        nodeType: definition.id,
        label: definition.name,
        category: definition.category,
        icon: definition.icon,
        properties: { ...definition.defaults },
      });
      setMobileSheet('none');
      if (reactFlowInstance && bounds) {
        const zoom = reactFlowInstance.getZoom();
        void reactFlowInstance.setCenter(position.x + 102, position.y + 46, {
          zoom: Math.min(zoom, 1.25),
        });
      }
    },
    [reactFlowInstance, nodes, handleNodeAdd],
  );

  // Handle property change
  const handlePropertyChange = useCallback(
    (nodeId: string, propertyName: string, value: unknown) => {
      setNodes((nds) =>
        nds.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                data: {
                  ...node.data,
                  properties: {
                    ...node.data.properties,
                    [propertyName]: value,
                  },
                },
              }
            : node,
        ),
      );

      // Update selected node if it's the one being edited
      setSelectedNode((prev) =>
        prev?.id === nodeId
          ? {
              ...prev,
              data: {
                ...prev.data,
                properties: {
                  ...prev.data.properties,
                  [propertyName]: value,
                },
              },
            }
          : prev,
      );
      setHasUnsavedChanges(true);
    },
    [setNodes],
  );

  // Handle name change
  const handleNameChange = useCallback((name: string) => {
    setFlow((prev) => (prev ? { ...prev, name } : prev));
    setHasUnsavedChanges(true);
  }, []);

  const draft = useCallback(
    (draftName?: string): Flow => {
      if (!flow) throw new Error('لم يكتمل تحميل المسار.');
      const originalNodes = new Map(flow.nodes.map((node) => [node.id, node]));
      const originalEdges = new Map(flow.edges.map((edge) => [edge.id, edge]));
      return {
        ...flow,
        name: draftName ?? flow.name,
        nodes: nodes.map((node) => ({
          ...originalNodes.get(node.id),
          id: node.id,
          type: originalNodes.get(node.id)?.type ?? node.type ?? node.data.category,
          position: node.position,
          data: {
            ...originalNodes.get(node.id)?.data,
            nodeType: node.data.nodeType,
            label: node.data.label,
            category: node.data.category,
            icon: node.data.icon,
            properties: node.data.properties,
          },
          label: originalNodes.has(node.id) ? originalNodes.get(node.id)?.label : node.data.label,
        })),
        edges: fromReactFlowEdges(edges).map((edge) => ({ ...originalEdges.get(edge.id), ...edge })),
      };
    },
    [flow, nodes, edges],
  );

  useEffect(() => {
    if (!flow) return;
    if (hasUnsavedChanges) openDrafts.set(flowId, draft());
    else openDrafts.delete(flowId);
  }, [draft, flow, flowId, hasUnsavedChanges]);
  const saving = useRef(false);
  const handleSave = useCallback(
    async (draftName?: string): Promise<boolean> => {
      if (!flow || active.current || saving.current) return false;
      saving.current = true;
      const candidate = draft(draftName);
      if (draftName && draftName !== flow.name) {
        setFlow(candidate);
        setHasUnsavedChanges(true);
      }
      setIsSaving(true);
      try {
        const { current, saved } = await libraryWrite(() => {
          const current = getFlow(flow.id);
          const saved =
            current?.updatedAt !== baseline.current
              ? null
              : hasUnsavedChanges || draftName
                ? updateFlow(flow.id, candidate, baseline.current)
                : current;
          return { current, saved };
        });
        if (!saved) {
          setNotice(
            current
              ? 'تغيّر هذا المسار في تبويب آخر. احتفظ بمسودتك كنسخة مستقلة أو صدّرها.'
              : 'حُذف المسار من المكتبة. يمكنك حفظ مسودتك كنسخة أو تصديرها.',
          );
          setConflict(true);
          return false;
        }
        baseline.current = saved.updatedAt;
        openDrafts.delete(saved.id);
        setFlow(saved);
        setHasUnsavedChanges(false);
        setConflict(false);
        setNotice('');
        return true;
      } catch {
        setNotice('تعذّر حفظ المسار. صدّر المسودة للاحتفاظ بالتعديلات.');
        return false;
      } finally {
        saving.current = false;
        setIsSaving(false);
      }
    },
    [flow, draft, hasUnsavedChanges],
  );

  async function saveCopy() {
    const copy = draft();
    try {
      const saved = await libraryWrite(() =>
        createFlow({
          name: copy.name + ' (نسخة)',
          description: copy.description,
          nodes: copy.nodes,
          edges: copy.edges,
          settings: copy.settings,
          status: 'draft',
        }),
      );
      openDrafts.delete(copy.id);
      setHasUnsavedChanges(false);
      router.replace('/editor/' + saved.id);
    } catch {
      setNotice('تعذّر حفظ النسخة. صدّر المسودة للاحتفاظ بها.');
    }
  }
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const saveShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!showImportDialog && hasUnsavedChanges) handleSave();
      }
    };
    window.addEventListener('keydown', saveShortcut);
    return () => window.removeEventListener('keydown', saveShortcut);
  }, [handleSave, hasUnsavedChanges, showImportDialog]);

  // Run flow
  const handleRun = useCallback(async () => {
    if (!flow || isRunning) return;

    if (!(await handleSave()) || !mounted.current) return;
    const controller = new AbortController();
    active.current = controller;

    setNotice('');
    setIsRunning(true);
    setExecutionLogs([]);
    setTrail({ edges: getFlow(flow.id)?.edges ?? [], logs: [] });
    setCurrentRun(null);
    setNodes((nds) =>
      nds.map((node) => ({
        ...node,
        data: { ...node.data, isExecuting: false, executionStatus: undefined },
      })),
    );

    try {
      await executeMockFlow(
        flow.id,
        {
          onNodeStart: (nodeId) => {
            // Highlight executing node
            setNodes((nds) =>
              nds.map((n) => ({
                ...n,
                data: {
                  ...n.data,
                  isExecuting: n.id === nodeId,
                  executionStatus: n.id === nodeId ? 'running' : n.data.executionStatus,
                },
              })),
            );
          },
          onNodeComplete: (nodeId, success) => {
            setNodes((nds) =>
              nds.map((n) => ({
                ...n,
                data: {
                  ...n.data,
                  isExecuting: false,
                  executionStatus:
                    n.id === nodeId ? (success ? 'success' : 'error') : n.data.executionStatus,
                },
              })),
            );
          },
          onLog: (log) => {
            setTrail((prev) => ({ ...prev, logs: [...prev.logs, log] }));
            setExecutionLogs((prev) => [
              ...prev,
              {
                timestamp: log.createdAt,
                level: log.level,
                message: log.message,
                nodeId: log.nodeId,
                data: log.data,
              },
            ]);
          },
          onComplete: (completedRun) => {
            setCurrentRun(completedRun);
            setLastRun(completedRun);
          },
        },
        controller.signal,
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      setNodes((list) =>
        list.map((node) =>
          node.data.isExecuting
            ? { ...node, data: { ...node.data, isExecuting: false, executionStatus: 'error' } }
            : node,
        ),
      );
      setNotice(error instanceof Error ? error.message : 'تعذّر تشغيل المسار.');
      setExecutionLogs((prev) => [
        ...prev,
        {
          timestamp: new Date().toISOString(),
          level: 'error',
          message: `تعذّر التشغيل. ${error instanceof Error ? error.message : 'خطأ غير معروف'}`,
        },
      ]);
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setIsRunning(false);
    }
  }, [flow, isRunning, handleSave, setNodes]);

  function handleExport() {
    if (!flow) return;
    if (!nodes.length) {
      setNotice('أضف عقدة قبل تصدير المسار.');
      return;
    }
    // Export the open draft. Never write through an older tab to obtain a file.
    downloadWorkflow(flow.name, serializeFlow(draft()));
  }
  function handleImported(imported: Flow) {
    if (hasUnsavedChanges) setPendingImport(imported);
    else router.push('/editor/' + imported.id);
  }
  // Clear logs
  const handleClearLogs = useCallback(() => {
    setExecutionLogs([]);
    setCurrentRun(null);
  }, []);

  // Get selected node definition
  function removeNode() {
    if (!selectedNode || !window.confirm('حذف العقدة ووصلاتها من المسودة؟')) return;
    setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
    setEdges((links) =>
      links.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id),
    );
    setSelectedNode(null);
    setHasUnsavedChanges(true);
    setMobileSheet('none');
  }
  const connections = edges
    .filter((e) => e.source === selectedNode?.id || e.target === selectedNode?.id)
    .map((edge) => ({
      id: edge.id,
      name: [
        nodes.find((n) => n.id === edge.source)?.data.label,
        edge.sourceHandle === 'true' ? 'نعم' : edge.sourceHandle === 'false' ? 'لا' : '',
        nodes.find((n) => n.id === edge.target)?.data.label,
      ]
        .filter(Boolean)
        .join(' ← '),
    }));
  function removeLink(id: string) {
    if (!window.confirm('فصل الوصلة في هذه المسودة؟')) return;
    setEdges((list) => list.filter((e) => e.id !== id));
    setHasUnsavedChanges(true);
  }
  const selectedNodeDefinition = selectedNode
    ? allNodeDefinitionsMap.get(selectedNode.data.nodeType)
    : null;

  if (!flow) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <main className="builder h-dvh flex flex-col bg-background">
      <h1 className="sr-only">محرر المسارات. {flow.name}</h1>
      {/* Toolbar */}
      <FlowToolbar
        flow={flow}
        isRunning={isRunning}
        isSaving={isSaving}
        hasUnsavedChanges={hasUnsavedChanges}
        lastRun={lastRun || undefined}
        onSave={handleSave}
        onRun={handleRun}
        onExport={handleExport}
        onImport={() => setShowImportDialog(true)}
        onNameChange={handleNameChange}
        onBack={() => (hasUnsavedChanges || isRunning ? setConfirmBack(true) : router.push('/library'))}
        onAddNodeMobile={() => setMobileSheet('palette')}
      />

      {notice && (
        <div role="alert" className="conflict">
          {notice}
          {conflict && <button onClick={saveCopy}>حفظ نسخة مستقلة</button>}
          <button onClick={() => setNotice('')}>إغلاق</button>
        </div>
      )}
      {(confirmBack || pendingImport) && (
        <Modal
          title={pendingImport ? 'تم استيراد المسار' : 'مغادرة المحرّر'}
          onClose={() => {
            setConfirmBack(false);
            setPendingImport(null);
          }}
        >
          <p>
            {isRunning
              ? 'سيُوقف التشغيل عند المغادرة.'
              : pendingImport
                ? 'حُفظ المسار المستورد في المكتبة. فتحه الآن يتجاهل تعديلاتك غير المحفوظة.'
                : 'لديك تعديلات غير محفوظة. يمكنك العودة لحفظها أو مغادرة المسار دون حفظ.'}
          </p>
          <div className="libraryActions">
            <button
              onClick={() => {
                setConfirmBack(false);
                setPendingImport(null);
              }}
            >
              البقاء في المحرّر
            </button>
            <button
              onClick={() => {
                active.current?.abort();
                openDrafts.delete(flowId);
                setHasUnsavedChanges(false);
                router.push(pendingImport ? '/editor/' + pendingImport.id : '/library');
              }}
            >
              {pendingImport ? 'فتح المستورد' : isRunning ? 'إيقاف ومغادرة' : 'مغادرة دون حفظ'}
            </button>
          </div>
        </Modal>
      )}
      <div className="flex-1 flex overflow-hidden" inert={isRunning || isSaving} aria-busy={isRunning}>
        {/* Node Palette (desktop sidebar) */}
        <NodePalette nodes={allNodeDefinitions} onNodeSelect={insertNode} />

        {/* Flow Canvas */}
        <FlowCanvas
          nodes={nodes}
          edges={edges}
          nodeDefinitions={allNodeDefinitionsMap}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onConnect={handleConnect}
          onNodeClick={handleNodeClick}
          onPaneClick={handlePaneClick}
          onInit={setReactFlowInstance}
          onNodeAdd={handleNodeAdd}
          locked={isRunning}
          taken={taken}
          className="flex-1"
        />

        {/* Node Config Panel (desktop sidebar) */}
        <NodeConfigPanel
          node={selectedNode}
          nodeDefinition={selectedNodeDefinition}
          onPropertyChange={handlePropertyChange}
          onRemove={removeNode}
          connections={connections}
          removeLink={removeLink}
          onClose={() => setSelectedNode(null)}
        />
      </div>

      <StepStrip
        nodes={nodes}
        selected={selectedNode?.id}
        disabled={isRunning || isSaving}
        onInspect={handleNodeClick}
      />
      {/* Execution Panel */}
      <ExecutionPanel
        isRunning={isRunning}
        currentRun={currentRun}
        logs={executionLogs}
        onClear={handleClearLogs}
      />

      {mobileSheet !== 'none' && (
        <Modal
          title={mobileSheet === 'palette' ? 'إضافة عقدة' : 'تفاصيل العقدة'}
          onClose={closeMobileSheet}
          sheet
        >
          {mobileSheet === 'palette' ? (
            <NodePalette nodes={allNodeDefinitions} variant="sheet" onNodeSelect={insertNode} />
          ) : (
            <NodeConfigPanel
              variant="sheet"
              node={selectedNode}
              nodeDefinition={selectedNodeDefinition}
              onPropertyChange={handlePropertyChange}
              onRemove={removeNode}
              connections={connections}
              removeLink={removeLink}
              onClose={closeMobileSheet}
            />
          )}
        </Modal>
      )}

      {/* Import Dialog */}
      <ImportFlowDialog
        isOpen={showImportDialog}
        onClose={() => setShowImportDialog(false)}
        onImported={handleImported}
      />
    </main>
  );
}
