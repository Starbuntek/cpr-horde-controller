// Buduje przenośny HTML bez importów zewnętrznych. Uruchom: node dev/build-ares-lab.mjs
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const dev=path.dirname(fileURLToPath(import.meta.url)),root=path.dirname(dev);
const parts=['scripts/patterns.mjs','scripts/memory.mjs','dev/ares-board.mjs','dev/ares-lab-ui.mjs'];
const compiled=(await Promise.all(parts.map(async p=>(await fs.readFile(path.join(root,p),'utf8'))
  .replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'')))).join('\n\n');
const template=await fs.readFile(path.join(dev,'ares-lab-template.html'),'utf8');
if(!template.includes('/*__ARES_LAB_SCRIPT__*/'))throw Error('Missing lab script marker');
const result=template.replace('/*__ARES_LAB_SCRIPT__*/',()=>compiled.replace(/<\/script/gi,'<\\/script'));
const output=process.argv[2]??path.join(dev,'ARES-Poligon-2D.html');
await fs.writeFile(output,result,'utf8');
console.log(output);
