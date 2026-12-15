import {build} from 'esbuild';
import {readFileSync as read, writeFileSync as write} from 'node:fs';

const game = await build({entryPoints:['src/game.js'],bundle:true,format:'iife',target:'es2020',minify:true,write:false,loader:{'.png':'dataurl','.jpg':'dataurl','.bin':'binary'}});
const fonts = [
  ['anton',400,'normal','Title'],
  ['barlow-condensed',800,'italic','Race'],
  ['barlow-condensed',800,'normal','Cond'],
  ['barlow',600,'normal','Body'],
];
const data = (file,type='image/png')=>'data:'+type+';base64,'+read(file).toString('base64');
const css = fonts.map(([font,weight,style,name])=>'@font-face{font-family:'+name+';font-weight:normal;font-style:normal;src:url('+data('node_modules/@fontsource/'+font+'/files/'+font+'-latin-'+weight+'-'+style+'.woff2','font/woff2')+') format("woff2")}').join('')+
  read('src/style.css','utf8').replace('assets/descent.png',()=>data('assets/descent.png'));
const licenses=['three','@fontsource/anton','@fontsource/barlow','@fontsource/barlow-condensed'].map(m=>read('node_modules/'+m+'/LICENSE','utf8')).join('\n\n');
const html = read('src/shell.html','utf8').replace('/*STYLES*/',()=>css).replace('assets/pistes.png',()=>data('assets/pistes.png')).replace('/*GAME*/',()=>game.outputFiles[0].text.replaceAll('</script','<\\/script')).replace('<!--LICENSES-->',()=>'\n<!--\n'+licenses.replaceAll('-->','-- >')+'\n-->');
write('index.html',html);
console.log('Built standalone index.html  '+(html.length/1e6).toFixed(2)+' MB');
