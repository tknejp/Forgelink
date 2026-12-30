import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-ext-500.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-ext-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/inter/latin-ext-800.css';
import '@fontsource/jost/latin-600.css';
import '@fontsource/jost/latin-ext-600.css';
import './ui/style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { applyTheme } from './ui/theme';

applyTheme();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
