//! Supported automatic adapters. Project documents never supply C++ source or include paths.
use crate::projects::Result;
use serde_json::Value;
pub fn number(v:&Value,lo:i64,hi:i64)->Result<i64>{v.as_i64().filter(|n|*n>=lo&&*n<=hi).ok_or("Некоректне налаштування дисплея.".into())}
pub fn dimensions(h:&Value)->Result<(i64,i64)>{
 if h["profile"]=="waveshare169"{return Ok((240,280));}
 if h["profile"]!="lovyangfx"||!matches!(h["library"].as_str(),Some("LovyanGFX"|"Adafruit_GFX")){return Err("Непідтримувана бібліотека дисплея.".into());}
 let c=&h["config"];let (mw,mh)=match c["controller"].as_str(){Some("ST7789")|Some("ILI9341")=>(240,320),Some("ST7735S")=>(132,162),Some("GC9A01")=>(240,240),_=>return Err("Непідтримуваний драйвер дисплея.".into())};
 let w=number(&c["width"],1,mw)?;let height=number(&c["height"],1,mh)?;
 if w+number(&c["offsetX"],0,mw-1)?>mw||height+number(&c["offsetY"],0,mh-1)?>mh{return Err("Дисплей виходить за пам’ять драйвера.".into());}
 let rotation=number(&c["rotation"],0,3)?;
 Ok(if rotation%2==0{(w,height)}else{(height,w)})
}
pub fn source(h:&Value)->Result<String>{
 let (width,height)=dimensions(h)?;
 let c=&h["config"];let controller=c["controller"].as_str().unwrap();
 let touch=c["touch"].as_str().filter(|s|["none","CST816S","FT5x06","GT911","XPT2046"].contains(s)).ok_or("Невідомий контролер тачу.")?;
 let mut keys=vec!["LCD_MOSI","LCD_CLK","LCD_CS","LCD_DC","LCD_RST","LCD_BL"];
 if touch=="XPT2046"{keys.extend(["LCD_MISO","TOUCH_CS","TOUCH_IRQ"]);}else if touch!="none"{keys.extend(["TOUCH_SDA","TOUCH_SCL","TOUCH_RST","TOUCH_IRQ"]);}
 let mut pins=std::collections::HashMap::new();let mut used=std::collections::HashSet::new();
 for key in keys{
  let n=number(&h["pins"][key],-1,99)?;
  if n==-1&&["LCD_CS","LCD_RST","LCD_BL","TOUCH_RST","TOUCH_IRQ"].contains(&key){pins.insert(key,n);continue;}
  if n<0{return Err(format!("{key}: select a connected pin."));}
  if !used.insert(n){return Err(format!("Pin {n} is assigned more than once."));}pins.insert(key,n);
 }
 let pin=|k|*pins.get(k).unwrap_or(&-1);
 let rotation=number(&c["rotation"],0,3)?;
 let invert=c["invert"].as_bool().ok_or("Некоректна інверсія.")?;
 // Validate legacy configuration even when the portable driver's native order is used.
 let swap_rgb=c["rgbOrder"].as_bool().ok_or("Некоректний порядок кольорів.")?;
 let raw_width=number(&c["width"],1,320)?;let raw_height=number(&c["height"],1,320)?;
 let ox=number(&c["offsetX"],0,319)?;let oy=number(&c["offsetY"],0,319)?;
 let (mw,mh)=match controller{"ST7735S"=>(132,162),"GC9A01"=>(240,240),_=>(240,320)};
 let (ox,oy,mw,mh)=if rotation%2==1{(oy,ox,mh,mw)}else{(ox,oy,mw,mh)};
 let col=if rotation&2!=0{mw-width-ox}else{ox};
 let row=if rotation==1||rotation==2{mh-height-oy}else{oy};
 // Preserve Pinway's existing orientation and RGB/BGR convention while using
 // Adafruit's transport and initialization. All supported controllers use MADCTL.
 let orientation=match rotation{0=>0x00,1=>0x64,2=>0xD4,_=>0xB0}|if swap_rgb{0}else{8};
 let mut values=vec![
  ("WIDTH",width.to_string()),("HEIGHT",height.to_string()),("RAW_WIDTH",raw_width.to_string()),("RAW_HEIGHT",raw_height.to_string()),
  ("OFFSET_X",col.to_string()),("OFFSET_Y",row.to_string()),
  ("ROTATION",rotation.to_string()),("INVERT",invert.to_string()),("ORIENTATION",orientation.to_string()),
  ("HEADER",format!("Adafruit_{}.h",if controller=="ST7735S"{"ST7735"}else if controller=="GC9A01"{"GC9A01A"}else{controller})),
  ("CLASS",format!("Adafruit_{}",if controller=="ST7735S"{"ST7735"}else if controller=="GC9A01"{"GC9A01A"}else{controller})),
  ("MISO_ARG",if ["ILI9341","GC9A01"].contains(&controller){",MISO_PIN"}else{""}.into()),
  ("INIT",match controller{"ST7789"=>format!("init({raw_width},{raw_height},SPI_MODE{})",number(c.get("spiMode").unwrap_or(&serde_json::json!(0)),0,3)?),"ST7735S"=>"initR(INITR_BLACKTAB)".into(),_=>"begin()".into()}),
  ("TOUCH_KIND",match touch{"CST816S"=>1,"FT5x06"=>2,"GT911"=>3,"XPT2046"=>4,_=>0}.to_string()),
 ];
 for(k,p)in [("MOSI","LCD_MOSI"),("CLK","LCD_CLK"),("MISO","LCD_MISO"),("CS","LCD_CS"),("DC","LCD_DC"),("RST","LCD_RST"),("BL","LCD_BL"),("SDA","TOUCH_SDA"),("SCL","TOUCH_SCL"),("TOUCH_RST","TOUCH_RST"),("TOUCH_CS","TOUCH_CS"),("TOUCH_IRQ","TOUCH_IRQ")]{values.push((k,pin(p).to_string()));}
 for(k,field,default,max)in [("ADDRESS","address",21,119),("XMIN","xMin",0,65534),("XMAX","xMax",raw_width-1,65535),("YMIN","yMin",0,65534),("YMAX","yMax",raw_height-1,65535),("TOUCH_ROTATION","touchRotation",0,7)]{
  let value=if touch=="none"{default}else{number(&c[field],if field=="address"{8}else{0},max)?};
  values.push((k,if field=="touchRotation"{((value+rotation)&3)|(value&4)}else{value}.to_string()));
 }
 if touch!="none"&&(c["xMax"].as_i64()<=c["xMin"].as_i64()||c["yMax"].as_i64()<=c["yMin"].as_i64()){return Err("Invalid touch calibration range.".into());}
 let mut source=include_str!("display_portable.cpp.in").to_string();
 for(k,v)in values{source=source.replace(&format!("@{k}@"),&v);}
 Ok(source)
}
