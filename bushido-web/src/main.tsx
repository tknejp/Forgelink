import '@fontsource-variable/geist/wght.css';
import './ui/style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { applyLook } from './ui/theme';

applyLook();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
