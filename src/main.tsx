import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fullPage label="Что-то пошло не так">
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

// если вкладка долго лежит в фоне, а сервер обновили — подтягиваем новую версию
let hiddenAt = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now()
    return
  }
  if (hiddenAt && Date.now() - hiddenAt > 10 * 60_000) {
    location.reload()
  }
})
