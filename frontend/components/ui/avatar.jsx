// Adapted from @basecn/avatar
import { Avatar as AvatarPrimitive } from '@base-ui/react/avatar';
export function Avatar({ className = '', ...props }) {
  return <AvatarPrimitive.Root data-slot="avatar" className={`avatar ${className}`} {...props} />;
}
export function AvatarFallback(props) {
  return <AvatarPrimitive.Fallback data-slot="avatar-fallback" {...props} />;
}
