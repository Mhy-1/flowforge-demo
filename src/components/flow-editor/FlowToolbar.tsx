'use client';

/**
 * Flow Toolbar Component
 * ======================
 * Top toolbar with flow name, save, run, and utility actions
 */

import { useState, useCallback } from 'react';
import { Brand } from '../Brand';
import { DemoBadge } from '../DemoBadge';
import { cn } from '@/lib/utils';
import type { Flow, Run } from '@/types';

interface FlowToolbarProps {
  flow: Flow;
  isRunning: boolean;
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  lastRun?: Run;
  onSave: (draftName?: string) => void;
  onRun: () => void;
  onExport: () => void;
  onImport: () => void;
  onNameChange: (name: string) => void;
  onBack: () => void;
  onAddNodeMobile?: () => void;
  className?: string;
}

export function FlowToolbar({
  flow,
  isRunning,
  isSaving,
  hasUnsavedChanges,
  lastRun,
  onSave,
  onRun,
  onExport,
  onImport,
  onNameChange,
  onBack,
  onAddNodeMobile,
  className,
}: FlowToolbarProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [editName, setEditName] = useState(flow.name);

  const handleNameSubmit = useCallback(() => {
    if (editName.trim() && editName !== flow.name) {
      onNameChange(editName.trim());
    } else {
      setEditName(flow.name);
    }
    setIsEditingName(false);
  }, [editName, flow.name, onNameChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        e.stopPropagation();
        const name = editName.trim() || flow.name;
        setEditName(name);
        onSave(name);
        setIsEditingName(false);
      } else if (e.key === 'Enter') {
        handleNameSubmit();
      } else if (e.key === 'Escape') {
        setEditName(flow.name);
        setIsEditingName(false);
      }
    },
    [handleNameSubmit, flow.name, editName, onSave],
  );

  const getStatusColor = () => {
    if (isRunning) return 'bg-warning';
    if (lastRun?.status === 'success' || lastRun?.status === 'completed') return 'bg-success';
    if (lastRun?.status === 'failed') return 'bg-error';
    return 'bg-text-subtle';
  };

  const getStatusText = () => {
    if (isRunning) return 'جاري التشغيل...';
    if (lastRun?.status === 'success' || lastRun?.status === 'completed') return 'آخر تشغيل: نجاح';
    if (lastRun?.status === 'failed') return 'آخر تشغيل: فشل';
    if (lastRun?.status === 'cancelled') return 'آخر تشغيل ملغى';
    return 'لم يُشغّل بعد';
  };

  return (
    <div
      className={cn(
        'builderToolbar flex items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-3 border-b border-border bg-surface',
        className,
      )}
    >
      {/* Left Section - Back & Flow Name */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <span className="brand hidden xl:flex" dir="ltr">
          <Brand />
        </span>
        <button
          onClick={onBack}
          disabled={isSaving}
          className="flex items-center gap-1.5 shrink-0 text-sm text-text-muted hover:text-text transition-colors p-1.5 -m-1.5 rounded-lg hover:bg-surface-hover"
          aria-label="العودة للوحة التحكم"
        >
          <svg
            className="w-4 h-4 rtl-flip shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          <span className="hidden sm:inline">رجوع</span>
        </button>

        <div className="h-6 w-px bg-border hidden sm:block shrink-0" />

        {isEditingName ? (
          <input
            type="text"
            aria-label="اسم المسار"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={handleNameSubmit}
            onKeyDown={handleKeyDown}
            className="min-w-0 max-w-[55vw] sm:max-w-xs px-2 py-1 text-base sm:text-lg font-medium bg-background border border-border rounded focus:outline-none focus:ring-2 focus:ring-primary text-text"
            autoFocus
          />
        ) : (
          <button
            disabled={isRunning || isSaving}
            onClick={() => {
              setEditName(flow.name);
              setIsEditingName(true);
            }}
            className="flex items-center gap-2 min-w-0 text-base sm:text-lg font-medium text-text hover:text-primary transition-colors group"
          >
            <span className="truncate max-w-[40vw] sm:max-w-xs">{flow.name}</span>
            <svg
              className="hidden sm:block w-4 h-4 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
              />
            </svg>
          </button>
        )}

        {hasUnsavedChanges && (
          <span className="hidden sm:inline shrink-0 text-xs text-warning bg-warning/10 px-2 py-0.5 rounded">
            غير محفوظ
          </span>
        )}
        {hasUnsavedChanges && (
          <span className="sm:hidden shrink-0 w-2 h-2 rounded-full bg-warning" title="غير محفوظ" />
        )}
      </div>

      <DemoBadge />
      {/* Center Section - Status (hidden on small screens to save space) */}
      <div className="hidden xl:flex items-center gap-2 text-sm text-text-muted shrink-0">
        <span className={cn('w-2 h-2 rounded-full', getStatusColor())} />
        <span>{getStatusText()}</span>
      </div>

      {/* Right Section - Actions */}
      <div className="builderActions flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Add Node - mobile/tablet only, desktop already has the node palette sidebar */}
        {onAddNodeMobile && (
          <button
            disabled={isRunning || isSaving}
            onClick={onAddNodeMobile}
            className="lg:hidden flex items-center justify-center w-9 h-9 text-text-muted hover:text-text hover:bg-surface-hover rounded-lg transition-colors"
            title="إضافة عقدة"
            aria-label="إضافة عقدة"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          </button>
        )}

        {/* Import */}
        <button
          disabled={isRunning || isSaving}
          onClick={onImport}
          className="flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-sm text-text-muted hover:text-text hover:bg-surface-hover rounded-lg transition-colors"
          title="استيراد مسار"
          aria-label="استيراد مسار"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
            />
          </svg>
          <span className="hidden lg:inline">استيراد</span>
        </button>

        {/* Export */}
        <button
          onClick={onExport}
          className="flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-sm text-text-muted hover:text-text hover:bg-surface-hover rounded-lg transition-colors"
          title="تصدير مسار"
          aria-label="تصدير مسار"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
            />
          </svg>
          <span className="hidden lg:inline">تصدير</span>
        </button>

        <div className="h-6 w-px bg-border mx-1 hidden sm:block" />

        {/* Save */}
        <button
          onClick={() => onSave()}
          disabled={isRunning || isSaving || !hasUnsavedChanges}
          className={cn(
            'flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 text-sm rounded-lg transition-colors',
            hasUnsavedChanges
              ? 'bg-surface-hover text-text hover:bg-border'
              : 'bg-surface-hover/50 text-text-subtle cursor-not-allowed',
          )}
          aria-label={isSaving ? 'جاري الحفظ' : 'حفظ'}
        >
          {isSaving ? (
            <>
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span className="hidden sm:inline">جاري الحفظ...</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"
                />
              </svg>
              <span className="hidden sm:inline">حفظ</span>
            </>
          )}
        </button>

        {/* Run */}
        <button
          onClick={onRun}
          disabled={isRunning || isSaving}
          className={cn(
            'flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 text-sm rounded-lg transition-colors',
            isRunning
              ? 'bg-warning/15 text-warning cursor-not-allowed'
              : 'bg-primary hover:bg-primary-hover text-white',
          )}
          aria-label={isRunning ? 'جاري التشغيل' : 'تشغيل'}
        >
          {isRunning ? (
            <>
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span className="hidden lg:inline">جاري التشغيل...</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span className="hidden lg:inline">تشغيل</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
