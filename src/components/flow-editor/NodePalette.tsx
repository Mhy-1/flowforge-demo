'use client';

/**
 * Node Palette Component
 * ======================
 * Sidebar with draggable node types grouped by category
 */

import { useState, useMemo, useCallback, type DragEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { NodeSymbol } from './NodeSymbol';
import { cn } from '@/lib/utils';
import type { NodeDefinition, NodeCategory } from '@/types';
import { categoryColor, categoryConfig } from './types';

interface NodePaletteProps {
  nodes: NodeDefinition[];
  onDragStart?: (event: DragEvent, nodeDefinition: NodeDefinition) => void;
  /** 'sidebar' = desktop panel (default). 'sheet' = mobile bottom-sheet content: full width, tap-to-add instead of drag. */
  variant?: 'sidebar' | 'sheet';
  onNodeSelect?: (nodeDefinition: NodeDefinition) => void;
}

const categoryOrder: NodeCategory[] = ['trigger', 'action', 'logic', 'transform', 'output'];

export function NodePalette({
  nodes,
  onDragStart,
  variant = 'sidebar',
  onNodeSelect,
}: NodePaletteProps) {
  const isSheet = variant === 'sheet';
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<NodeCategory>>(
    new Set(categoryOrder),
  );

  // Group nodes by category
  const groupedNodes = useMemo(() => {
    const groups = new Map<NodeCategory, NodeDefinition[]>();

    for (const category of categoryOrder) {
      groups.set(category, []);
    }

    for (const node of nodes) {
      const category = node.category;
      const existing = groups.get(category) || [];
      groups.set(category, [...existing, node]);
    }

    return groups;
  }, [nodes]);

  // Filter nodes by search query
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) {
      return groupedNodes;
    }

    const query = searchQuery.trim().toLowerCase();
    const filtered = new Map<NodeCategory, NodeDefinition[]>();

    Array.from(groupedNodes.entries()).forEach(([category, categoryNodes]) => {
      const matchingNodes = categoryNodes.filter(
        (node) =>
          node.name.toLowerCase().includes(query) || node.description.toLowerCase().includes(query),
      );

      if (matchingNodes.length > 0) {
        filtered.set(category, matchingNodes);
      }
    });

    return filtered;
  }, [groupedNodes, searchQuery]);

  const toggleCategory = useCallback((category: NodeCategory) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  }, []);

  const handleDragStart = useCallback(
    (event: DragEvent, nodeDefinition: NodeDefinition) => {
      event.dataTransfer.setData(
        'application/reactflow',
        JSON.stringify({
          type: nodeDefinition.category,
          nodeType: nodeDefinition.id,
          name: nodeDefinition.name,
          icon: nodeDefinition.icon,
          category: nodeDefinition.category,
        }),
      );
      event.dataTransfer.effectAllowed = 'move';

      onDragStart?.(event, nodeDefinition);
    },
    [onDragStart],
  );

  return (
    <div
      className={cn(
        'flex-col',
        isSheet ? 'flex w-full' : 'w-64 border-r border-border bg-surface h-full hidden lg:flex',
      )}
    >
      {/* Header */}
      <div className={cn('border-b border-border-subtle', isSheet ? 'px-1 pb-3' : 'p-4')}>
        {!isSheet && <h2 className="text-sm font-medium text-text mb-3">العقد</h2>}

        {/* Search */}
        <div className="relative">
          <svg
            className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            aria-label="البحث في العقد"
            placeholder="البحث في العقد..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (e.target.value.trim()) setExpandedCategories(new Set(categoryOrder));
            }}
            className="w-full pr-9 pl-3 py-2 text-sm bg-background border border-border rounded-lg text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          />
        </div>
      </div>

      {/* Node Categories */}
      <div className={cn(isSheet ? 'px-1 py-2' : 'flex-1 overflow-y-auto p-2')}>
        {categoryOrder.map((category) => {
          const categoryNodes = filteredGroups.get(category);
          if (!categoryNodes || categoryNodes.length === 0) return null;

          const isExpanded = expandedCategories.has(category);
          const config = categoryConfig[category];

          return (
            <div key={category} className="mb-2">
              {/* Category Header */}
              <button
                aria-expanded={isExpanded}
                onClick={() => toggleCategory(category)}
                className="w-full flex items-center gap-2 px-2 py-1.5 text-sm font-medium text-text-muted hover:text-text rounded-md hover:bg-surface-hover transition-colors"
              >
                <ChevronDown
                  size={15}
                  className={cn('transition-transform', !isExpanded && 'rotate-90')}
                  aria-hidden="true"
                />
                <span>{config.label}</span>
                <span className="ms-auto text-xs text-text-muted">{categoryNodes.length}</span>
              </button>

              {/* Category Nodes */}
              {isExpanded && (
                <div className="mt-1 space-y-1">
                  {categoryNodes.map((node) => (
                    <div
                      key={node.id}
                      draggable={!isSheet}
                      onDragStart={!isSheet ? (e) => handleDragStart(e, node) : undefined}
                      role="button"
                      tabIndex={0}
                      aria-label={'إضافة ' + node.name}
                      data-node-type={node.id}
                      onClick={() => onNodeSelect?.(node)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onNodeSelect?.(node);
                        }
                      }}
                      className={cn(
                        'paletteItem flex items-center gap-3 px-2.5 py-2.5 rounded-lg',
                        isSheet
                          ? 'cursor-pointer active:scale-[0.98]'
                          : 'cursor-grab active:cursor-grabbing',
                      )}
                    >
                      <span className="nodeSymbol" style={{ color: categoryColor[category] }}>
                        <NodeSymbol type={node.id} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-text truncate">{node.name}</p>
                        <p className="text-xs text-text-muted line-clamp-2" title={node.description}>
                          {node.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Empty State */}
        {filteredGroups.size === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <p className="text-sm text-text-muted">لم يتم العثور على عقد</p>
            <p className="text-xs text-text-muted mt-1">جرب كلمة بحث مختلفة</p>
          </div>
        )}
      </div>

      {/* Footer Hint */}
      <div className={cn('border-t border-border-subtle', isSheet ? 'px-1 py-3' : 'p-3')}>
        <p className="text-xs text-text-muted text-center">
          {isSheet ? 'اضغط على عقدة لإضافتها إلى المسار' : 'انقر لإضافة عقدة أو اسحبها إلى اللوحة'}
        </p>
      </div>
    </div>
  );
}
