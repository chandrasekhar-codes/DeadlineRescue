import { build } from 'esbuild';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',txt:'text/plain; charset=utf-8',woff:'font/woff'};
const assets={};
for (const file of await readdir('dist',{recursive:true})) {
  const type=types[file.split('.').pop()];
  if (!type || file.startsWith('server/') || file.startsWith('.openai/')) continue;
  assets['/'+file]=[type,(await readFile('dist/'+file)).toString('base64')];
}
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/assets.generated.mjs','export const assets='+JSON.stringify(assets)+';\n');
await build({
  stdin:{
    contents:(await readFile('server/index.mjs','utf8')).replace('./assets.generated.mjs','../dist/server/assets.generated.mjs'),
    resolveDir:'server', sourcefile:'server/index.mjs'
  },
  bundle:true, outfile:'dist/server/index.js', format:'esm', target:'es2022'
});
