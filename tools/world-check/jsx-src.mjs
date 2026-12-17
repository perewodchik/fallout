// Подмена react/jsx-dev-runtime для проверки мира: каждому three-объекту из JSX (<mesh>, <group>…) дописываем
// __src = «файл:строка», чтобы в отчёте было видно, какой компонент нарисовал деталь.
import { createRequire } from 'node:module';
const real = createRequire(import.meta.url)('react/jsx-dev-runtime');
export const Fragment = real.Fragment;
export function jsxDEV(type, props, key, isStatic, source, self) {
  if (typeof type === 'string' && source && props && !('__src' in props)) {
    const f = String(source.fileName).replace(/^.*\/src\//, '');
    props = { ...props, __src: `${f}:${source.lineNumber}` };
  }
  return real.jsxDEV(type, props, key, isStatic, source, self);
}
