import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-preact';
import type { ComponentChildren } from 'preact';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ComponentChildren;
  maxWidthClass?: string;
  closeLabel?: string;
}

const Root = DialogPrimitive.Root as unknown as (props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: ComponentChildren;
}) => preact.JSX.Element;

const Portal = DialogPrimitive.Portal as unknown as (props: {
  children?: ComponentChildren;
}) => preact.JSX.Element;

const Overlay = DialogPrimitive.Overlay as unknown as (props: {
  className?: string;
}) => preact.JSX.Element;

const Content = DialogPrimitive.Content as unknown as (props: {
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

const Title = DialogPrimitive.Title as unknown as (props: {
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

const Close = DialogPrimitive.Close as unknown as (props: {
  asChild?: boolean;
  className?: string;
  'aria-label'?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

export function Dialog({
  open,
  onOpenChange,
  title,
  children,
  maxWidthClass = 'max-w-lg',
  closeLabel = 'Close',
}: DialogProps) {
  return (
    <Root open={open} onOpenChange={onOpenChange}>
      <Portal>
        <Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
        <Content
          className={`fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] ${maxWidthClass} -translate-x-1/2 -translate-y-1/2 tp-cutout text-[var(--tp-ink)] max-h-[90vh] flex flex-col focus:outline-none`}
        >
          <span className="tp-tape-strip absolute -top-2 left-8 w-16 h-4 -rotate-2" />
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-dashed border-[var(--tp-border)]">
            <Title className="tp-display text-base font-bold">{title}</Title>
            <Close asChild>
              <button
                type="button"
                aria-label={closeLabel}
                className="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)]"
              >
                <X size={16} strokeWidth={2} />
              </button>
            </Close>
          </div>
          <div className="p-5 overflow-y-auto">{children}</div>
        </Content>
      </Portal>
    </Root>
  );
}
