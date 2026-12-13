// Adapted from @basecn/button
import { cva } from 'class-variance-authority';
import { Button as ButtonPrimitive } from '@base-ui/react/button';

const buttonVariants = cva('action', {
  variants: {
    variant: { default: 'lime-button', secondary: 'subtle-button', link: 'text-button' },
    size: { default: '', lg: 'full action-lg' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});
export function Button({ className, variant, size, ...props }) {
  return (
    <ButtonPrimitive data-slot="button" className={buttonVariants({ variant, size, className })} {...props} />
  );
}
