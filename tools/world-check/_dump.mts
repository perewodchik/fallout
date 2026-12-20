import { dumpScene } from './scene.mts';
import { writeFileSync } from 'node:fs';
const { parts, slices } = await dumpScene();
writeFileSync(process.env.WC_DUMP ?? '/tmp/scene.json', JSON.stringify({ parts: parts.map(p => [p.src, p.geo, p.color, p.min.map(v => +v.toFixed(2)), p.max.map(v => +v.toFixed(2)), p.zones, p.of ?? -1, p.path]), slices: slices.map(s => s.map(v => +(+v).toFixed(2))) }));
process.exit(0);
