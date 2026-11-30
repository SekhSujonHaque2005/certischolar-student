import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { PortalSessionGate } from './PortalSession.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PortalSessionGate role="student">
      <App />
    </PortalSessionGate>
  </React.StrictMode>,
)
