'use client';

/**
 * Flow Canvas Component
 * =====================
 * Main React Flow canvas with zoom, pan, minimap, and connection handling
 */

import { useCallback, useMemo, useRef, useEffect, useState, type DragEvent } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  Panel,
  type ReactFlowInstance,
  type Connection,
  type OnEdgesChange,
  type OnNodesChange,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { cn } from '@/lib/utils';
import { nodeTypes } from './custom-nodes';
import { type FlowEditorNode, type FlowEditorEdge, type FlowNodeData } from './types';
import type { NodeDefinition } from '@/types';

type FlowInstance = ReactFlowInstance<FlowEditorNode, FlowEditorEdge>;

interface FlowCanvasProps {
  nodes: FlowEditorNode[];
  edges: FlowEditorEdge[];
  nodeDefinitions: Map<string, NodeDefinition>;
  onNodesChange: OnNodesChange<FlowEditorNode>;
  onEdgesChange: OnEdgesChange<FlowEditorEdge>;
  onConnect: (connection: Connection) => void;
  onNodeClick: (node: FlowEditorNode) => void;
  onPaneClick: () => void;
  onInit: (instance: FlowInstance) => void;
  onNodeAdd: (nodeType: string, position: { x: number; y: number }, data: FlowNodeData) => void;
  className?: string;
  locked?: boolean;
  /** Links the latest run went through. */
  taken: Set<string>;
}

export function FlowCanvas({
  nodes,
  edges,
  nodeDefinitions,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onNodeClick,
  onPaneClick,
  onInit,
  onNodeAdd,
  className,
  locked = false,
  taken,
}: FlowCanvasProps) {
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const reactFlowInstance = useRef<FlowInstance | null>(null);

  // An empty editor has no graph to fit. Auto-fitting its first drop moves it away from the pointer.
  const [fitOnLoad] = useState(() => nodes.length > 0);
  useEffect(() => {
    const wrapper = reactFlowWrapper.current;
    if (!wrapper) return;
    let width = wrapper.clientWidth,
      height = wrapper.clientHeight;
    const observer = new ResizeObserver(() => {
      if (
        !wrapper.clientWidth ||
        (wrapper.clientWidth === width && (window.innerWidth >= 1024 || height === wrapper.clientHeight))
      )
        return;
      height = wrapper.clientHeight;
      width = wrapper.clientWidth;
      const instance = reactFlowInstance.current;
      if (instance?.getNodes().length) void instance.fitView({ padding: 0.08, maxZoom: 1.15 });
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);
  const handleInit = useCallback(
    (instance: FlowInstance) => {
      reactFlowInstance.current = instance;
      onInit(instance);
    },
    [onInit],
  );

  const handleDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();

      const data = event.dataTransfer.getData('application/reactflow');
      if (!data || !reactFlowInstance.current || !reactFlowWrapper.current) {
        return;
      }

      try {
        const nodeData = JSON.parse(data);
        const { nodeType } = nodeData;

        const position = reactFlowInstance.current.screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });

        const definition = nodeDefinitions.get(nodeType);
        if (!definition) return;
        const { name, icon, category, defaults: defaultProperties } = definition;

        const flowNodeData: FlowNodeData = {
          nodeType,
          label: name,
          category,
          icon,
          properties: { ...defaultProperties },
        };

        onNodeAdd(category, position, flowNodeData);
      } catch (error) {
        console.error('Failed to drop node:', error);
      }
    },
    [nodeDefinitions, onNodeAdd],
  );

  // The same tape as in the studio: laid along every link the run took, torn before a step that failed.
  const tapedEdges = useMemo(() => {
    const failed = new Set(nodes.filter(({ data }) => data.executionStatus === 'error').map(({ id }) => id));
    return edges.map((edge) =>
      taken.has(edge.id) ? { ...edge, className: failed.has(edge.target) ? 'torn' : 'taped' } : edge,
    );
  }, [nodes, edges, taken]);

  const isValidConnection = useCallback(
    (connection: Connection | FlowEditorEdge) => {
      if (connection.source === connection.target) {
        return false;
      }

      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);

      if (!sourceNode || !targetNode) {
        return false;
      }

      if (targetNode.data.category === 'trigger') {
        return false;
      }

      // Prevent a new connection from feeding a downstream output back into its input.
      const queue = [connection.target];
      const seen = new Set<string>();
      for (const id of queue) {
        if (id === connection.source) return false;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const edge of edges) if (edge.source === id) queue.push(edge.target);
      }
      return true;
    },
    [nodes, edges],
  );

  return (
    <div
      onKeyDown={(event) => {
        if (locked || event.key !== 'Enter') return;
        const id = (event.target as HTMLElement).closest<HTMLElement>('.react-flow__node')?.dataset.id;
        const node = nodes.find((n) => n.id === id);
        if (node) {
          event.preventDefault();
          onNodeClick(node);
        }
      }}
      ref={reactFlowWrapper}
      className={cn('flex-1 h-full', className)}
    >
      <ReactFlow
        nodes={nodes}
        edges={tapedEdges}
        nodeTypes={nodeTypes as NodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_, node) => onNodeClick(node)}
        onPaneClick={onPaneClick}
        onInit={handleInit}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        isValidConnection={isValidConnection}
        fitView={fitOnLoad}
        minZoom={0.2}
        nodesDraggable={!locked}
        nodesConnectable={!locked}
        elementsSelectable={!locked}
        deleteKeyCode={locked ? null : ['Delete', 'Backspace']}
        fitViewOptions={{ padding: 0.08, maxZoom: 1.15 }}
        defaultEdgeOptions={{
          type: 'default',
          animated: false,
        }}
        proOptions={{ hideAttribution: true }}
        className="bg-background"
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.7} color="#d3d2ca" />

        <Controls
          showZoom={true}
          showFitView={true}
          showInteractive={false}
          position="bottom-right"
          className="!bg-surface !border-border !shadow-lg"
        />

        <MiniMap
          nodeColor="#111113"
          maskColor="rgb(243 243 239 / 0.75)"
          position="bottom-left"
          className="!bg-surface !border-border !shadow-lg"
          style={{ width: 150, height: 100 }}
        />

        {nodes.length === 0 && (
          <Panel position="top-center" className="mt-20 pointer-events-none">
            <div className="text-center p-8 bg-surface rounded-3xl border border-border-subtle">
              <div className="w-16 h-16 rounded-full bg-primary-muted flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-8 h-8 text-primary"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                  />
                </svg>
              </div>
              <h2 className="text-lg font-medium text-text mb-2">ابدأ ببناء مسارك</h2>
              <p className="text-sm text-text-muted max-w-xs">
                <span className="hidden lg:inline">
                  اسحب خطوة من قائمة العقد أو اخترها لإضافتها، ثم اربط الخطوات.
                </span>
                <span className="lg:hidden">اضغط على زر إضافة عقدة، ثم اختر الخطوة الأولى.</span>
              </p>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}
