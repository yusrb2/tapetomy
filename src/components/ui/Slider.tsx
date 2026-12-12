import * as SliderPrimitive from '@radix-ui/react-slider';
import type { ComponentChildren } from 'preact';

interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  ariaLabel?: string;
  onValueChange: (val: number) => void;
  onValueCommit?: (val: number) => void;
  className?: string;
}

const Root = SliderPrimitive.Root as unknown as (props: {
  value: number[];
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  'aria-label'?: string;
  onValueChange: (values: number[]) => void;
  onValueCommit?: (values: number[]) => void;
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

const Track = SliderPrimitive.Track as unknown as (props: {
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

const Range = SliderPrimitive.Range as unknown as (props: {
  className?: string;
}) => preact.JSX.Element;

const Thumb = SliderPrimitive.Thumb as unknown as (props: {
  className?: string;
  'aria-label'?: string;
}) => preact.JSX.Element;

export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  ariaLabel,
  onValueChange,
  onValueCommit,
  className = '',
}: SliderProps) {
  return (
    <Root
      value={[value]}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      aria-label={ariaLabel}
      onValueChange={(vals) => {
        if (typeof vals[0] === 'number') onValueChange(vals[0]);
      }}
      onValueCommit={(vals) => {
        if (onValueCommit && typeof vals[0] === 'number') onValueCommit(vals[0]);
      }}
      className={`relative flex items-center select-none touch-none w-full h-5 cursor-pointer disabled:opacity-40 disabled:cursor-default ${className}`}
    >
      <Track className="relative grow rounded-full h-1.5 bg-[var(--tp-border)] overflow-hidden">
        <Range className="absolute h-full rounded-full bg-[var(--tp-accent)]" />
      </Track>
      <Thumb
        aria-label={ariaLabel}
        className="block w-3.5 h-3.5 rounded-full bg-[var(--tp-accent)] border-2 border-[var(--tp-surface)] shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tp-accent)]"
      />
    </Root>
  );
}
