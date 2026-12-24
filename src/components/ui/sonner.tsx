import { CircleCheckIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';
import { useTheme } from '@/lib/theme';

// SAFETY: React passes custom properties on, but its types do not know them.
const STYLE = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--border-radius': 'var(--radius)',
} as CSSProperties;

export function Toaster() {
  const icons = { success: <CircleCheckIcon className="size-4" /> };
  return <Sonner theme={useTheme()} icons={icons} style={STYLE} />;
}
