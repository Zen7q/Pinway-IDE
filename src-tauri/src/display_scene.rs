use crate::{display_managed::Files,projects::{err,Result}};
use serde_json::{json,Value};
use std::{fs,path::Path};
const PREFIX:&str="src/pinway_display/";
fn integer(v:&Value,lo:i64,hi:i64)->Result<i64>{v.as_i64().filter(|n|*n>=lo&&*n<=hi).ok_or("Некоректне число Display.".into())}
fn geometry(v:&Value,w:i64,h:i64)->Result<[i64;4]>{let a=[integer(&v["x"],0,w-1)?,integer(&v["y"],0,h-1)?,integer(&v["width"],1,w)?,integer(&v["height"],1,h)?];if a[0]+a[2]>w||a[1]+a[3]>h{return Err("Touch-елемент виходить за межі дисплея.".into());}Ok(a)}
fn adapter_hardware(h:&Value)->Value{
 let wave=h["profile"]=="waveshare169";
 let mut hardware=h.clone();
 if wave{hardware=json!({"profile":"lovyangfx","library":"Adafruit_GFX","name":"Waveshare 1.69 Touch LCD","pins":hardware["pins"],"config":{"controller":"ST7789","width":240,"height":280,"offsetX":0,"offsetY":20,"rotation":0,"spiMode":3,"invert":true,"rgbOrder":true,"touch":"CST816S","touchRotation":0,"address":21,"xMin":0,"xMax":239,"yMin":0,"yMax":279}});}
 hardware
}
pub fn generate(doc:&Value,s:&Value)->Result<Files>{
 let (width,height)=crate::display_driver::dimensions(&doc["hardware"])?;let pixel_count=width*height;
 let hardware=adapter_hardware(&doc["hardware"]);
 let mut files=Files::new();
 files.insert(format!("{PREFIX}hardware.h"),"#pragma once\n// Pin configuration is in display_ui.cpp.\n".into());
 files.insert(format!("{PREFIX}display_ui.cpp"),crate::display_driver::source(&hardware)?);
 files.insert(format!("{PREFIX}display_ui.h"),include_str!("../display-templates/waveshare169/display_ui.h").replace("unsigned short","uint16_t").replace("#pragma once","#pragma once\n#include <stdint.h>"));
 files.insert(format!("{PREFIX}touch.h"),include_str!("../display-templates/waveshare169/touch.h").into());
 for name in ["touch.cpp","touch_button.h","display_frames.h"]{files.insert(format!("{PREFIX}{name}"),"// Generated Pinway adapter; implementation in display_ui.cpp.\n".into());}
 files.insert(format!("{PREFIX}THIRD_PARTY.md"),"Adafruit GFX and display drivers — BSD licenses. Sources and full licenses in the bundled display-libraries directory.\n".into());
 let min=integer(&s["min"],-100000,100000)?;let max=integer(&s["max"],min,min+256)?;let states=(max-min+1)as usize;
 integer(&s["initial"],min,max)?;
 if !["static","variable","gpio"].contains(&s["mode"].as_str().unwrap_or("")){return Err("Невідомий режим Display.".into());}
 let pages=s["pages"].as_array().filter(|p|!p.is_empty()&&p.len()<=40).ok_or("Відсутні сторінки Display.")?;
 let source_pages=doc["pages"].as_array().ok_or("Відсутній макет сторінок.")?;
 if pages.len()!=source_pages.len(){return Err("Макет сторінок змінився.".into());}
 let mut bases=String::new();let mut patches=String::new();let mut frames=String::new();let mut sliders=String::new();let mut buttons=String::new();let mut records=String::new();
 let(mut nb,mut np,mut nf,mut ns,mut na)=(0usize,0usize,0usize,0usize,0usize);
 for(index,p)in pages.iter().enumerate(){
  if p["id"]!=source_pages[index]["id"]{return Err("Порядок сторінок змінився.".into());}
  let base=p["base"].as_array().filter(|p|p.len()<=pixel_count as usize).ok_or("Відсутній кадр сторінки.")?;let mut pixels=0;
  for run in base{let n=integer(&run[0],1,65535)?;let c=integer(&run[1],0,65535)?;pixels+=n;bases.push_str(&format!("{{{n},{c}}},\n"));}
  if pixels!=pixel_count{return Err("Неповний кадр сторінки.".into());}
  let patch_frames=p["patches"].as_array().filter(|p|p.len()==states||p.len()==1).ok_or("Відсутні стани сторінки.")?;
  for value in 0..states{
   let changes=patch_frames[if patch_frames.len()==1{0}else{value}].as_array().ok_or("Невідомі графічні зміни.")?;
   let first=np;
   for r in changes{
    let i=integer(&r[0],0,pixel_count-1)?;let n=integer(&r[1],1,65535)?;let c=integer(&r[2],0,65535)?;
    if i+n>pixel_count{return Err("Графічна зміна за межами екрана.".into());}
    patches.push_str(&format!("{{{i},{n},{c}}},\n"));np+=1;
    if np>85000{return Err("Забагато динамічної графіки для ESP32.".into());}
   }
   frames.push_str(&format!("{{{first},{}}},\n",np-first));
  }
  let ps=p["sliders"].as_array().filter(|p|p.len()<=200).ok_or("Некоректні повзунки.")?;
  for v in ps{let g=geometry(v,width,height)?;sliders.push_str(&format!("{{{},{},{},{}}},\n",g[0],g[1],g[2],g[3]));}
  let actions=p["buttons"].as_array().filter(|p|p.len()<=200).ok_or("Некоректні кнопки.")?;
  for v in actions{
   let g=geometry(v,width,height)?;let mut fields=Vec::new();
   for event in ["press","release","hold"]{
    let a=if event=="release"&&v[event].is_null()&&!v["kind"].is_null(){v}else{&v[event]};
    let kind=if a.is_null(){0}else{integer(&a["kind"],0,4)?};
    let target=if kind==0{0}else{integer(&a["target"],if kind==4{min}else{0},if kind==1{pages.len()as i64-1}else if kind==4{max}else{1})?};
    if (kind==4&&s["mode"]!="variable")||([2,3].contains(&kind)&&s["mode"]!="gpio")|| (kind==4&&s["variable"]["readonly"]==true){return Err("Несумісна дія Display.".into());}
    fields.push(format!("{kind},{target}"));
   }
   let hold=if v["holdMs"].is_null(){600}else{integer(&v["holdMs"],200,10000)?};
   let legacy=if v["legacy"].as_bool().unwrap_or(v["press"].is_null()&&v["hold"].is_null()){1}else{0};
   buttons.push_str(&format!("{{{},{},{},{},{},{hold},{legacy}}},\n",g[0],g[1],g[2],g[3],fields.join(",")));
  }
  records.push_str(&format!("{{{nb},{},{nf},{ns},{},{na},{}}},\n",base.len(),ps.len(),actions.len()));
  nb+=base.len();nf+=states;ns+=ps.len();na+=actions.len();
  if nb*4+np*8+nf*8+ns*16+na*48>850000{return Err("Графіка дисплея перевищує бюджет Flash ESP32.".into());}
 }
 if np==0{patches.push_str("{0,1,0},\n");}if ns==0{sliders.push_str("{0,0,0,0},\n");}if na==0{buttons.push_str("{0,0,0,0,0,0,0,0,0,0,600,0},\n");}
 let readers=[("Run","bases"),("Patch","patches"),("Frame","frames"),("Slider","sliders"),("Button","buttons"),("Page","pages")].iter().map(|(ty,name)|format!("inline {ty} read_{name}(uint32_t index){{\n#if defined(ARDUINO_ARCH_AVR)\n {ty} value;\n#if defined(RAMPZ)\n memcpy_PF(&value,pgm_get_far_address({name})+index*sizeof({ty}),sizeof({ty}));\n#else\n memcpy_P(&value,{name}+index,sizeof({ty}));\n#endif\n return value;\n#else\n return {name}[index];\n#endif\n}}\n")).collect::<String>();
 let header=format!("// Generated by Pinway Display.\n#pragma once\n#include <stdint.h>\n#if defined(ARDUINO_ARCH_AVR)\n#include <avr/pgmspace.h>\n#define PINWAY_FLASH PROGMEM\n#else\n#define PINWAY_FLASH\n#endif\nnamespace PinwayScene {{\nconstexpr int WIDTH={width},HEIGHT={height};constexpr int32_t MINIMUM={min},MAXIMUM={max};\nstruct Run{{uint16_t count,color;}};\nstruct Patch{{uint32_t index;uint16_t count,color;}};\nstruct Frame{{uint32_t first,count;}};\nstruct Slider{{int x,y,w,h;}};\nstruct Button{{int x,y,w,h;int32_t pressKind,pressTarget,releaseKind,releaseTarget,holdKind,holdTarget;uint32_t holdMs,legacy;}};\nstruct Page{{uint32_t baseFirst,baseCount,frameFirst,sliderFirst,sliderCount,buttonFirst,buttonCount;}};\nconst Run bases[] PINWAY_FLASH={{\n{bases}}};\nconst Patch patches[] PINWAY_FLASH={{\n{patches}}};\nconst Frame frames[] PINWAY_FLASH={{\n{frames}}};\nconst Slider sliders[] PINWAY_FLASH={{\n{sliders}}};\nconst Button buttons[] PINWAY_FLASH={{\n{buttons}}};\nconst Page pages[] PINWAY_FLASH={{\n{records}}};\n{readers}\n}}\n");
 files.insert(format!("{PREFIX}scene_data.h"),header);
 files.insert(format!("{PREFIX}runtime.cpp"),include_str!("display_scene.cpp.in").into());
 files.insert(format!("{PREFIX}runtime.h"),"#pragma once\nvoid pinwayDisplaySetup();\nvoid pinwayDisplayTick();\nvoid pinwayDisplayDelay(unsigned long duration);\n".into());
 files.insert(format!("{PREFIX}README.md"),"# Pinway Display\n\nЦі файли створено з макета та контактів Display. Code залишається твоїм; Pinway додає виклики запуску/тачу в копію для компіляції. Звичайні delay() в головному .ino обслуговують дисплей під час очікування.\n\nРучні зміни захищено .pinway/display-generated.json. При конфлікті Pinway покаже різницю та зупинить збірку без перезапису. Змінюй графіку та контакти в Display.\n".into());
 Ok(files)
}
/// Generate project-owned files without invoking a compiler or touching a port.
pub fn sync_project(project:&crate::projects::Project,input:&Value)->Result<Value>{
 let mut layout=crate::display::load(&project.root)?;
 if layout["hardware"].is_null(){return Err("Choose and configure a physical display first.".into());}
 layout.as_object_mut().ok_or("Invalid Display document.")?.remove("hardwarePreview");
 if input["source"]!=layout{return Err("Display changed during generation. Generate again.".into());}
 let scene=&input["scene"];
 let original=fs::read_to_string(&project.primary).map_err(err)?;
 entry(&original,scene)?;
 let files=generate(&layout,scene)?;
 let conflicts=crate::display_managed::sync(&project.root,&files)?;
 let paths:Vec<_>=files.keys().map(|name|project.root.join(name)).collect();
 Ok(json!({"ok":conflicts.is_empty(),"files":paths,"generatedConflicts":conflicts,"entry":project.root.join("src/pinway_display/display_ui.cpp")}))
}
// Mask comments and quoted literals without changing byte offsets used for edits.
fn mask(code:&str)->String{
 let bytes=code.as_bytes();let mut out=bytes.to_vec();let mut i=0;
 while i<bytes.len(){
  let start=i;
  if bytes[i..].starts_with(b"R\"") {
   let rest=&code[i+2..];
   if let Some(open)=rest.find('(').filter(|n|*n<=16){let close=format!("){}\"",&rest[..open]);if let Some(end)=rest[open+1..].find(&close){i=i+2+open+1+end+close.len();}else{i=bytes.len();}}else{i+=2;}
  }
  else if bytes[i..].starts_with(b"//"){while i<bytes.len()&&bytes[i]!=b'\n'{i+=1;}}
  else if bytes[i..].starts_with(b"/*"){i+=2;while i+1<bytes.len()&&!bytes[i..].starts_with(b"*/"){i+=1;}i=(i+2).min(bytes.len());}
  else if bytes[i]==b'"'||bytes[i]==b'\''{let quote=bytes[i];i+=1;while i<bytes.len(){if bytes[i]==b'\\'{i=(i+2).min(bytes.len());continue;}let end=bytes[i]==quote;i+=1;if end{break;}}}
  else{i+=1;continue;}
  for b in &mut out[start..i]{if *b!=b'\n'{*b=b' ';}}
 }
 String::from_utf8(out).unwrap_or_default()
}
pub fn entry(code:&str,s:&Value)->Result<String>{
 if s["code"].as_str()!=Some(code){return Err("Code змінився під час генерації. Повтори збірку.".into());}
 let clean=mask(code);let mut edits=Vec::new();
 for f in ["setup","loop"]{
  let re=regex::Regex::new(&format!(r"\bvoid\s+({f})\s*\(\s*(?:void\s*)?\)\s*\{{")).map_err(err)?;
  let matches:Vec<_>=re.captures_iter(&clean).filter(|c|clean.as_bytes()[..c.get(0).unwrap().start()].iter().fold(0i32,|depth,b|depth+if *b==b'{'{1}else if *b==b'}'{-1}else{0})==0).collect();if matches.len()!=1{return Err(format!("Потрібна однозначна void {f}() у головному скетчі."));}
  let m=matches[0].get(1).unwrap();edits.push((m.start(),m.end(),format!("pinwayUser_{f}")));
 }
 let delays=regex::Regex::new(r"\b(delay)\s*\(").unwrap();
 for m in delays.captures_iter(&clean){let m=m.get(1).unwrap();if !clean[..m.start()].trim_end().ends_with(['.',':','>']){edits.push((m.start(),m.end(),"pinwayDisplayDelay".into()));}}
 let mut result=code.to_owned();edits.sort_by_key(|e|e.0);for(start,end,text)in edits.into_iter().rev(){result.replace_range(start..end,&text);}
 let bridge=match s["mode"].as_str(){
  Some("variable")=>{
   let v=&s["variable"];let name=v["name"].as_str().filter(|s|regex::Regex::new(r"^[A-Za-z_]\w{0,62}$").unwrap().is_match(s)).ok_or("Некоректна змінна Code.")?;
   let write=if v["readonly"].as_bool().unwrap_or(false){"(void)value;".to_owned()}else{format!("{name}=value;")};
   format!("int32_t pinwaySceneRead(){{return int32_t(lround(double({name})));}}\nvoid pinwaySceneWrite(int32_t value){{{write}}}\nvoid pinwaySceneInitialize(){{}}\n")
  },
  Some("gpio")=>{let pin=integer(&s["gpio"],0,99)?;format!("static int pinwayGpioValue=0;\nint32_t pinwaySceneRead(){{return digitalRead({pin})?1:0;}}\nvoid pinwaySceneWrite(int32_t value){{pinwayGpioValue=!!value;digitalWrite({pin},value?HIGH:LOW);}}\nvoid pinwaySceneInitialize(){{pinMode({pin},OUTPUT);digitalWrite({pin},LOW);}}\n")},
  Some("static")=>"int32_t pinwaySceneRead(){return 0;}\nvoid pinwaySceneWrite(int32_t){}\nvoid pinwaySceneInitialize(){}\n".into(),
  _=>return Err("Невідомий режим Display.".into())
 };
 Ok(format!("#include <Arduino.h>\n#include <math.h>\n#include \"src/pinway_display/runtime.h\"\n{result}\n// Pinway entry hooks, generated only in the build copy.\n{bridge}\nvoid setup(){{pinwayUser_setup();pinwaySceneInitialize();pinwayDisplaySetup();}}\nvoid loop(){{pinwayDisplayTick();pinwayUser_loop();pinwayDisplayTick();}}\n"))
}
pub fn stage_entry(staged:&Path,s:&Value)->Result<()>{let file=staged.join(format!("{}.ino",staged.file_name().unwrap().to_string_lossy()));let code=fs::read_to_string(&file).map_err(err)?;fs::write(file,entry(&code,s)?).map_err(err)}

