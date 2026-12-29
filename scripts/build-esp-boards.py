#!/usr/bin/env python3
"""Import existing ESP SVG/Fritzing illustrations. Never draws replacement board art.
Run using Python with svgpathtools and certifi. Sources are commit-pinned and cached.
"""
import importlib.util,io,json,re,zipfile,hashlib,urllib.request,urllib.parse,ssl,concurrent.futures,copy
from pathlib import Path
import xml.etree.ElementTree as E
import certifi
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'assets/build-esp';CACHE=ROOT/'.toolchain/esp-source-downloads'
spec=importlib.util.spec_from_file_location('fritzing_import',ROOT/'scripts/import-build-boards.py');base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
TLS=ssl.create_default_context(cafile=certifi.where())
REPOS={
 'seeed':('Seeed-Studio/fritzing_parts','aec4c5d84a93a3ecac34c1e2fb5de92975d1ddcc','CC-BY-SA-4.0'),
 'mkjanke':('mkjanke/Fritzing-Parts','6e7f8b1c2a83cf98eb58b2f2921323fd4170c986','GPL-3.0-only'),
 'plum':('AnotherMike-exe/Plum-Fritzing-Parts','ea83043cfed53d668a892bff77a71f40089697c8','MIT'),
 'langhua':('langhua/fritzing-parts-langhua','64f6403198e37004590309bb4e55e73263c60725','CC-BY-SA-3.0'),
 'elma':('elma-iot/ELMA-IoT','f1dc9ab5be9dcb2095e22c31ea6d21a25da5ae83','MIT'),
 'wokwi':('wokwi/wokwi-elements','5178c0cc1b455719fdf562169293797e29d73dac','MIT')}
def url(repo,path):
 owner,commit,_=REPOS[repo];return f'https://raw.githubusercontent.com/{owner}/{commit}/'+urllib.parse.quote(path,safe='/')
def fetch(u):
 p=CACHE/hashlib.sha256(u.encode()).hexdigest()
 if not p.exists():
  with urllib.request.urlopen(u,context=TLS,timeout=40) as r:p.write_bytes(r.read())
 return p.read_bytes()
def zipped(raw):
 z=zipfile.ZipFile(io.BytesIO(raw));part=E.fromstring(z.read(next(n for n in z.namelist() if n.endswith('.fzp'))));image=part.find('views/breadboardView/layers').get('image')
 return part,z.read('svg.'+image.replace('/','.'))
def docsvg(part,svg):
 image=part.find('views/breadboardView/layers').get('image');out=io.BytesIO()
 with zipfile.ZipFile(out,'w') as z:z.writestr('part.fzp',E.tostring(part));z.writestr('svg.'+image.replace('/','.'),svg)
 return out.getvalue()
PARTS=[
 dict(id='esp32-devkit-v1',title='ESP32 DevKit V1 — WROOM-32 (30-pin)',repo='wokwi',path='src/esp32-devkit-v1-element.ts'),
 dict(id='esp32-devkitc-v4',title='ESP32-DevKitC V4 — WROOM-32 (38-pin)',repo='elma',path='Docs/svg.breadboard.ESP32 DevKitc V4_ce08f31c35c5981bbe852cf0263a676b_3_breadboard.svg',pins='v4.fzpz'),
 dict(id='esp32-c3-devkitc-02',title='ESP32-C3-DevKitC-02 (30-pin)',repo='mkjanke',path='ESP32-C3-DevkitC/ESP32-C3-DevKitC-02.fzpz'),
 dict(id='esp32-c3-supermini',title='ESP32-C3 SuperMini (16-pin)',repo='elma',path='Docs/svg.breadboard.esp32-c3-super-mini-tht_1_breadboard.svg',pins='c3mini.fzpz'),
 dict(id='esp32-s3-devkitc-1',title='ESP32-S3-DevKitC-1 (44-pin)',repo='langhua',path='fzpz/ESP32-S3-DevKitC-1.fzpz'),
 dict(id='esp32-s3-supermini',title='ESP32-S3 SuperMini (18-pin)',repo='elma',path='web/esp32-s3-supermini-breadboard.svg',pins='s3mini.fzpz'),
]+[dict(id='seeed-xiao-esp32'+c.lower(),title='Seeed Studio XIAO ESP32'+c,repo='seeed',path='XIAO Boards/Seeed Studio XIAO ESP32'+c+'.fzpz') for c in ['C3','S3','C6','C5']]
PIN_META={
 'v4.fzpz':'https://forum.fritzing.org/uploads/short-url/wRhnpBWV1IXNom3HWUSayiGnMjJ.fzpz',
 'c3mini.fzpz':'https://forum.fritzing.org/uploads/short-url/oE2T2GupmkPLZawp5EHPnzf3vFM.fzpz',
 's3mini.fzpz':'https://forum.fritzing.org/uploads/short-url/of9Geqh2JwUCkv0tIVA6ZAqvkB.fzpz'}
