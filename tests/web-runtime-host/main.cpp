#include <cassert>
#include <iostream>
#include <regex>
#include "src/pinway_web/runtime.cpp"
#include "Demo.ino"
String sessionToken(){server.request("/api/session",HTTP_POST);assert(server.code==200);std::smatch m;std::string text=server.response.str();assert(std::regex_search(text,m,std::regex("token\":\"([^\"]+)")));return m[1].str();}
void event(const String&token,unsigned component,unsigned event,double value=0,double x=0,double y=0){server.request("/api/command",HTTP_POST,{{"component",String(component)},{"event",String(event)},{"value",String(value)},{"x",String(x)},{"y",String(y)}},token);}
int main(){
 setup();assert(WiFi.connectCalls==1);assert(!WiFi.accessPoint);fakeMillis=12001;pinwayWebTick();assert(WiFi.accessPoint);
 String a=sessionToken(),b=sessionToken();fakeMillis+=200;
 event(a,0,3,60);assert(server.code==200&&brightness==60);
 server.request("/api/state",HTTP_GET,{},b);assert(server.code==200);assert(server.response.str().find("\"brightness\":60")!=std::string::npos);
 brightness=71;server.request("/api/state",HTTP_GET,{},a);assert(server.response.str().find("\"brightness\":71")!=std::string::npos);
 event(a,999,3,20);assert(server.code==400&&brightness==71);
 fakeMillis+=200;event(a,0,3,1000);assert(server.code==422&&brightness==71);
 event(a,3,3,0,-20,15);assert(server.code==200&&motorX==-20&&motorY==15);
 event(b,3,3,0,90,90);assert(server.code==409&&motorX==-20);
 event(a,3,1);assert(server.code==200&&motorX==0&&motorY==0);
 event(b,3,3,0,30,40);assert(server.code==429&&controls[3].owner==-1);fakeMillis+=200;event(b,3,3,0,30,40);assert(server.code==200&&motorX==30);
 fakeMillis+=1801;pinwayWebTick();assert(motorX==0&&motorY==0);assert(controls[3].owner==-1);
 a=sessionToken();fakeMillis+=200;event(a,2,0);assert(server.code==200&&motorX==100);
 fakeMillis+=650;pinwayWebTick();assert(holds==1);pinwayWebTick();assert(holds==1);
 event(a,2,1);assert(server.code==200&&motorX==0);
 server.allowAuth=false;event(a,0,3,1);assert(server.code==401&&brightness==71);server.allowAuth=true;
 server.request("/api/network/scan",HTTP_POST,{},a);assert(server.code==202&&WiFi.scans==-1);
 WiFi.scans=2;server.request("/api/network/scan",HTTP_POST,{},a);assert(server.code==200);
 server.request("/api/network/setup",HTTP_POST,{{"ssid","OtherNetwork"},{"password","other-pass"}},a);assert(server.code==200&&WiFi.currentSsid=="OtherNetwork");
 server.request("/api/network/setup",HTTP_POST,{{"ssid"," Hidden network "},{"password",String(std::string(64,'a'))}},a);assert(server.code==200&&WiFi.currentSsid==" Hidden network ");
 server.request("/api/network/setup",HTTP_POST,{{"ssid","OtherNetwork"},{"password",String(std::string(64,'z'))}},a);assert(server.code==400);
 fakeMillis+=2000;pinwayWebTick();for(unsigned i=0;i<PW_CLIENTS;i++)sessionToken();server.request("/api/session",HTTP_POST);assert(server.code==503);
 // Rejection must not partially mutate a binding before validating its action.
 precise=20;calls=0;assert(!PinwayWeb::command(4,3,20.5,0,0,String()));assert(precise==20&&calls==0);
 assert(PinwayWeb::command(4,3,21,0,0,String()));assert(precise==21&&calls==1);
 unsigned tinyField=0;for(unsigned i=0;i<PinwayWeb::fieldCount;i++)if(String(PinwayWeb::fieldName(i))=="tiny")tinyField=i;
 assert(PinwayWeb::fieldValue(tinyField).toDouble()==tiny);
 assert(PinwayWeb::numeric(1e-8).toDouble()==1e-8);assert(PinwayWeb::numeric(1.2345678901234567).toDouble()==1.2345678901234567);
 assert(PinwayWeb::numeric(INFINITY)=="null");assert(PinwayWeb::numeric(NAN)=="null");
 String ssid=PW_STA_SSID,password=PW_STA_PASSWORD;
#if defined(ESP8266)
 LittleFS.available=true;assert(saveNetwork("SavedNetwork","saved-password"));loadNetwork(ssid,password);assert(ssid=="SavedNetwork"&&password=="saved-password");
 LittleFS.data["/pinway-wifi"]="pinway-wifi/2\nOldFirmwareSSID\nold-firmware-password\nOldSavedNetwork\nold-saved-password";
 ssid=PW_STA_SSID;password=PW_STA_PASSWORD;loadNetwork(ssid,password);assert(ssid==PW_STA_SSID&&password==PW_STA_PASSWORD);
 LittleFS.data["/pinway-wifi"]="LegacyNetwork\nlegacy-password";
 ssid=PW_STA_SSID;password=PW_STA_PASSWORD;loadNetwork(ssid,password);assert(ssid==PW_STA_SSID);
 ssid="";password="";loadNetwork(ssid,password);assert(ssid=="LegacyNetwork"&&password=="legacy-password");
#else
 assert(saveNetwork("SavedNetwork","saved-password"));loadNetwork(ssid,password);assert(ssid=="SavedNetwork"&&password=="saved-password");
 Preferences::data["source"]="old-firmware-config";ssid=PW_STA_SSID;password=PW_STA_PASSWORD;loadNetwork(ssid,password);assert(ssid==PW_STA_SSID&&password==PW_STA_PASSWORD);
#endif
 std::cout<<"PASS shared firmware state, typed allowlist, joystick ownership/release/expiry, one-shot hold, auth gate, async network setup and bounded clients, atomic rejection, numeric precision and firmware network precedence\n";
}
