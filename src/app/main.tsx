import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { DialogProvider } from '../components/DialogProvider';
import { Toaster } from 'sonner';
import '../shared/i18n';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <DialogProvider>
      <App />
      <Toaster
        closeButton
        expand
        position="bottom-right"
        richColors
        theme="system"
      />
    </DialogProvider>
  </React.StrictMode>
);
