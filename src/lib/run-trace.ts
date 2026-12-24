import type { Flow, Run } from '@/types';

type Logged = { nodeId?: string; data?: unknown }[];

/**
 * The links a run went through, read from its own log: both steps ran and, after a condition,
 * only the branch that the run recorded.
 */
export function linksTaken(edges: Flow['edges'], logs: Logged): Set<string> {
  const ran = new Set(logs.map((log) => log.nodeId));
  const branches = new Map<string | undefined, unknown>();
  for (const { nodeId, data } of logs)
    if (data && typeof data === 'object' && 'branch' in data) branches.set(nodeId, data.branch);
  return new Set(
    edges
      .filter(({ source, target }) => ran.has(source) && ran.has(target))
      .filter(({ source, sourceHandle }) => !branches.has(source) || branches.get(source) === sourceHandle)
      .map(({ id }) => id),
  );
}

/** A step may write an error-level message and still succeed, so the run's own result decides. */
export function failedStep(run: Run): string | undefined {
  if (run.status !== 'failed') return undefined;
  // The run closes with an error line of its own, under the name "system".
  return run.logs.findLast((log) => log.level === 'error' && log.nodeId !== 'system')?.nodeId;
}
