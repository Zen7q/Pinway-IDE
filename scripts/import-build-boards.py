#!/usr/bin/env python3
"""Rebuild the bundled Breadboard board library from pinned CC BY-SA sources.
Run with svgpathtools and certifi installed. Downloads are cached outside tracked sources.
"""
import base64,concurrent.futures,hashlib,io,json,math,re,urllib.parse,urllib.request,zipfile
from pathlib import Path
import xml.etree.ElementTree as E
from svgpathtools import parse_path
import certifi,ssl
TLS=ssl.create_default_context(cafile=certifi.where())
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/build-boards';CACHE=ROOT/'.toolchain/build-board-sources';CACHE.mkdir(parents=True,exist_ok=True)
SOURCES={'fritzing':('fritzing/fritzing-parts','e64ffe973e92176b989ab390ab668638a85ee305'),'adafruit':('adafruit/Fritzing-Library','3233e7cf3eeebe8c55c9a86d6da3b3fc017a8c10')}
CORE=['arduino_Uno_Rev3(fix)','Arduino Nano3(fix)','Arduino_MEGA_2560-Rev3(fix)','Arduino_Leonardo_Rev3(fix)','Arduino_Micro_Rev03(fix)','Arduino_DUE_V02b','Arduino-Mini-v5','Arduino-Pro-Mini_3.3v-v14','Arduino-Pro-Mini_5v-v14','Arduino_Pro','Arduino-Fio-v22(fix)','Arduino_Esplora','arduino_Yun(rev1)_v1','Arduino_Ethernet','LilyPad_Arduino_USB','LilyPad-Simple-v25','ESP8266-Thing-Dev','ESP8266_7','ESP8266_module','huzzah_esp8266','Gizwits_WiFi_Witty_ESP_12F','WeMos-D1-mini-female-headers-above_fixed','STM32F103C8T6 blue mini board','STM32_Nucleo_board','Teensy 2.0','Teensy 2.0 ++','Teensy 3.0','teensy_3.1','Raspberry Pi 3','Raspberry_Pi_2_v1.1','Raspberry_Pi_B+','Raspberry_Pi_Zero_1','PHOTON_fix','EspruinoPico_8fb644a5b6642112445ed6d90bc494d8_6']
def fetch(source,path):
 repo,commit=SOURCES[source];url=f'https://raw.githubusercontent.com/{repo}/{commit}/'+urllib.parse.quote(path,safe='/')
 dest=CACHE/hashlib.sha256(url.encode()).hexdigest()
 if not dest.exists():
  with urllib.request.urlopen(url,timeout=40,context=TLS) as r:dest.write_bytes(r.read())
 return dest.read_bytes()
def numbers(s):return [float(v) for v in re.findall(r'[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?',s)]
def mul(a,b):return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]]
I=[1,0,0,1,0,0]
def transform(s):
 result=I
 for name,content in re.findall(r'(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)',s):
  v=numbers(content);m=I
  if name=='matrix':m=v
  if name=='translate':m=[1,0,0,1,v[0],v[1] if len(v)>1 else 0]
  if name=='scale':m=[v[0],0,0,v[1] if len(v)>1 else v[0],0,0]
  if name=='rotate':
   a=math.radians(v[0]);m=[math.cos(a),math.sin(a),-math.sin(a),math.cos(a),0,0]
   if len(v)>2:m=mul(mul([1,0,0,1,v[1],v[2]],m),[1,0,0,1,-v[1],-v[2]])
  if name=='skewX':m=[1,0,math.tan(math.radians(v[0])),1,0,0]
  if name=='skewY':m=[1,math.tan(math.radians(v[0])),0,1,0,0]
  result=mul(result,m)
 return result
def center(el):
 name=el.tag.rsplit('}',1)[-1];f=lambda k:float(el.get(k,'0'))
 if name in ['circle','ellipse']:return f('cx'),f('cy')
 if name=='rect':return f('x')+f('width')/2,f('y')+f('height')/2
 if name=='line':return (f('x1')+f('x2'))/2,(f('y1')+f('y2'))/2
 if name in ['polygon','polyline']:
  v=numbers(el.get('points',''));return (min(v[::2])+max(v[::2]))/2,(min(v[1::2])+max(v[1::2]))/2
 if name=='path':
  x1,x2,y1,y2=parse_path(el.get('d','')).bbox();return (x1+x2)/2,(y1+y2)/2
 raise ValueError('Unsupported connector element '+name)
def physical(s,extent):
 m=re.fullmatch(r'\s*([\d.]+)\s*(in|mm|cm|px|pt)?\s*',s)
 if not m:raise ValueError('Unspecified dimensions')
 return float(m[1])*{'in':100,'mm':10/2.54,'cm':100/2.54,'pt':100/72,'px':100/90,None:100/90}[m[2]]
