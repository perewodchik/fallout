// Проверка мира идёт без DOM: подписи <Html> из drei рисовать некуда (createRoot падает), остальное из drei — как есть.
export * from '@react-three/drei/index.js';
export const Html = () => null;
