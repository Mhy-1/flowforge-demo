import type { Flow, FlowNode, LogEntry, LogLevel, Run } from '@/types';
import { getFlow, recordCompletedRun } from './mock-db';
import { planWorkflow, previewBranch } from './plan-workflow';
import { generateId } from './utils';
import { libraryWrite } from './library-write';
import { linksTaken } from './run-trace';
import { workflowFile } from './workflow-file';

interface ExecutionCallbacks {
  onLog: (log: LogEntry) => void;
  onNodeStart: (nodeId: string) => void;
  onNodeComplete: (nodeId: string, success: boolean) => void;
  onComplete: (run: Run) => void;
}

interface NodeMessages {
  start: string;
  complete: string;
  level?: LogLevel;
  data?: unknown;
}

const nodeDurationMs = 550;

function abortError() {
  return new DOMException('أُوقفت محاكاة المسار.', 'AbortError');
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw abortError();
}

function waitForNode(signal?: AbortSignal): Promise<void> {
  checkAbort(signal);
  return new Promise((resolve, reject) => {
    function abort() {
      clearTimeout(timer);
      reject(abortError());
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, nodeDurationMs);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

function nodeLabel(node: FlowNode) {
  return node.label || node.data.label;
}

function getNodeExecutionMessages(node: FlowNode): NodeMessages {
  const { nodeType, properties } = node.data;
  switch (nodeType) {
    case 'manual-trigger':
      return {
        start: 'محاكاة التشغيل اليدوي',
        complete: 'اكتملت معاينة مدخلات التشغيل اليدوي',
        data: { passthrough: properties.passthrough ?? true },
      };
    case 'webhook-trigger':
      return {
        start: 'محاكاة وصول طلب Webhook',
        complete: 'اكتملت معاينة طلب Webhook',
        data: { method: properties.method ?? 'POST', path: properties.path ?? '/webhook' },
      };
    case 'schedule-trigger':
      return {
        start: 'معاينة مشغل الجدولة',
        complete: 'اكتملت معاينة إعدادات الجدولة',
        data: { schedule: properties.schedule ?? '0 9 * * *', timezone: properties.timezone ?? 'UTC' },
      };
    case 'http-request':
      return {
        start: `محاكاة طلب ${properties.method ?? 'GET'} إلى ${properties.url || 'نقطة نهاية API'}`,
        complete: 'اكتملت معاينة HTTP دون إرسال طلب',
        data: { method: properties.method ?? 'GET', simulatedStatusCode: 200 },
      };
    case 'ai-completion':
      return {
        start: 'معاينة طلب الذكاء الاصطناعي',
        complete: 'اكتملت المعاينة دون الاتصال بنموذج',
        data: { model: properties.model ?? 'gpt-4' },
      };
    case 'json-transform':
      return {
        start: 'معاينة خطوة تحويل JSON',
        complete: 'اكتملت المعاينة دون تقييم تعبير التحويل',
      };
    case 'code-node':
      return {
        start: 'معاينة خطوة الكود',
        complete: 'اكتملت المعاينة دون تنفيذ الكود',
      };
    case 'if-node': {
      const branch = previewBranch(node);
      return {
        start: 'معاينة الفرع المحدّد',
        complete: `الفرع التجريبي: ${branch === 'true' ? 'نعم' : 'لا'}`,
        data: { result: branch === 'true', branch },
      };
    }
    case 'switch-node':
      return {
        start: 'معاينة خطوة التبديل',
        complete: 'تتابع المحاكاة عبر المخرج دون مطابقة الحالات',
        data: { field: properties.field ?? '', branch: 'output' },
      };
    case 'merge-node':
      return {
        start: 'معاينة خطوة الدمج',
        complete: 'اكتملت معاينة إعدادات الدمج',
        data: { mode: properties.mode ?? 'append' },
      };
    case 'console-log': {
      const level = properties.logLevel;
      const logLevel = level === 'debug' || level === 'warn' || level === 'error' ? level : 'info';
      return {
        start: 'معاينة خطوة التسجيل',
        complete: properties.message ? `سجل المحاكاة: ${properties.message}` : 'اكتملت معاينة التسجيل',
        level: logLevel,
        data: { logLevel },
      };
    }
    case 'email-node':
      return {
        start: 'تحضير معاينة البريد الإلكتروني',
        complete: 'اكتملت معاينة البريد دون إرسال',
        data: { to: properties.to ?? '', subject: properties.subject ?? '' },
      };
    case 'telegram-node':
      return {
        start: 'تحضير معاينة رسالة تيليجرام',
        complete: 'اكتملت معاينة الرسالة دون إرسال',
        data: { chatId: properties.chatId ?? '', parseMode: properties.parseMode ?? 'Markdown' },
      };
    default:
      return {
        start: `محاكاة خطوة ${nodeLabel(node)}`,
        complete: `اكتملت معاينة ${nodeLabel(node)}`,
      };
  }
}

function executionNodes(flow: Flow) {
  const result = workflowFile.safeParse(flow);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(
      issue.code === 'custom' || issue.code === 'too_small'
        ? issue.message
        : 'بيانات المسار غير صالحة للتشغيل.',
    );
  }
  return planWorkflow(result.data);
}

export async function executeMockFlow(
  flowId: string,
  callbacks: ExecutionCallbacks,
  signal?: AbortSignal,
): Promise<Run> {
  checkAbort(signal);
  const flow = getFlow(flowId);
  if (!flow) throw new Error('المسار غير موجود.');

  const orderedNodes = executionNodes(flow);
  const startTime = Date.now();
  const startedAt = new Date(startTime).toISOString();
  const runId = generateId();
  const logs: LogEntry[] = [];

  function emitLog(
    nodeId: string,
    nodeName: string,
    level: LogLevel,
    message: string,
    data?: unknown,
    at = Date.now(),
  ) {
    checkAbort(signal);
    const log = {
      id: generateId(),
      runId,
      nodeId,
      nodeName,
      level,
      message,
      data,
      createdAt: new Date(at).toISOString(),
    };
    logs.push(log);
    callbacks.onLog(log);
  }

  emitLog('system', 'النظام', 'info', `بدء محاكاة المسار: ${flow.name}`);
  let errorMessage: string | undefined;

  for (const node of orderedNodes) {
    checkAbort(signal);
    const label = nodeLabel(node);
    const messages = getNodeExecutionMessages(node);
    callbacks.onNodeStart(node.id);
    emitLog(node.id, label, 'info', messages.start);
    await waitForNode(signal);
    checkAbort(signal);
    if (!getFlow(flowId)) throw new Error('حُذف المسار أثناء المحاكاة.');

    if (node.data.properties.simulateFailure === true) {
      errorMessage = `فشلت محاكاة العقدة «${label}».`;
      emitLog(node.id, label, 'error', errorMessage, { error: 'DEMO_ERROR', code: 'E001' });
      checkAbort(signal);
      callbacks.onNodeComplete(node.id, false);
      break;
    }

    emitLog(node.id, label, messages.level ?? 'info', messages.complete, messages.data);
    checkAbort(signal);
    callbacks.onNodeComplete(node.id, true);
  }

  const endTime = Date.now();
  const durationMs = endTime - startTime;
  const run = {
    id: runId,
    flowId,
    flowName: flow.name,
    status: errorMessage ? 'failed' : 'success',
    triggerType: 'manual',
    logs,
    error: errorMessage,
    startedAt,
    finishedAt: new Date(endTime).toISOString(),
    durationMs,
    taken: [...linksTaken(flow.edges, logs)],
    createdAt: startedAt,
  } satisfies Run;
  emitLog(
    'system',
    'النظام',
    errorMessage ? 'error' : 'info',
    errorMessage
      ? `توقّفت محاكاة المسار: ${errorMessage}`
      : `اكتملت محاكاة المسار خلال ${durationMs} مللي ثانية`,
    { durationMs, status: run.status },
    endTime,
  );

  checkAbort(signal);
  if (
    !(await libraryWrite(() => {
      checkAbort(signal);
      return recordCompletedRun(run);
    }))
  )
    throw new Error('حُذف المسار أثناء المحاكاة.');
  checkAbort(signal);
  callbacks.onComplete(run);
  return run;
}
