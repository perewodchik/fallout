import { createRoot } from 'react-dom/client';
import '@fontsource/iosevka/400.css';
import '@fontsource/iosevka/700.css';
import '@fontsource/oswald/600.css';
import './style.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
