import {build} from 'esbuild';
await build({entryPoints:['src/navigation.tsx'],bundle:true,external:['/fonts/*'],minify:true,outfile:'dist/navigation.js',format:'iife',platform:'browser',target:['es2020'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'linked'});