#[cfg(test)]mod tests{
 use super::*;
 fn hardware()->Value{json!({"profile":"waveshare169","pins":{"LCD_MOSI":23,"LCD_CLK":18,"LCD_CS":27,"LCD_DC":26,"LCD_RST":25,"LCD_BL":32,"TOUCH_SDA":21,"TOUCH_SCL":22,"TOUCH_RST":33,"TOUCH_IRQ":13}})}
 #[test]fn generates_portable_board_fixtures(){
  let temp=tempfile::tempdir().unwrap();let root=std::env::var_os("PINWAY_BOARD_FIXTURES").map(std::path::PathBuf::from).unwrap_or_else(||temp.path().to_path_buf());
  for(name,mosi,clk,cs,dc,rst,bl)in [("Uno",11,13,10,9,8,7),("Mega",51,52,53,49,48,47),("ESP32",23,18,27,26,25,32),("C3",6,4,7,2,3,10),("S3",11,12,10,9,8,7),("C6",7,6,10,3,2,1),("C5",7,6,10,3,2,1)]{
   let hardware=json!({"profile":"lovyangfx","library":"Adafruit_GFX","config":{"controller":"ST7789","width":240,"height":240,"offsetX":0,"offsetY":0,"rotation":0,"invert":true,"rgbOrder":false,"touch":"none"},"pins":{"LCD_MOSI":mosi,"LCD_CLK":clk,"LCD_CS":cs,"LCD_DC":dc,"LCD_RST":rst,"LCD_BL":bl}});
   let code="void setup(){}\nvoid loop(){delay(10);}";
   let scene=json!({"mode":"static","min":0,"max":0,"initial":0,"code":code,"pages":[{"id":"home","base":[[57600,0]],"patches":[[]],"sliders":[],"buttons":[]}]});
   let doc=json!({"hardware":hardware,"pages":[{"id":"home"}]});let files=generate(&doc,&scene).unwrap();
   let dir=root.join(name);fs::create_dir_all(&dir).unwrap();assert!(crate::display_managed::sync(&dir,&files).unwrap().is_empty());fs::write(dir.join(format!("{name}.ino")),entry(code,&scene).unwrap()).unwrap();
   assert!(!files["src/pinway_display/display_ui.cpp"].contains("@"));
  }
 }
 #[test]fn generates_project_files_without_a_board_or_compiler_and_preserves_manual_edits(){
  let temp=tempfile::tempdir().unwrap();let code="void setup(){}\nvoid loop(){delay(10);}";
  let project=crate::projects::create(temp.path(),"GenerateOnly",code).unwrap();
  let doc=json!({"format":"pinway.display/1","hardware":hardware(),"pages":[{"id":"home"}]});
  crate::display::save(&project.root,&doc,&Value::Null).unwrap();
  let scene=json!({"mode":"static","min":0,"max":0,"initial":0,"code":code,"pages":[{"id":"home","base":[[65535,0],[1665,0]],"patches":[[]],"sliders":[],"buttons":[]}]});
  let mut input=json!({"source":doc,"scene":scene});
  let result=sync_project(&project,&input).unwrap();assert_eq!(result["ok"],true);
  assert!(project.root.join("src/pinway_display/runtime.cpp").is_file());
  assert_eq!(fs::read_to_string(&project.primary).unwrap(),code);
  let file=project.root.join("src/pinway_display/scene_data.h");fs::write(&file,"manual edit").unwrap();
  input["scene"]["pages"][0]["base"]=json!([[65535,65535],[1665,65535]]);
  let result=sync_project(&project,&input).unwrap();assert_eq!(result["ok"],false);assert!(!result["generatedConflicts"].as_array().unwrap().is_empty());
  assert_eq!(fs::read_to_string(file).unwrap(),"manual edit");
  input["source"]["stale"]=json!(true);assert!(sync_project(&project,&input).is_err());
 }
 #[test]fn generates_supported_adapters_and_validates_geometry(){
  let temp=tempfile::tempdir().unwrap();let root=std::env::var_os("PINWAY_ADAPTER_FIXTURES").map(std::path::PathBuf::from).unwrap_or_else(||temp.path().to_path_buf());
  for (index,(controller,w,h,touch,rotation)) in [("ST7789",240,240,"none",0),("ST7789",240,320,"CST816S",0),("ILI9341",240,320,"XPT2046",1),("GC9A01",240,240,"FT5x06",0),("ST7735S",128,159,"GT911",0)].iter().enumerate(){
   let hardware=json!({"profile":"lovyangfx","library":"LovyanGFX","name":"Fixture","config":{"controller":controller,"width":w,"height":h,"offsetX":0,"offsetY":0,"rotation":rotation,"invert":true,"rgbOrder":false,"touch":touch,"touchRotation":0,"address":if *touch=="FT5x06"{56}else if *touch=="GT911"{93}else{21},"xMin":0,"xMax":w-1,"yMin":0,"yMax":h-1},"pins":{"LCD_MOSI":23,"LCD_CLK":18,"LCD_CS":27,"LCD_DC":26,"LCD_RST":25,"LCD_BL":32,"LCD_MISO":19,"TOUCH_SDA":21,"TOUCH_SCL":22,"TOUCH_RST":33,"TOUCH_IRQ":13,"TOUCH_CS":4}});
   let (width,height)=crate::display_driver::dimensions(&hardware).unwrap();let pixels=width*height;let mut runs=Vec::new();let mut remain=pixels;while remain>0{let n=remain.min(65535);runs.push(json!([n,0]));remain-=n;}
   let code="void setup(){}\nvoid loop(){delay(10);}";
   let scene=json!({"mode":"static","min":0,"max":0,"initial":0,"code":code,"pages":[{"id":"home","base":runs,"patches":[[]],"sliders":[],"buttons":[]}]});
   let doc=json!({"hardware":hardware,"pages":[{"id":"home"}]});let files=generate(&doc,&scene).unwrap();
   assert!(files["src/pinway_display/scene_data.h"].contains(&format!("WIDTH={width},HEIGHT={height}")));
   let dir=root.join(format!("Adapter{index}"));fs::create_dir_all(&dir).unwrap();assert!(crate::display_managed::sync(&dir,&files).unwrap().is_empty());fs::write(dir.join(format!("Adapter{index}.ino")),entry(code,&scene).unwrap()).unwrap();
   let mut bad=scene.clone();bad["pages"][0]["base"]=json!([[1,0]]);assert!(generate(&doc,&bad).is_err());
   let mut bad=doc.clone();bad["hardware"]["config"]["controller"]=json!("Injected;code");assert!(generate(&bad,&scene).is_err());
   let mut bad=doc.clone();bad["hardware"]["pins"]["LCD_DC"]=json!(18);assert!(generate(&bad,&scene).is_err());
  }
 }
 #[test]fn validates_model_pins_and_keeps_comments_out_of_hooks(){
  let mut h=hardware();assert!(crate::display_driver::source(&adapter_hardware(&h)).unwrap().contains("CS_PIN=27"));h["pins"]["LCD_CS"]=json!(21);assert!(crate::display_driver::source(&adapter_hardware(&h)).is_err());h["pins"]["LCD_CS"]=json!(6);assert!(crate::display_driver::source(&adapter_hardware(&h)).is_ok());h["pins"]["LCD_CS"]=json!(100);assert!(crate::display_driver::source(&adapter_hardware(&h)).is_err());
  let code="int brightness=190;\nconst char* s=R\"tag(void setup(){ delay(3); } \" quote)tag\";\n// void loop(){}\nvoid setup(){}\nvoid loop(){delay(1000);}\n";
  let scene=json!({"mode":"variable","variable":{"name":"brightness"},"code":code});let result=entry(code,&scene).unwrap();assert!(result.contains("pinwayDisplayDelay(1000)"));assert!(result.contains("R\"tag(void setup(){ delay(3); } \" quote)tag\""));assert!(result.contains("brightness=value;"));
 }
 #[test]fn generates_press_release_hold_and_rejects_invalid_targets(){
  let temp=tempfile::tempdir().unwrap();let root=std::env::var_os("PINWAY_EVENT_FIXTURE").map(std::path::PathBuf::from).unwrap_or_else(||temp.path().join("DisplayEvents"));fs::create_dir_all(&root).unwrap();
  let code="int disp=0;\nvoid setup(){}\nvoid loop(){delay(10);}";
  let mut scene=json!({"code":code,"mode":"variable","variable":{"name":"disp"},"min":0,"max":2,"initial":0,"pages":[{"id":"home","base":[[65535,0],[1665,0]],"patches":[[]],"sliders":[],"buttons":[{"x":20,"y":20,"width":100,"height":40,"press":{"kind":4,"target":1},"release":{"kind":4,"target":0},"hold":{"kind":4,"target":2},"holdMs":600}]}]});
  let doc=json!({"hardware":hardware(),"pages":[{"id":"home"}]});let files=generate(&doc,&scene).unwrap();assert!(files["src/pinway_display/scene_data.h"].contains("{20,20,100,40,4,1,4,0,4,2,600,0}"));
  assert!(crate::display_managed::sync(&root,&files).unwrap().is_empty());fs::write(root.join(format!("{}.ino",root.file_name().unwrap().to_string_lossy())),entry(code,&scene).unwrap()).unwrap();
  if let Some(folder)=std::env::var_os("PINWAY_EVENT_UNO_FIXTURE"){
   let folder=std::path::PathBuf::from(folder);fs::create_dir_all(&folder).unwrap();let mut uno=doc.clone();uno["hardware"]["pins"]=json!({"LCD_MOSI":11,"LCD_CLK":13,"LCD_CS":10,"LCD_DC":8,"LCD_RST":9,"LCD_BL":6,"TOUCH_SDA":18,"TOUCH_SCL":19,"TOUCH_RST":7,"TOUCH_IRQ":2});
   let files=generate(&uno,&scene).unwrap();assert!(crate::display_managed::sync(&folder,&files).unwrap().is_empty());fs::write(folder.join(format!("{}.ino",folder.file_name().unwrap().to_string_lossy())),entry(code,&scene).unwrap()).unwrap();
  }
  scene["pages"][0]["buttons"][0]["press"]["target"]=json!(3);assert!(generate(&doc,&scene).is_err());scene["pages"][0]["buttons"][0]["press"]["target"]=json!(1);
  scene["variable"]["readonly"]=json!(true);assert!(generate(&doc,&scene).is_err());scene["variable"]["readonly"]=json!(false);scene["pages"][0]["buttons"][0]["holdMs"]=json!(1);assert!(generate(&doc,&scene).is_err());
 }
 #[test]fn generates_fresh_project_with_no_example_files(){
  let temp=tempfile::tempdir().unwrap();let folder=std::env::var_os("PINWAY_SCENE_FIXTURE").map(std::path::PathBuf::from).unwrap_or_else(||temp.path().join("SceneCheck"));fs::create_dir_all(&folder).unwrap();
  let code="const int ledPin=14;\nint brightness=190;\nvoid setup(){ledcAttach(ledPin,5000,8);}\nvoid loop(){ledcWrite(ledPin,brightness);delay(1000);}\n";
  let base=json!([[65535,0],[1665,0]]);
  let scene=json!({"mode":"variable","variable":{"name":"brightness"},"min":0,"max":255,"initial":190,"code":code,"pages":[{"id":"home","base":base,"patches":[[]],"sliders":[],"buttons":[{"x":20,"y":100,"width":200,"height":60,"kind":1,"target":1}]},{"id":"control","base":base,"patches":[[]],"sliders":[{"x":20,"y":120,"width":200,"height":48}],"buttons":[]}]});
  let doc=json!({"hardware":hardware(),"pages":[{"id":"home"},{"id":"control"}]});
  let files=generate(&doc,&scene).unwrap();assert!(crate::display_managed::sync(&folder,&files).unwrap().is_empty());
  assert!(fs::read_to_string(folder.join("src/pinway_display/display_ui.cpp")).unwrap().contains("namespace PinwayHardware"));
  let output=entry(code,&scene).unwrap();assert!(output.contains("pinwayDisplayDelay(1000)"));fs::write(folder.join(format!("{}.ino",folder.file_name().unwrap().to_string_lossy())),output).unwrap();
 }
}
