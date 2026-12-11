import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './public-dari.css'
import './management.css'
import App from './App.jsx'
import { androidClient } from './mobile/platform.js'
if (androidClient) void import('./mobile/mobile.css')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
