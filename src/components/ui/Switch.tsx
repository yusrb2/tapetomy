import * as SwitchPrimitive from '@radix-ui/react-switch';
import type { ComponentChildren } from 'preact';

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel?: string;
}

const Root = SwitchPrimitive.Root as unknown as (props: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  'aria-label'?: string;
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

const Thumb = SwitchPrimitive.Thumb as unknown as (props: {
  className?: string;
}) => preact.JSX.Element;

export function Switch({ checked, onCheckedChange, ariaLabel }: SwitchProps) {
  return (
    <Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={ariaLabel}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tp-accent)] ${
        checked ? 'bg-[var(--tp-accent)]' : 'bg-[var(--tp-border)]'
      }`}
    >
      <Thumb
        className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </Root>
  );
}
