import React from 'react';
import ReactDOM from 'react-dom/client';
import ConfigApp from './ConfigApp';

ReactDOM.createRoot(document.getElementById('config-root') as HTMLElement).render(
  <React.StrictMode>
    <ConfigApp />
  </React.StrictMode>
);