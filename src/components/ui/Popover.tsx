import * as PopoverPrimitive from '@radix-ui/react-popover';
import type { ComponentChildren } from 'preact';

export const PopoverRoot = PopoverPrimitive.Root as unknown as (props: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ComponentChildren;
}) => preact.JSX.Element;

export const PopoverTrigger = PopoverPrimitive.Trigger as unknown as (props: {
  asChild?: boolean;
  children?: ComponentChildren;
}) => preact.JSX.Element;

export const PopoverPortal = PopoverPrimitive.Portal as unknown as (props: {
  children?: ComponentChildren;
}) => preact.JSX.Element;

export const PopoverContent = PopoverPrimitive.Content as unknown as (props: {
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;