def convert(item):
 source,path=item;raw=fetch(source,path)
 if path.endswith('.fzpz'):
  z=zipfile.ZipFile(io.BytesIO(raw));part=E.fromstring(z.read(next(n for n in z.namelist() if n.endswith('.fzp'))));image=part.find('views/breadboardView/layers').get('image');filename='svg.'+image.replace('/','.');svg=z.read(filename)
 else:
  part=E.fromstring(raw);image=part.find('views/breadboardView/layers').get('image');svg=fetch(source,'svg/core/'+image)
 root=E.fromstring(svg);vb=numbers(root.get('viewBox',''))
 if len(vb)!=4:raise ValueError('Missing viewBox')
 vx,vy,vw,vh=vb;w=physical(root.get('width',''),vw);h=physical(root.get('height',''),vh)
 index={}
 def walk(el,m):
  m=mul(m,transform(el.get('transform','')))
  if el.get('id'):index[el.get('id')]=(el,m)
  for child in el:walk(child,m)
 walk(root,I)
 names={};pins=[];bus={}
 for n,b in enumerate(part.findall('buses/bus')):
  for member in b:bus[member.get('connectorId')]='bus'+str(n)
 for connector in part.findall('connectors/connector'):
  ref=connector.find('views/breadboardView/p')
  if ref is None:continue
  target=ref.get('terminalId') if ref.get('terminalId') in index else ref.get('svgId')
  if target not in index:raise ValueError('Missing connector '+str(target))
  el,m=index[target];x,y=center(el);x,y=m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5];x,y=(x-vx)/vw*w,(y-vy)/vh*h
  if not(-.5<=x<=w+.5 and -.5<=y<=h+.5):raise ValueError('Connector outside image')
  name=(connector.get('name') or connector.get('id')).strip();names[name]=names.get(name,0)+1;label=name if names[name]==1 else f'{name} ({names[name]})'
  pins.append({'id':label,'x':round(max(0,min(w,x)),4),'y':round(max(0,min(h,y)),4),'bus':bus.get(connector.get('id'),'')})
 if not pins:raise ValueError('No connectors')
 # External content and executable SVG are never bundled.
 for el in root.iter():
  if el.tag.rsplit('}',1)[-1] in ['script','foreignObject','image']:raise ValueError('Active or raster SVG content')
  for k,v in el.attrib.items():
   if k.lower().startswith('on') or k.rsplit('}',1)[-1]=='href' and not v.startswith('#'):raise ValueError('External SVG content')
   if 'url(' in v and re.search(r'url\(\s*[\'"]?(?!#)[a-zA-Z]',v):raise ValueError('External SVG URL')
 kind='board-'+hashlib.sha1((source+path).encode()).hexdigest()[:12];title=part.findtext('title') or Path(path).stem
 group='ESP boards' if re.search('esp|wemos|wifi|huzzah',title,re.I) else 'Arduino boards' if 'arduino' in title.lower() else 'Raspberry Pi' if 'raspberry' in title.lower() else 'Adafruit boards' if source=='adafruit' else 'Other boards'
 filename=kind+'.svg';(OUT/filename).write_bytes(svg)
 return {'kind':kind,'title':title,'group':group,'width':round(w,4),'height':round(h,4),'pins':pins,'file':filename,'author':part.findtext('author') or source,'source':f'https://github.com/{SOURCES[source][0]}/blob/{SOURCES[source][1]}/'+urllib.parse.quote(path,safe='/')},'data:image/svg+xml;base64,'+base64.b64encode(svg).decode()
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 tree=json.loads(fetch('adafruit','README.md') and urllib.request.urlopen('https://api.github.com/repos/adafruit/Fritzing-Library/git/trees/'+SOURCES['adafruit'][1]+'?recursive=1',context=TLS).read())
 ada=[]
 for e in tree['tree']:
  p=e['path']
  if p.startswith('parts/') and p.count('/')==1 and p.endswith('.fzpz') and re.match(r'Adafruit (ESP32|HUZZAH32|Feather (ESP32|M0|M4|RP2040|RP2350|nRF)|QT Py|ItsyBitsy|Metro |Metro$|Trinket|Pro Trinket|Circuit Playground (Bluefruit|Dev Edition|Express))',Path(p).stem,re.I):ada.append(('adafruit',p))
 items=[('fritzing','core/'+p+'.fzp') for p in CORE]+ada
 entries=[];art={};errors=[]
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
  pending={pool.submit(convert,item):item for item in items}
  for future in concurrent.futures.as_completed(pending):
   try:entry,image=future.result();entries.append(entry);art[entry['kind']]=image
   except Exception as error:errors.append((pending[future],str(error)))
 entries.sort(key=lambda b:(b['group'],b['title']));(OUT/'catalog.json').write_text(json.dumps(entries,ensure_ascii=False,indent=2)+'\n');
 lines=['// Bundled CC BY-SA board artwork. Attribution: assets/build-boards/ATTRIBUTION.md.']
 for i,b in enumerate(entries):lines.append(f"import svg{i} from '../../assets/build-boards/{b['file']}';")
 lines.append('export default Object.fromEntries(['+','.join(f'[{json.dumps(b["kind"])},svg{i}]' for i,b in enumerate(entries))+"].map(([kind,svg])=>[kind,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)]));")
 lines.append('export const boardCredits='+json.dumps({b['kind']:{k:b[k] for k in ['title','author','source']} for b in entries},ensure_ascii=False,separators=(',',':'))+';')
 (ROOT/'src/designer/board-artwork.js').write_text('\n'.join(lines)+'\n')
 (OUT/'ATTRIBUTION.md').write_text('# Breadboard board illustrations\n\nGraphics and connector metadata adapted from Fritzing and Adafruit Fritzing Library under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). SVG artwork optimized with SVGO; coordinates, connector labels and packaging adapted for Pinway. This license applies to these assets, not to unrelated Pinway code.\n\n'+''.join(f"- [{b['title']}]({b['source']}) — {b['author']}\n" for b in entries))
 print(f'Imported {len(entries)} board illustrations; skipped {len(errors)} unsupported assets.')
 for item,error in errors:print('Skipped:',item[1],error)
if __name__=='__main__':main()
