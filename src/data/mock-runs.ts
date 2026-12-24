import type { Run, LogEntry } from '../types';
import { planWorkflow, previewBranch } from '../lib/plan-workflow';
import { linksTaken } from '../lib/run-trace';
import { sampleFlows } from './mock-flows';

// These fixed timestamps describe fictional examples, never the visitor’s activity.
function example(
  id: string,
  flowId: string,
  startedAt: string,
  durationMs: number,
  failAt?: string,
): Run {
  const flow = sampleFlows.find((f) => f.id === flowId)!;
  const route = planWorkflow(flow);
  const nodes = failAt ? route.slice(0, route.findIndex((n) => n.id === failAt) + 1) : route;
  const start = Date.parse(startedAt);
  const time = (ms: number) => new Date(start + ms).toISOString();
  const logs: LogEntry[] = [];
  const error = failAt ? 'انتهت مهلة طلب HTTP التجريبي.' : undefined;
  function log(at: number, nodeId: string, nodeName: string, message: string, failed = false, data?: unknown) {
    logs.push({
      id: id + '-' + logs.length,
      runId: id,
      nodeId,
      nodeName,
      message,
      level: failed ? 'error' : 'info',
      data,
      createdAt: time(at),
    });
  }
  log(0, 'system', 'النظام', 'بدء محاكاة ' + flow.name);
  nodes.forEach((n, index) => {
    const failed = n.id === failAt;
    const branch = previewBranch(n);
    const elapsed = failed
      ? durationMs - 100
      : Math.round(((index + 1) * (durationMs - 150)) / nodes.length);
    log(
      elapsed,
      n.id,
      n.data.label,
      failed ? error! : 'اكتملت محاكاة خطوة «' + n.data.label + '».',
      failed,
      branch ? { result: branch === 'true', branch } : undefined,
    );
  });
  log(
    durationMs,
    'system',
    'النظام',
    error ?? 'اكتملت المحاكاة خلال ' + durationMs + ' مللي ثانية.',
    !!error,
  );
  return {
    id,
    flowId,
    flowName: flow.name,
    triggerType: flow.nodes[0].data.nodeType === 'schedule-trigger' ? 'schedule' : 'webhook',
    status: error ? 'failed' : 'success',
    logs,
    error,
    startedAt,
    createdAt: startedAt,
    finishedAt: time(durationMs),
    durationMs,
    taken: [...linksTaken(flow.edges, logs)],
  };
}
export const sampleRuns: Run[] = [
  example('run-001', 'flow-welcome-email', '2024-01-15T14:30:00.000Z', 3200),
  example('run-003', 'flow-notification', '2024-01-15T11:45:00.000Z', 2800),
  example('run-005', 'flow-welcome-email', '2024-01-15T10:15:00.000Z', 2950),
  example('run-002', 'flow-data-sync', '2024-01-15T09:00:00.000Z', 5800),
  example('run-004', 'flow-data-sync', '2024-01-14T09:00:00.000Z', 30100, 'node-2'),
];
