// A material palette for the existing licensed illustrations. Geometry, labels,
// filters and contact anchors stay in the original SVG; Seeed is deliberately excluded.
export const espPalette=Object.freeze({pcb:'#252a2e',chip:'#343c43',shield:'#a3adb5',gold:'#cbb679',silk:'#edf0ed'});
const kinds=new Set(['board-esp32-devkit-v1','board-esp32-devkitc-v4','board-esp32-c3-devkitc-02','board-esp32-c3-supermini','board-esp32-s3-devkitc-1','board-esp32-s3-supermini','board-d1b3e7aa017e','board-777b38272688','board-02f929201369','board-40c5f483a96f']);
const neutral=['#20262a','#343c43','#505a63','#7b858e','#a3adb5','#c3cbd0','#e0e5e7','#edf0ed'];
const thresholds=[25,60,95,135,175,210,240,255];
function rgb(value){let hex=value.slice(1);if(hex.length===3)hex=[...hex].map(c=>c+c).join('');return [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));}
function color(value,kind){
 const [r,g,b]=rgb(value),min=Math.min(r,g,b),max=Math.max(r,g,b);
 // Warm plated pads/antenna traces share a muted brass finish; retain shadows.
 if(r>b*1.2&&g>b*1.15&&r>=g&&r-g<100&&g>70){const level=(r+g+b)/3;return level<105?'#87764f':level>215?'#e0d1a5':espPalette.gold;}
 if(kind==='board-esp32-devkitc-v4'&&value.toLowerCase()==='#a4a39b')return espPalette.gold;
 // Neutral metal/plastic shades retain a common highlight-to-shadow ramp.
 if(max-min<=18)return neutral[thresholds.findIndex(t=>max<=t)];
 return value; // LEDs and other functional color markings retain their identity.
}
function property(tag,name,value){const attr=new RegExp(`(\\s${name}=["'])[^"']*(["'])`);if(attr.test(tag))tag=tag.replace(attr,`$1${value}$2`);else tag=tag.replace(/\s*\/?>$/,end=>` ${name}="${value}"${end}`);return tag.replace(new RegExp(`(${name}\\s*:\\s*)[^;"']+`,'g'),`$1${value}`);}
function material(tag,kind){
 const id=tag.match(/\sid=["']([^"']+)/)?.[1];
 if((kind==='board-esp32-c3-supermini'||kind==='board-esp32-s3-supermini')&&id==='upper')return 'pcb';
 if(kind==='board-esp32-devkitc-v4'&&id==='rect859')return 'pcb';
 if(kind==='board-esp32-c3-devkitc-02'&&id==='rect5')return 'pcb';
 if(kind==='board-esp32-c3-devkitc-02'&&id==='rect370')return 'shield';
 if(kind==='board-esp32-devkit-v1'&&/\sd=["']m7\.56 0c/.test(tag))return 'pcb';
 if(kind==='board-esp32-devkit-v1'&&/\sx=["']20["']/.test(tag)&&/\sy=["']24\.8["']/.test(tag))return 'shield';
 if(kind==='board-esp32-s3-devkitc-1'&&/url\(#bbShield\)/.test(tag))return 'shield';
 if(kind==='board-esp32-s3-devkitc-1'&&/\sy=["']246["']/.test(tag)&&/\swidth=["']1100["']/.test(tag))return 'pcb';
 if(['board-40c5f483a96f','board-777b38272688'].includes(kind)&&/#0d4c75\b/i.test(tag))return 'pcb';
 if(kind==='board-02f929201369'&&/#c62717\b/i.test(tag))return 'pcb';
 if(kind==='board-d1b3e7aa017e'&&/<(?:[\w-]+:)?text\b/.test(tag))return 'silk';
 if(kind==='board-d1b3e7aa017e'&&/\sd=["']M20\.25 114\.75V99/.test(tag))return 'gold';
 if(kind==='board-d1b3e7aa017e'&&/#ebf5fe\b/i.test(tag))return 'pcb';
 return null;
}
export function styleEspArtwork(kind,svg){
 if(!kinds.has(kind))return svg;
 return svg.replace(/<(?:[\w-]+:)?(?:path|rect|polygon|polyline|circle|ellipse|g|text|stop)\b[^>]*>/g,tag=>{
  const role=material(tag,kind);
  tag=tag.replace(/(\s(?:fill|stroke|stop-color)=["'])(#[\da-f]{6}|#[\da-f]{3})(["'])/gi,(_,prefix,value,suffix)=>prefix+color(value,kind)+suffix);
  tag=tag.replace(/((?:fill|stroke|stop-color)\s*:\s*)(#[\da-f]{6}|#[\da-f]{3})(?=[;"'\s])/gi,(_,prefix,value)=>prefix+color(value,kind));
  return role?property(tag,'fill',espPalette[role]):tag;
 });
}
