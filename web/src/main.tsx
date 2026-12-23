import '@fontsource/zen-maru-gothic/latin-500.css';
import '@fontsource/zen-maru-gothic/latin-700.css';
import '@fontsource/zen-maru-gothic/latin-900.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startOffline } from './install';
import './app.css';

createRoot(document.getElementById('root')!).render(<App />);
startOffline();
