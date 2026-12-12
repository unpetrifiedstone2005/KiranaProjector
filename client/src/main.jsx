import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { FestivalProvider } from './hooks/useFestival.jsx';
import { ToastProvider } from './hooks/useToast.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <FestivalProvider>
          <App />
        </FestivalProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>
);
