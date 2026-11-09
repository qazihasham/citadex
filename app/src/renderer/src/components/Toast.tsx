import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { Toast as ToastPrimitive } from 'radix-ui'
import { Icon, type IconName } from './Icon'

export type ToastOptions = {
  message: string
  tone?: 'neutral' | 'danger'
  icon?: IconName
  action?: string
  onAction?: () => void
}

type ToastContextValue = { showToast: (toast: ToastOptions) => void }
const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastOptions | null>(null)
  const value = useMemo(() => ({ showToast: setToast }), [])
  return <ToastContext.Provider value={value}>
    <ToastPrimitive.Provider duration={2800} swipeDirection="down">
      {children}
      <ToastPrimitive.Viewport aria-label="Notifications" className="pointer-events-none fixed inset-x-0 bottom-24 z-toast flex items-end justify-center px-4">
        <ToastPrimitive.Root open={toast !== null} onOpenChange={open => { if (!open) setToast(null) }} role="status" className="pointer-events-auto flex max-w-measure items-center gap-3 rounded-pill bg-ink px-5 py-3 text-body font-medium text-bg shadow-pop toast-motion">
          {toast && <>
            <Icon name={toast.icon ?? (toast.tone === 'danger' ? 'x-circle' : 'check')} size={16} className={toast.tone === 'danger' ? 'text-danger-fill' : 'text-primary'} />
            <ToastPrimitive.Description className="min-w-0">{toast.message}</ToastPrimitive.Description>
            {toast.action && <ToastPrimitive.Action altText={toast.action} asChild>
              <button type="button" onClick={toast.onAction} className="ml-1 min-h-8 whitespace-nowrap rounded-pill px-2 font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{toast.action}</button>
            </ToastPrimitive.Action>}
          </>}
        </ToastPrimitive.Root>
      </ToastPrimitive.Viewport>
    </ToastPrimitive.Provider>
  </ToastContext.Provider>
}
