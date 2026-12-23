import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';

test('actual Display C++ runtime captures press/release, one-shot hold, touch failure and navigation cleanup',async(t)=>{
 const dir=await mkdtemp(join(tmpdir(),'pinway-display-events-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 await writeFile(join(dir,'runtime.cpp'),await readFile('src-tauri/src/display_scene.cpp.in','utf8'));
 await writeFile(join(dir,'Arduino.h'),`#pragma once
#include <stdint.h>
#include <algorithm>
using std::min;using std::max;
template<class T>T constrain(T v,T a,T b){return std::max(a,std::min(b,v));}
extern unsigned long clockMs;inline unsigned long millis(){return clockMs;}inline void delay(unsigned long n){clockMs+=n;}
`);
 await writeFile(join(dir,'display_ui.h'),`#pragma once
#include <stdint.h>
namespace PinwayHardware {void displayBegin();void displayPixelRows(uint16_t*,int,int);}
`);
 await writeFile(join(dir,'touch.h'),`#pragma once
namespace PinwayHardware {void touchBegin();bool touchPosition(int&,int&,bool&);}
`);
 await writeFile(join(dir,'runtime.h'),'void pinwayDisplaySetup();void pinwayDisplayTick();void pinwayDisplayDelay(unsigned long);');
 await writeFile(join(dir,'scene_data.h'),`#pragma once
#include <stdint.h>
namespace PinwayScene {
constexpr int WIDTH=2,HEIGHT=2,MINIMUM=0,MAXIMUM=2;
struct Run{uint16_t count,color;};struct Patch{uint32_t index;uint16_t count,color;};struct Frame{uint32_t first,count;};struct Slider{int x,y,w,h;};
struct Button{int x,y,w,h;int32_t pressKind,pressTarget,releaseKind,releaseTarget,holdKind,holdTarget;uint32_t holdMs,legacy;};
struct Page{uint32_t baseFirst,baseCount,frameFirst,sliderFirst,sliderCount,buttonFirst,buttonCount;};
extern Button button;extern int drawnPage;
inline Page read_pages(int p){drawnPage=p;return {0,1,0,0,0,0,1};}
inline Run read_bases(int){return {4,0};}inline Patch read_patches(int){return {0,0,0};}inline Frame read_frames(int){return {0,0};}inline Slider read_sliders(int){return {0,0,0,0};}inline Button read_buttons(int){return button;}
}
`);
 await writeFile(join(dir,'test.cpp'),`#include "Arduino.h"
#include "scene_data.h"
#include "runtime.h"
#include <cassert>
unsigned long clockMs=0;bool down=false,valid=true;int x=0,y=0,value=0,writes=0;
namespace PinwayScene {Button button={0,0,2,2,4,1,4,0,4,2,600,0};int drawnPage=0;}
namespace PinwayHardware {void displayBegin(){}void touchBegin(){}void displayPixelRows(uint16_t*,int,int){}bool touchPosition(int& a,int& b,bool& c){a=x;b=y;c=down;return valid;}}
int32_t pinwaySceneRead(){return value;}void pinwaySceneWrite(int32_t v){value=v;writes++;}
void step(unsigned long n){clockMs+=n;pinwayDisplayTick();}
int main(){
 pinwayDisplaySetup();assert(value==0);
 down=true;step(1);assert(value==1&&writes==1);
 step(599);assert(value==1);step(1);assert(value==2&&writes==2);step(3000);assert(writes==2);
 // Release outside the original bounds must still reset a momentary button.
 x=20;y=20;down=false;step(1);assert(value==0&&writes==3);
 x=y=0;down=true;step(1);assert(value==1);valid=false;step(499);assert(value==1);step(1);assert(value==0);step(1000);assert(value==0);
 valid=true;down=false;step(1);
 // Navigating on press cleans up the captured release and cannot click through.
 PinwayScene::button.pressKind=1;PinwayScene::button.pressTarget=1;
 value=1;down=true;step(1);assert(value==0);int count=writes;step(2000);assert(writes==count);assert(PinwayScene::drawnPage==1);
 down=false;step(1);assert(writes==count);
 // Legacy release action is not invoked on press or repeatedly while held.
 PinwayScene::button={0,0,2,2,0,0,2,0,0,0,600,1};down=true;step(1);step(1000);assert(value==0);down=false;step(1);assert(value==1);
 // Old release-only toggle actions must not run on a cancelled/failed touch.
 down=true;step(300);valid=false;step(500);assert(value==1);valid=true;down=false;step(1);
 down=true;step(300);x=y=20;down=false;step(1);assert(value==1);
}
`);
 execFileSync('clang++',['-std=c++11','-Wall','-Wextra','-Werror','-I',dir,join(dir,'runtime.cpp'),join(dir,'test.cpp'),'-o',join(dir,'check')]);assert.doesNotThrow(()=>execFileSync(join(dir,'check')));
});
