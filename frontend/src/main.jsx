import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import App from './App.jsx'

// Suppress benign ResizeObserver loop errors in browser
const suppressResizeObserver = (e) => {
  const msg = e?.message || e?.reason?.message || String(e || '');
  if (msg.includes('ResizeObserver loop completed with undelivered notifications')) {
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    if (typeof e.preventDefault === 'function') e.preventDefault();
    return true;
  }
  return false;
};

window.addEventListener('error', (e) => {
  if (suppressResizeObserver(e)) {
    e.stopImmediatePropagation();
  }
});

window.addEventListener('unhandledrejection', (e) => {
  if (suppressResizeObserver(e)) {
    e.preventDefault();
  }
});

const originalConsoleError = console.error;
console.error = (...args) => {
  if (args.some(arg => String(arg).includes('ResizeObserver loop completed with undelivered notifications'))) {
    return;
  }
  originalConsoleError(...args);
};

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
