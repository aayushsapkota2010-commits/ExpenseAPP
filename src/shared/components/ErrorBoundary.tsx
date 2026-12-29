import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from './ui/button'
import { isNativeApp } from '../../lib/native/platform'

function showTopAlert(title: string, description: string) {
  window.dispatchEvent(new CustomEvent('app-alert', { detail: { title, description } }))
}

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught error:', error, info)
    toast.error('The page stopped working', {
      description: error.message || 'Reload the app to continue.',
    })
    showTopAlert('The page stopped working', error.message || 'Reload the app to continue.')
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
    if (isNativeApp()) {
      window.location.hash = '#/'
    } else {
      window.location.href = '/'
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-500">
              {this.state.error?.message || 'An unexpected error occurred.'}
            </p>
            <Button onClick={this.handleReset} className="mt-6">
              <RefreshCw className="h-4 w-4" />
              Reload App
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
