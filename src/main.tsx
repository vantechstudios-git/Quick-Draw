import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installTauriBridge} from './services/tauriBridge';

installTauriBridge();

createRoot(document.getElementById('root')!).render(<App />);
