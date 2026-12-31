import { useEffect, useRef, useState } from 'react';
import { V2ConfirmDialog } from '@/components/v2/ConfirmDialog';
import { LogOut, Trash2, TriangleAlert } from 'lucide-react';
import '@/styles/classfy-v2.css';

export type StudioConfirmationOptions = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'accent';
  icon?: 'delete' | 'exit' | 'discard';
};

export function StudioConfirmationDialog({ options, trigger, onResolve }: {
  options: StudioConfirmationOptions | null;
  trigger: HTMLElement | null;
  onResolve(approved: boolean): void;
}) {
  const [container, setContainer] = useState<Element | null>(document.fullscreenElement);
  const restoreFocus = useRef(trigger); if (trigger) restoreFocus.current = trigger;
  useEffect(() => {
    const update = () => setContainer(document.fullscreenElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  const Icon = options?.icon === 'exit' ? LogOut : options?.icon === 'discard' ? TriangleAlert : Trash2;
  return (
    <V2ConfirmDialog
      open={Boolean(options)}
      onOpenChange={open => { if (!open) onResolve(false); }}
      title={options?.title ?? ""}
      description={options?.description ?? ""}
      confirmLabel={options?.confirmLabel ?? ""}
      cancelLabel={options?.cancelLabel}
      tone={options?.tone}
      icon={Icon}
      layer="editor"
      portalContainer={container instanceof HTMLElement ? container : undefined}
      restoreFocus={restoreFocus.current}
      onEscape={() => onResolve(false)}
      onConfirm={() => onResolve(true)}
    />
  );
}
