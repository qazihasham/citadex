import * as ResizablePrimitive from 'react-resizable-panels'
import { cn } from '../../lib/utils'

function ResizablePanelGroup({ className, ...props }: ResizablePrimitive.GroupProps) {
  return <ResizablePrimitive.Group className={cn('flex h-full w-full flex-col', className)} {...props} />
}

function ResizablePanel({ className, ...props }: ResizablePrimitive.PanelProps) {
  return <ResizablePrimitive.Panel className={cn('min-h-0 min-w-0', className)} {...props} />
}

function ResizableHandle({ className, ...props }: ResizablePrimitive.SeparatorProps) {
  return <ResizablePrimitive.Separator className={cn('relative flex w-full flex-none items-center justify-center', className)} {...props} />
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup }
