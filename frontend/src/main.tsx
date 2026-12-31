import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-ext-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-ext-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-ext-700.css';
import '@fontsource/alegreya-sans/latin-800.css';
import '@fontsource/alegreya-sans/latin-ext-800.css';
import '@fontsource/alegreya/latin-500-italic.css';
import '@fontsource/alegreya/latin-ext-500-italic.css';
import 'leaflet/dist/leaflet.css';
import App from './App';
import { startTheme } from './stores/useThemeStore';
import './styles/index.css';

startTheme();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
