// Gera dist/previa.html: o site num arquivo só, em modo demonstração (sem servidor).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const ler = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const logo = 'data:image/png;base64,' + readFileSync(new URL('../public/logo.png', import.meta.url)).toString('base64');
const tirar = (f) => ler(f).replace(/^import .*$/gm, '').replace(/^export /gm, '');
const icones = tirar('recorrencia.js') + '\n' + tirar('icones.js');
const app = tirar('app.js');
let html = ler('index.html')
  .replace(/<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\n/g, '')
  .replace('<link rel="stylesheet" href="/estilo.css">', () => `<style>${ler('estilo.css')}</style>`)
  .replace('<script type="module" src="/app.js"></script>', () => `<script type="module">\n${icones}\n${app}\n</script>`);
html = html.replaceAll('/logo.png', logo).replace(/^<!doctype html>/i, '<!DOCTYPE html>');
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('../dist/previa.html', import.meta.url), html);
console.log('dist/previa.html', (html.length / 1024).toFixed(0) + ' KB');
