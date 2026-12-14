import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import router from '../app/routes'
import { ErrorBoundary } from '../shared/components/ErrorBoundary'

function App() {
  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
      <Toaster richColors position="top-right" />
    </ErrorBoundary>
  )
}

export default App