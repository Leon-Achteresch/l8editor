import {build} from 'esbuild';
import {compile} from '@tailwindcss/node';
import {Scanner} from '@tailwindcss/oxide';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const dir=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(dir,'../../..');
const read=file=>readFile(path.join(root,file),'utf8');
const compiled=await compile('@import "tailwindcss";\n@custom-variant dark (&:is(.dark *));\n@theme inline { --color-primary:var(--primary); --color-primary-foreground:var(--primary-foreground); --color-secondary:var(--secondary); --color-secondary-foreground:var(--secondary-foreground); --color-muted:var(--muted); --color-foreground:var(--foreground); --color-border:var(--border); --color-destructive:var(--destructive); --color-input:var(--input); }',{base:root,onDependency(){}});
const scanner=new Scanner({sources:[{base:path.join(root,'src/components/ui'),pattern:'{button,input}.tsx',negated:false},{base:path.join(dir,'source'),pattern:'**/*.tsx',negated:false}]});
const utilities=compiled.build(scanner.scan());
const tokens=await read('src/brand/tokens.css');
const style=await readFile(path.join(dir,'source/mockups.css'),'utf8');
const font=await readFile(path.join(root,'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'));
const bundle=await build({entryPoints:[path.join(dir,'source/mount.tsx')],bundle:true,write:false,minify:true,format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"production"'},tsconfig:path.join(root,'tsconfig.json'),legalComments:'inline'});
const js=bundle.outputFiles[0].text.replaceAll('</script','<\\/script');
for(const [file,concept,title] of [['media-relink','media','Medien wiederfinden'],['export-check','export','Exportprüfung'],['text-variants','variants','Textvarianten']]){
 const html=`<!doctype html><html lang="de" class="dark" data-concept="${concept}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>L8 · ${title}</title><style>${utilities}\n${tokens}\n@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');font-weight:100 900;font-display:swap}:root{--font-sans:Inter,system-ui,sans-serif;--font-mono:ui-monospace,monospace;--radius:14px}\n${style}</style></head><body><div id="root"></div><noscript>Für das interaktive Konzept JavaScript aktivieren.</noscript><script>${js}</script></body></html>`;
 await writeFile(path.join(dir,file+'.html'),html);
}
console.log('3 self-contained mockups built');
