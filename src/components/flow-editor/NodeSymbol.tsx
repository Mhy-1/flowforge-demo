import {
  Play,
  Webhook,
  CalendarClock,
  Globe,
  Bot,
  Braces,
  Code2,
  GitBranch,
  ListTree,
  Merge,
  Terminal,
  Mail,
  Send,
  Box,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

const symbols: Record<string, LucideIcon> = {
  'manual-trigger': Play,
  'webhook-trigger': Webhook,
  'schedule-trigger': CalendarClock,
  'http-request': Globe,
  'ai-completion': Bot,
  'json-transform': Braces,
  'code-node': Code2,
  'if-node': GitBranch,
  'switch-node': ListTree,
  'merge-node': Merge,
  'console-log': Terminal,
  'email-node': Mail,
  'telegram-node': Send,
};

export function NodeSymbol({ type, ...props }: { type: string } & Omit<LucideProps, 'type'>) {
  const SymbolIcon = Object.hasOwn(symbols, type) ? symbols[type] : Box;
  return <SymbolIcon size={17} aria-hidden="true" {...props} />;
}
