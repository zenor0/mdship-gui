import type { JSX } from 'react';
import { GripVertical } from 'lucide-react';
import * as ResizablePrimitive from 'react-resizable-panels';
import { cn } from '../../lib/utils';

function ResizablePanelGroup({ className, ...props }: ResizablePrimitive.GroupProps): JSX.Element {
  return (
    <ResizablePrimitive.Group
      className={cn(
        'flex h-full w-full overflow-hidden aria-[orientation=vertical]:flex-col',
        className,
      )}
      {...props}
    />
  );
}

function ResizablePanel(props: ResizablePrimitive.PanelProps): JSX.Element {
  return <ResizablePrimitive.Panel {...props} />;
}

function ResizableHandle({
  withHandle = false,
  className,
  ...props
}: ResizablePrimitive.SeparatorProps & {
  withHandle?: boolean;
}): JSX.Element {
  return (
    <ResizablePrimitive.Separator
      className={cn(
        'group/resize relative z-20 flex h-full w-px shrink-0 items-center justify-center bg-zinc-200/80 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 dark:bg-zinc-800/80',
        "after:absolute after:inset-y-0 after:left-1/2 after:w-3 after:-translate-x-1/2 after:content-['']",
        'hover:bg-zinc-400 dark:hover:bg-zinc-600 data-[resize-handle-state=drag]:bg-zinc-500 dark:data-[resize-handle-state=drag]:bg-zinc-500',
        'aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full',
        'aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:top-1/2 aria-[orientation=horizontal]:after:h-3 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:-translate-y-1/2 aria-[orientation=horizontal]:after:translate-x-0',
        '[&[aria-orientation=horizontal]>div>svg]:rotate-90',
        className,
      )}
      {...props}
    >
      {withHandle ? (
        <div className="z-10 flex size-6 items-center justify-center rounded-full border border-zinc-200 bg-white opacity-0 shadow-sm transition-all duration-150 group-hover/resize:opacity-100 group-focus-visible/resize:opacity-100 group-data-[resize-handle-state=drag]/resize:opacity-100 dark:border-zinc-700 dark:bg-zinc-900">
          <GripVertical className="size-3.5 text-zinc-400" />
        </div>
      ) : null}
    </ResizablePrimitive.Separator>
  );
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup };
