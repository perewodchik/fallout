import { createRoot } from 'react-dom/client';
import './style.css';
import './style/fog';   // туман той же кривой, что небо (тонмаппинг)
import './debug';   // отладочный пульт (?debug=1); без флага — только ловит ошибки консоли
// Шрифты лежат в сборке; таблички рисуются на холсте один раз — ждём шрифт, но не дольше 2 с
await Promise.race([Promise.all([document.fonts.load('600 20px Oswald', 'АБ ab'), document.fonts.load('700 14px Iosevka', 'АБ ab'), document.fonts.load('500 14px Iosevka', 'АБ ab')]), new Promise(r => setTimeout(r, 2000))]).catch(() => {});
// ссылка с ключом браслета (QR из вкладки «Связь») открывает только экран браслета: телефону сама игра не нужна
const phone = /[#&]pip=[0-9a-f]+/.test(location.hash);
const Root = phone ? (await import('./Phone')).Phone : (await import('./App')).App;
createRoot(document.getElementById('root')!).render(<Root />);
