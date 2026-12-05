import {build} from 'esbuild';
await build({entryPoints:['src/navigation.tsx'],bundle:true,minify:true,outfile:'dist/navigation.js',format:'iife',platform:'browser',target:['es2020'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'linked'});
