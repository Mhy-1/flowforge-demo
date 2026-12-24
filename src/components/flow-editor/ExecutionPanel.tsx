'use client';

/**
 * Execution Panel Component
 * =========================
 * Bottom panel showing real-time execution logs and status
 */

import { useState, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import type { ExecutionLog, Run } from '@/types';

interface ExecutionPanelProps {
  isRunning: boolean;
  currentRun: Run | null;
  logs: ExecutionLog[];
  onClear: () => void;
  className?: string;
}

export function ExecutionPanel({
  isRunning,
  currentRun,
  logs,
  onClear,
  className,
}: ExecutionPanelProps) {
  // Default collapsed on small/medium screens to leave room for the canvas; expanded on desktop
  const [isExpanded, setIsExpanded] = useState(
    () => isRunning || typeof window === 'undefined' || window.innerWidth >= 1024,
  );
  const [wasRunning, setWasRunning] = useState(isRunning);
  const [height, setHeight] = useState(() =>
    typeof window === 'undefined' ? 200 : Math.min(200, Math.round(window.innerHeight * 0.3)),
  );
  const logsEndRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);

  // Expand on run start and allow the logs to be collapsed during the run.
  if (isRunning !== wasRunning) {
    setWasRunning(isRunning);
    if (isRunning) {
      setIsExpanded(true);
    }
  }

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (logsEndRef.current && isExpanded) {
      const list = logsEndRef.current.parentElement;
      if (list) list.scrollTop = list.scrollHeight;
    }
  }, [logs, isExpanded]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;

    const startY = e.clientY;
    const startHeight = height;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDragging.current) return;
      const deltaY = startY - moveEvent.clientY;
      const newHeight = Math.min(Math.max(startHeight + deltaY, 110), window.innerHeight * 0.65);
      setHeight(newHeight);
    };

    const handleMouseUp = () => {
      isDragging.current = false;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const getLogLevelStyles = (level: ExecutionLog['level']) => {
    switch (level) {
      case 'error':
        return 'text-error bg-error/10';
      case 'warn':
        return 'text-warning bg-warning/10';
      case 'info':
        return 'text-[#9cc9fb] bg-[#82bfff]/10';
      case 'debug':
        return 'text-text-muted bg-text-muted/10';
      default:
        return 'text-text-muted bg-text-muted/10';
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ar-SA', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    });
  };

  return (
    <div
      className={cn(
        'executionPanel border-t border-border bg-surface flex flex-col shrink-0',
        className,
      )}
      style={{ height: isExpanded ? height : 52 }}
    >
      {/* Resize Handle - mouse-drag only, hidden on touch/mobile widths */}
      {isExpanded && (
        <div
          className="hidden lg:block h-1 cursor-ns-resize hover:bg-primary/50 transition-colors"
          onMouseDown={handleMouseDown}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border-subtle">
        <div className="flex items-center gap-3">
          <button
            aria-expanded={isExpanded}
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-2 text-sm font-medium text-text hover:text-primary transition-colors"
          >
            <svg
              className={cn('w-4 h-4 transition-transform', isExpanded && 'rotate-180')}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
            </svg>
            <span>سجل التشغيل</span>
          </button>

          {isRunning && (
            <div className="flex items-center gap-1.5 text-xs text-warning">
              <span className="w-2 h-2 bg-warning rounded-full animate-pulse" />
              <span>قيد التشغيل</span>
            </div>
          )}

          {!isRunning && currentRun && (
            <span
              className={cn(
                'text-xs px-2 py-0.5 rounded',
                currentRun.status === 'success' || currentRun.status === 'completed'
                  ? 'text-success bg-success/10'
                  : 'text-error bg-error/10',
              )}
            >
              {currentRun.status === 'success' || currentRun.status === 'completed' ? 'مكتمل' : 'فشل'}
            </span>
          )}

          <span className="text-xs text-text-muted">{logs.length} سجل</span>
        </div>

        <button
          onClick={onClear}
          title="مسح العرض فقط"
          disabled={isRunning || logs.length === 0}
          className="text-xs text-text-muted hover:text-text disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          مسح
        </button>
      </div>

      {/* Logs */}
      {isExpanded && (
        <div
          tabIndex={0}
          role="region"
          aria-label="سجل التشغيل"
          className="flex-1 overflow-auto font-mono text-xs p-2 space-y-0.5"
        >
          {logs.length === 0 ? (
            <div className="flex items-center justify-center h-full font-sans text-sm text-text-muted">
              <p>لا توجد سجلات بعد. قم بتشغيل المسار لرؤية سجلات التشغيل.</p>
            </div>
          ) : (
            <>
              {logs.map((log, index) => (
                <div
                  key={index}
                  className="logEntry flex items-start gap-3 px-2 py-1 rounded hover:bg-surface-hover"
                >
                  <span className="text-text-muted shrink-0">{formatTimestamp(log.timestamp)}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded text-xs uppercase font-medium shrink-0',
                      getLogLevelStyles(log.level),
                    )}
                  >
                    {log.level}
                  </span>
                  {log.nodeId && (
                    <span className="text-primary shrink-0">[{log.nodeId.slice(0, 8)}]</span>
                  )}
                  <span className="text-text flex-1 break-words">{log.message}</span>
                </div>
              ))}
              <div ref={logsEndRef} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