def label(c,item):
 name=(c.get('name') or '').strip();description=c.findtext('description') or ''
 if name.startswith('Pin '):name=description.split('/')[0].strip()
 if item['repo']=='seeed':
  m=re.search(r'\bD(\d+)\b',name)
  if m:
   gpios={'C3':[2,3,4,5,6,7,21,20,8,9,10],'S3':[1,2,3,4,5,6,43,44,7,8,9],'C6':[0,1,2,21,22,23,16,17,19,20,18],'C5':[1,0,25,7,23,24,11,12,8,9,10]}
   for chip,g in gpios.items():
    if item['id'].endswith(chip.lower()) and int(m[1])<len(g):return f'D{m[1]}/GPIO{g[int(m[1])]}'
 if item['repo'] in ['plum','mkjanke']:
  name=re.sub(r' \(J[13]-\d+\)$','',name)
  if re.fullmatch(r'IO\d+',name):return 'GPIO'+name[2:]
  if name.isdigit():return 'GPIO'+name
  if name=='RST':return 'EN'
  if name=='RX':return 'RX/GPIO20'
  if name=='TX':return 'TX/GPIO21'
 if name.isdigit():return 'GPIO'+name
 return {'VP':'GPIO36','VN':'GPIO39','i10':'GPIO10','20':'GPIO20','21':'GPIO21','G':'GND','GND1':'GND','GND2':'GND','3.3V':'3V3','3V':'3V3','RST':'EN','D2':'GPIO9/SD2','D3':'GPIO10/SD3','CMD':'GPIO11/CMD','CLK':'GPIO6/CLK','D0':'GPIO7/SD0','D1':'GPIO8/SD1','TX':'TX/GPIO43' if 's3' in item['id'] else 'TX/GPIO1','RX':'RX/GPIO44' if 's3' in item['id'] else 'RX/GPIO3'}.get(name,name)
