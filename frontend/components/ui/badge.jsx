// Adapted from @reui/badge
import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva } from 'class-variance-authority';
const badgeVariants = cva('badge', {
  variants: { variant: { default: 'badge-secondary', highlight: 'badge-highlight' } },
  defaultVariants: { variant: 'default' },
});
export function Badge({ className, variant, render, ...props }) {
  const defaultProps = { 'data-slot': 'badge', className: badgeVariants({ variant, className }) };
  return useRender({ defaultTagName: 'span', render, props: mergeProps(defaultProps, props) });
}
