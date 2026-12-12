import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { ComponentChildren } from 'preact';

export const TabsRoot = TabsPrimitive.Root as unknown as (props: {
  value: string;
  onValueChange: (val: string) => void;
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

export const TabsList = TabsPrimitive.List as unknown as (props: {
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

export const TabsTrigger = TabsPrimitive.Trigger as unknown as (props: {
  value: string;
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;

export const TabsContent = TabsPrimitive.Content as unknown as (props: {
  value: string;
  className?: string;
  children?: ComponentChildren;
}) => preact.JSX.Element;
