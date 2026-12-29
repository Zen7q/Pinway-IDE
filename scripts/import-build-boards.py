#!/usr/bin/env python3
"""Rebuild the bundled Breadboard component library from pinned CC BY-SA sources.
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
# Complete illustrated modules/components, rather than bare PCB-only footprints.
EXTRAS=['HC-SR04 Ultrasonic Distance Sensor','DS18B20','Humidity_and_Temperature_Sensor_RHT03','Humidity_Sensor_SHT15','LDR_photocell_300mil','thermistor_300mil','BMP085 Breakout-v13','bmp180_breakout','SparkFun_BME280_Breakout','Sparkfun_IMU_Breakout_MPU-9250','3_Axis_Accelerometer_Breakout___MMA8452Q','InvenSense_MPU6050','infrared_proximity_sensor','Buzzer-v15','Rotary_Encoder_fix','Joystick-Breakout-v11','AD5206 Digital Potentiometer','Dial Potentiometer with switch','Pushbutton','Round Pushbutton','Tilt switch','reedSwitch_500mil','basic-relay','DIP_Relay_D31A','TE_RELAY','servo','stepper_motor_bipolar','stepper_motor_unipolar','L293D','h-bridge','lcd-GDM1602K','GLCD 128x64','Real_Time_Clock_Module___DS1307_RTC_Breakout_Board','NRF24L01+_breakout','led-rgb-4pin-anode','led-rgb-4pin-cathode','basic_power_transistor_npn','basic_power_transistor_pnp','LED Tactile Button Breakout v10','seeed_grove_infrared_emitter','seeed_grove_infrared_receiver']
MODULES=r'BME|BMP|SHT|DHT|AHT|MCP9808|TMP|DS18|HTU|SGP|SCD|LIS3|LSM6|MPU|ADXL|BNO|VL53|APDS|TSL|VEML|TCS34|AS734|PIR|INA2|MAX318|ADS1|MCP3008|Relay|Motor|Servo|NeoPixel|OLED|LCD|TFT|LED Matrix|Rotary|Joystick|Sound|Microphone|GPS|RTC|DS3231|DS1307|PN532|RFM|L293|L298|Soil|PowerBoost|Charger|Battery|Barrel Jack|Capacitive|Button|MCP230|MCP472|Level Shifter|SEN5|MQ[0-9]'
BOARD_PATTERN=r'Adafruit (ESP32|HUZZAH32|Feather (ESP32|M0|M4|RP2040|RP2350|nRF)|QT Py|ItsyBitsy|Metro |Metro$|Trinket|Pro Trinket|Circuit Playground (Bluefruit|Dev Edition|Express))'
EXISTING={b['source']:b for b in json.loads((OUT/'catalog.json').read_text())} if (OUT/'catalog.json').exists() else {}
def source_url(source,path):return f'https://github.com/{SOURCES[source][0]}/blob/{SOURCES[source][1]}/'+urllib.parse.quote(path,safe='/')
def category(source,path,title):
 text=Path(path).stem+' '+title
 if source=='adafruit' and re.match(BOARD_PATTERN,Path(path).stem,re.I):return 'ESP boards' if re.search('esp|huzzah',title,re.I) else 'Adafruit boards'
 if re.search(r'BME|BMP|SHT|DHT|AHT|MCP9808|TMP|DS18|HTU|SGP|SCD|MAX318|SEN5|thermistor|humidity|RHT03',text,re.I):return 'Environment sensors'
 if re.search(r'VL53|ultrasonic|HC.SR04|proximity|infrared',text,re.I):return 'Distance & proximity'
 if re.search(r'LIS3|LSM6|MPU|ADXL|BNO|acceleromet|DOF|IMU|orientation|MMA845|tilt',text,re.I):return 'Motion & orientation'
 if re.search(r'APDS|TSL|VEML|TCS34|AS734|photocell|LDR|light sensor|color sensor',text,re.I):return 'Light & color sensors'
 if re.search(r'OLED|LCD|TFT|LED Matrix|GLCD|PiTFT',text,re.I):return 'Displays'
 if re.search(r'PIR|Soil|gas|MQ[0-9]',text,re.I):return 'Other sensors'
 if re.search(r'INA2|PowerBoost|Charger|Battery|Fuel Gauge|LiPoly|Power Monitor|current sensor',text,re.I):return 'Power & measurement'
 if re.search(r'Relay',text,re.I):return 'Relays'
 if re.search(r'NeoPixel|LED|RGB',text,re.I) and not re.search('button',text,re.I):return 'LEDs & lighting'
 if re.search(r'Rotary|Joystick|Capacitive|Button|reedSwitch|Potentiometer',text,re.I):return 'Inputs & switches'
 if re.search(r'Motor|Servo|L293|L298|h.bridge',text,re.I):return 'Motors & drivers'
 if re.search(r'Microphone|Sound|Audio|Buzzer',text,re.I):return 'Audio'
 if re.search(r'GPS|PN532|RFID|RFM|NRF24|NFC',text,re.I):return 'Communication'
 if re.search(r'RTC|DS3231|DS1307',text,re.I):return 'Time & storage'
 if re.search(r'ADS1|MCP3008|MCP230|MCP472|Level Shifter',text,re.I):return 'Converters & I/O'
 if re.search(r'transistor',text,re.I):return 'Semiconductors'
 if re.search(r'Barrel Jack',text,re.I):return 'Connectors'
 return 'ESP boards' if re.search('esp|wemos|wifi|huzzah',title,re.I) else 'Arduino boards' if 'arduino' in title.lower() else 'Raspberry Pi' if 'raspberry' in title.lower() else 'Other components'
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
 source,path=item
 old=EXISTING.get(source_url(source,path))
 if old and (OUT/old['file']).is_file():return old,''
 raw=fetch(source,path)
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
 group=category(source,path,title)
 filename=kind+'.svg';(OUT/filename).write_bytes(svg)
 return {'kind':kind,'title':title,'group':group,'width':round(w,4),'height':round(h,4),'pins':pins,'file':filename,'author':part.findtext('author') or source,'source':source_url(source,path)},'data:image/svg+xml;base64,'+base64.b64encode(svg).decode()
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 tree=json.loads(fetch('adafruit','README.md') and urllib.request.urlopen('https://api.github.com/repos/adafruit/Fritzing-Library/git/trees/'+SOURCES['adafruit'][1]+'?recursive=1',context=TLS).read())
 ada=[]
 for e in tree['tree']:
  p=e['path']
  if p.startswith('parts/') and p.count('/')==1 and p.endswith('.fzpz') and (re.match(BOARD_PATTERN,Path(p).stem,re.I) or re.search(MODULES,Path(p).stem,re.I)):
   # Colour-only variants add clutter; retain the red matrix illustrations.
   if re.search(r'(Matrix.*(Blue|Green|White|Yellow|Orange))',p,re.I):continue
   ada.append(('adafruit',p))
 items=[('fritzing','core/'+p+'.fzp') for p in CORE+EXTRAS]+ada
 entries=[];art={};errors=[]
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
  pending={pool.submit(convert,item):item for item in items}
  for future in concurrent.futures.as_completed(pending):
   try:entry,image=future.result();entries.append(entry);art[entry['kind']]=image
   except Exception as error:errors.append((pending[future],str(error)))
 entries.sort(key=lambda b:(b['group'],b['title']));(OUT/'catalog.json').write_text(json.dumps(entries,ensure_ascii=False,indent=2)+'\n');
 lines=['// Bundled CC BY-SA board artwork. Attribution: assets/build-boards/ATTRIBUTION.md.']
 lines.append("import {styleEspArtwork} from './esp-palette.mjs';")
 for i,b in enumerate(entries):lines.append(f"import svg{i} from '../../assets/build-boards/{b['file']}';")
 lines.append('export default Object.fromEntries(['+','.join(f'[{json.dumps(b["kind"])},svg{i}]' for i,b in enumerate(entries))+"].map(([kind,svg])=>[kind,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(styleEspArtwork(kind,svg))]));")
 lines.append('export const boardCredits='+json.dumps({b['kind']:{k:b[k] for k in ['title','author','source']} for b in entries},ensure_ascii=False,separators=(',',':'))+';')
 (ROOT/'src/designer/board-artwork.js').write_text('\n'.join(lines)+'\n')
 (OUT/'ATTRIBUTION.md').write_text('# Breadboard component illustrations\n\nGraphics and connector metadata adapted from Fritzing and Adafruit Fritzing Library under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). SVG artwork optimized with SVGO; coordinates, connector labels and packaging adapted for Pinway. This license applies to these assets, not to unrelated Pinway code.\n\n'+''.join(f"- [{b['title']}]({b['source']}) — {b['author']}\n" for b in entries))
 print(f'Imported {len(entries)} component illustrations; skipped {len(errors)} unsupported assets.')
 for item,error in errors:print('Skipped:',item[1],error)
if __name__=='__main__':main()
