import { toast } from 'sonner'

export const useToast = () => ({
  toast: (props: { title?: string; description?: string; action?: React.ReactNode }) => {
    toast(props.title ?? '', {
      description: props.description,
      action: props.action,
      className: 'border border-input bg-background text-foreground shadow-lg',
    })
  },
})