def load(item):
 raw=fetch(url(item['repo'],item['path']))
 if item['repo']=='wokwi':
  src=raw.decode();svg=re.search(r'<svg[\s\S]*?</svg>',src)[0];svg=re.sub(r'\$\{[\s\S]*?\}','',svg)
  part=E.Element('module');E.SubElement(part,'title').text=item['title'];E.SubElement(part,'author').text='Wokwi contributors'
  views=E.SubElement(part,'views');view=E.SubElement(views,'breadboardView');E.SubElement(view,'layers',image='breadboard/board.svg');connectors=E.SubElement(part,'connectors')
  aliases={'VIN':'VIN','GND.2':'GND','GND.1':'GND','VP':'GPIO36','VN':'GPIO39','RX2':'GPIO16','TX2':'GPIO17','RX0':'RX0/GPIO3','TX0':'TX0/GPIO1'}
  root=E.fromstring(svg)
  for n,m in enumerate(re.finditer(r"\{ name: '([^']+)', x: ([\d.]+), y: ([\d.]+)",src)):
   name,x,y=m.groups();name=aliases.get(name,'GPIO'+name[1:] if re.fullmatch(r'D\d+',name) else name)
   c=E.SubElement(connectors,'connector',id='connector'+str(n),name=name);v=E.SubElement(E.SubElement(c,'views'),'breadboardView');E.SubElement(v,'p',svgId=f'contact{n}',layer='breadboard')
   E.SubElement(root,'{http://www.w3.org/2000/svg}circle',id=f'contact{n}',cx=x,cy=y,r='0.01',fill='none',opacity='0')
  return part,E.tostring(root)
 if item['id']=='esp32-devkitc-v4':
  # The distributed SVG has malformed/missing connector IDs. Use the existing
  # pad ellipse centres, ordered using Espressif's 19+19 header table.
  root=E.fromstring(raw);index={}
  def walk(el,m):
   m=base.mul(m,base.transform(el.get('transform','')))
   if el.get('id'):index[el.get('id')]=(el,m)
   for child in el:walk(child,m)
  walk(root,base.I);points=[]
  for n in list(range(2,38))+[39,40]:
   el,m=index[f'connector{n}pin']
   if el.tag.rsplit('}',1)[-1]=='g':
    el=next(e for e in el.iter() if e.tag.rsplit('}',1)[-1]=='ellipse');el,m=index[el.get('id')]
   x,y=base.center(el);points.append((m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]))
  points.sort();left=sorted(points[:19],key=lambda p:p[1]);right=sorted(points[19:],key=lambda p:p[1])
  names=['3V3 EN GPIO36 GPIO39 GPIO34 GPIO35 GPIO32 GPIO33 GPIO25 GPIO26 GPIO27 GPIO14 GPIO12 GND GPIO13 GPIO9/SD2 GPIO10/SD3 GPIO11/CMD 5V'.split(),
   'GND GPIO23 GPIO22 TX0/GPIO1 RX0/GPIO3 GPIO21 GND GPIO19 GPIO18 GPIO5 GPIO17 GPIO16 GPIO4 GPIO0 GPIO2 GPIO15 GPIO8/SD1 GPIO7/SD0 GPIO6/CLK'.split()]
  part=E.Element('module');E.SubElement(part,'title').text=item['title'];E.SubElement(part,'author').text='Murat Atasoy, Adil Yildiz; ELMA-IoT distribution'
  views=E.SubElement(part,'views');view=E.SubElement(views,'breadboardView');E.SubElement(view,'layers',image='breadboard/board.svg');connectors=E.SubElement(part,'connectors')
  for n,((x,y),name) in enumerate(zip(left+right,names[0]+names[1])):
   c=E.SubElement(connectors,'connector',id='connector'+str(n),name=name);v=E.SubElement(E.SubElement(c,'views'),'breadboardView');E.SubElement(v,'p',svgId=f'pinway-contact{n}',layer='breadboard')
   E.SubElement(root,'{http://www.w3.org/2000/svg}circle',id=f'pinway-contact{n}',cx=str(x),cy=str(y),r='0.001',fill='none',opacity='0')
  return part,E.tostring(root)
 if item.get('pins'):
  part,_=zipped(fetch(PIN_META[item['pins']]));return part,raw
 if item['path'].endswith('.fzpz'):return zipped(raw)
 part=E.fromstring(raw);image=part.find('views/breadboardView/layers').get('image');return part,fetch(url(item['repo'],str(Path(item['path']).parent/image)))
def prepare(item):
 part,svg=load(item);connectors=part.find('connectors');removed=[]
 for c in list(connectors):
  if 'bottom only' in (c.findtext('description') or ''):
   ref=c.find('views/breadboardView/p');removed.append(ref.get('svgId'));connectors.remove(c);continue
  c.set('name',label(c,item))
 # Remove only underside contact overlays, retaining the supplied top-side illustration.
 root=E.fromstring(svg)
 for parent in root.iter():
  for child in list(parent):
   if child.get('id') in removed:parent.remove(child)
 # Common ground and supply header pins on each board are electrically joined.
 old=part.find('buses')
 if old is not None:part.remove(old)
 buses=E.SubElement(part,'buses')
 for name in ['GND','3V3','5V','VIN']:
  group=[c for c in connectors if c.get('name')==name]
  if len(group)>1:
   bus=E.SubElement(buses,'bus',id=name)
   for c in group:E.SubElement(bus,'nodeMember',connectorId=c.get('id'))
 return part,E.tostring(root)
