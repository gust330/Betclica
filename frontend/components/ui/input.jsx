// Adapted from @shadcn/input
export function Input({ className = '', type, ...props }) {
  return <input type={type} data-slot="input" className={`input ${className}`} {...props} />;
}
