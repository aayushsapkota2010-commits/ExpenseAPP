import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import router from '../app/routes'
import { ErrorBoundary } from '../shared/components/ErrorBoundary'
import { AppAlertBanner } from '../shared/components/AppAlertBanner'
import { useHousehold } from '../shared/hooks/useHousehold'
import { setDisplayCurrency } from '../shared/utils/currency'

function App() {
  const { household } = useHousehold()
  setDisplayCurrency(household?.currency_code)

  return (
    <>
      <AppAlertBanner />
      <Toaster richColors position="top-right" offset={96} />
      <ErrorBoundary>
        <RouterProvider router={router} />
      </ErrorBoundary>
    </>
  )
}

export default App