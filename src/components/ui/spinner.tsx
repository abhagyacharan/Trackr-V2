import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * shadcn/ui spinner. A busy mark inside a control (the control carries aria-busy and the words),
 * so it is decorative. Under reduced motion it stands still (globals.css stops animations).
 */
function Spinner({ className, ...props }: React.ComponentProps<'svg'>) {
  return (
    <LoaderCircle
      data-slot="spinner"
      aria-hidden="true"
      strokeWidth={2}
      className={cn('size-5 animate-spin', className)}
      {...props}
    />
  );
}

export { Spinner };
