import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('reading preferences offer age bands, readable type, contrast, and spoken hints',()=>{
 const menu=file('../components/accessibility-menu.tsx');
 for(const phrase of ['Junior · ages 10–12','Teen · ages 13–18','Adult · teacher','Reading-friendly type','High contrast','Read hints aloud','classcode-accessibility'])assert.ok(menu.includes(phrase));
 assert.match(file('../components/workspace-home.tsx'),/<AccessibilityMenu\s*\/>/);
 assert.match(file('../components/ide.tsx'),/<AccessibilityMenu\s+editor=\{/);
});
test('editor code size starts at 20px, remains adjustable, and is remembered',()=>{
 const ide=file('../components/ide.tsx');
 assert.match(ide,/fontSize,setFontSize\]=useState\(20\)/);
 assert.match(ide,/Decrease editor font/);
 assert.match(ide,/Increase editor font/);
 assert.match(ide,/classcode-code-size/);
 assert.match(ide,/speechSynthesis\.speak/);
});
test('font assets are locally bundled and code output has screen-reader labels',()=>{const layout=file('../app/layout.tsx');assert.match(layout,/Lexend\(/);assert.match(layout,/Atkinson_Hyperlegible_Mono\(/);assert.match(layout,/display:'swap'/);const ide=file('../components/ide.tsx');assert.match(ide,/aria-label="Program output"/);assert.match(ide,/aria-live="polite"/)});
test('age bands and preference states map to scalable tokens and focused motion respects reduced motion',()=>{const tokens=file('../app/design-tokens.css');assert.match(tokens,/data-age="junior"/);assert.match(tokens,/data-age="adult-teacher"/);assert.match(tokens,/data-readable="on"/);assert.match(tokens,/data-contrast="high"/);const motion=file('../app/motion.css');assert.match(motion,/prefers-reduced-motion:reduce/)});
test('normal semantic text colors meet WCAG AA, with coral separated into a readable foreground token',()=>{const source=file('../app/design-tokens.css');const light=source.split(':root[data-theme="dark"]')[0],dark=source.split(':root[data-theme="dark"]')[1].split(':root[data-age')[0];const tokens=text=>Object.fromEntries([...text.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map(([,name,color])=>[name,color]));const contrast=(a,b)=>{const luminance=hex=>{const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]};const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};for(const [theme,pairs] of [[tokens(light),[['ink','surface'],['ink-muted','surface'],['primary','bg'],['accent-ink','surface'],['success','success-soft'],['warning','warning-soft'],['error','error-soft'],['info','info-soft']]],[tokens(dark),[['ink','surface'],['ink-muted','surface'],['primary','bg'],['accent-ink','bg'],['success','success-soft'],['warning','warning-soft'],['error','error-soft'],['info','info-soft']]]])for(const [foreground,background]of pairs)assert.ok(contrast(theme[foreground],theme[background])>=4.5,`${foreground} on ${background} must meet AA`);assert.ok(contrast('#FF6B4A','#FFFFFF')<4.5);});