def main():
 OUT.mkdir(exist_ok=True);CACHE.mkdir(exist_ok=True)
 license_dir=OUT/'licenses';license_dir.mkdir(exist_ok=True)
 for repo in ['wokwi','plum','elma']:(license_dir/(repo+'-MIT.txt')).write_bytes(fetch(url(repo,'LICENSE')))
 (license_dir/'CC-BY-SA-4.0.txt').write_bytes(fetch('https://raw.githubusercontent.com/spdx/license-list-data/main/text/CC-BY-SA-4.0.txt'))
 (license_dir/'CC-BY-SA-3.0.txt').write_bytes((ROOT/'licenses/fritzing-graphics-LICENSE.txt').read_bytes())
 (license_dir/'mkjanke-GPL-3.0.txt').write_bytes(fetch(url('mkjanke','LICENSE')))
 entries=[];base.OUT=OUT;base.EXISTING={}
 for item in PARTS:
  part,svg=prepare(item);payload=docsvg(part,svg)
  base.SOURCES['extra']=(REPOS[item['repo']][0],REPOS[item['repo']][1]);base.fetch=lambda *_:payload
  entry,_=base.convert(('extra',item['path']+'.fzpz'))
  generated=OUT/entry['file'];kind='board-'+item['id'];filename=kind+'.svg';generated.rename(OUT/filename)
  owner,commit,license=REPOS[item['repo']]
  entry.update(kind=kind,title=item['title'],group='ESP boards',file=filename,source=f'https://github.com/{owner}/blob/{commit}/'+urllib.parse.quote(item['path'],safe='/'),license=license)
  if item['id']=='esp32-c3-devkitc-02':
   released=next(b for b in json.loads((OUT/'catalog.json').read_text()) if b['kind']==kind)
   sx,sy=released['width']/entry['width'],released['height']/entry['height']
   remaining=entry['pins'][:]
   for pin in released['pins']:
    name=pin['id'].split(' (')[0]
    candidates=[n for n in remaining if n['id'].split(' (')[0]==name]
    match=min(candidates,key=lambda n:(n['x']*sx-pin['x'])**2+(n['y']*sy-pin['y'])**2)
    pin.update(x=round(match['x']*sx,4),y=round(match['y']*sy,4));remaining.remove(match)
   entry.update(width=released['width'],height=released['height'],pins=released['pins'])
   art=E.parse(OUT/filename).getroot();art.set('width',str(entry['width']/100)+'in');art.set('height',str(entry['height']/100)+'in');(OUT/filename).write_bytes(E.tostring(art))
  entries.append(entry);print(entry['title'],len(entry['pins']))
 (OUT/'catalog.json').write_text(json.dumps(entries,indent=2)+'\n')
 lines=['// Imported existing ESP illustrations. See assets/build-esp/README.md.']
 lines.append("import {styleEspArtwork} from './esp-palette.mjs';")
 for i,b in enumerate(entries):lines.append(f"import svg{i} from '../../assets/build-esp/{b['file']}';")
 lines.append('export default Object.fromEntries(['+','.join(f'[{json.dumps(b["kind"])},svg{i}]' for i,b in enumerate(entries))+"].map(([kind,svg])=>[kind,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(styleEspArtwork(kind,svg))]));")
 lines.append('export const espCredits='+json.dumps({b['kind']:{k:b[k] for k in ['title','author','source','license']} for b in entries},separators=(',',':'))+';')
 (ROOT/'src/designer/esp-artwork.js').write_text('\n'.join(lines)+'\n')
 (OUT/'README.md').write_text('# ESP Breadboard illustrations\n\nExisting SVG/Fritzing graphics, imported without redrawing the boards. Sources are pinned to commits. Adaptations: names/coordinates, common power nets, underside-only contact overlays omitted where marked, inert contact anchors for Wokwi. Source licenses apply to the individual graphics, not unrelated Pinway code.\n\n'+''.join(f'- [{b["title"]}]({b["source"]}) — {b["author"]}; {b["license"]}.\n' for b in entries))
if __name__=='__main__':main()
