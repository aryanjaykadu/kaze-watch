import '@fontsource-variable/oxanium';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startOffline } from './install';
import './app.css';

createRoot(document.getElementById('root')!).render(<App />);
startOffline();
