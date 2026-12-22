// Host-only substitutes for device APIs. The tested HTTP and lease code is the
// actual generated C++ runtime. These substitutes never access hardware.
#pragma once
#include <string>
#include <map>
#include <vector>
#include <functional>
#include <sstream>
#include <iomanip>
#include <cstdint>
#include <cstdlib>
#include <cstdio>
#include <cmath>
#include <type_traits>
#define PROGMEM
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define WIFI_STA 1
#define WIFI_AP_STA 3
#define WL_CONNECTED 3
#define HTTP_GET 0
#define HTTP_POST 1
class String {
 std::string value;
 public:
 String(){} String(const char* s):value(s?s:""){} String(const std::string& s):value(s){} String(char c):value(1,c){}
 template<typename T,typename=typename std::enable_if<std::is_integral<T>::value&&!std::is_same<T,char>::value>::type> String(T n):value(std::to_string(n)){}
 String(double n,unsigned digits=6){std::ostringstream s;s<<std::fixed<<std::setprecision(digits)<<n;value=s.str();}
 unsigned length()const{return value.size();} void reserve(unsigned n){value.reserve(n);} const char* c_str()const{return value.c_str();}
 char operator[](unsigned i)const{return value[i];} String& operator+=(const String& s){value+=s.value;return *this;}
 friend String operator+(String a,const String& b){a+=b;return a;} friend bool operator==(const String&a,const String&b){return a.value==b.value;} friend bool operator!=(const String&a,const String&b){return !(a==b);}
 double toDouble()const{return std::strtod(value.c_str(),nullptr);} void trim(){auto a=value.find_first_not_of(" \t\r\n"),b=value.find_last_not_of(" \t\r\n");value=a==std::string::npos?"":value.substr(a,b-a+1);}
 int indexOf(char c)const{auto at=value.find(c);return at==std::string::npos?-1:int(at);} std::string str()const{return value;}
};
inline uint32_t fakeMillis=0;
inline uint32_t millis(){return fakeMillis;} inline void delay(unsigned long n){fakeMillis+=n;}
inline std::map<int,int> pins;inline void pinMode(int,int){} inline void digitalWrite(int p,int v){pins[p]=v;}inline int digitalRead(int p){return pins[p];}
struct SerialMock{template<class T>void print(T){}template<class T>void println(T){}void println(){}};inline SerialMock Serial;
struct IPAddress{String toString()const{return "192.168.4.1";}};
struct WiFiMock{
 int state=0,scans=-2,connectCalls=0;String currentSsid,currentPassword;bool accessPoint=false;
 void mode(int){}void persistent(bool){}bool setHostname(const char*){return true;}bool hostname(const char*){return true;}
 void begin(const char*s,const char*p){currentSsid=s;currentPassword=p;connectCalls++;}int status(){return state;}
 bool softAP(const char*,const char*,int,bool,unsigned){accessPoint=true;return true;}IPAddress softAPIP(){return {};}IPAddress localIP(){return {};}
 int scanComplete(){return scans;}void scanNetworks(bool){scans=-1;}void scanDelete(){scans=-2;}String SSID(int){return "Test WiFi";}String SSID(){return currentSsid;}String psk(){return currentPassword;}
};inline WiFiMock WiFi;
struct MDNSMock{bool begin(const char*){return true;}void addService(const char*,const char*,int){}void update(){}};inline MDNSMock MDNS;
struct DNSServer{void start(int,const char*,IPAddress){}void processNextRequest(){}};
struct File{
 std::string* data=nullptr;unsigned offset=0;
 operator bool()const{return data!=nullptr;}void print(const String& value){if(data)*data+=value.str();}void close(){}
 String readStringUntil(char c){if(!data)return "";auto end=data->find(c,offset);if(end==std::string::npos)end=data->size();String result=data->substr(offset,end-offset);offset=end<data->size()?end+1:end;return result;}
 String readString(){if(!data)return "";String result=data->substr(offset);offset=data->size();return result;}
};
struct LittleFSMock{bool available=false;std::map<std::string,std::string> data;bool begin(bool=false){return available;}File open(const char* name,const char* mode){if(!available)return {};if(*mode=='w')data[name]="";if(!data.count(name))return {};return {&data[name]};}};inline LittleFSMock LittleFS;
struct Preferences{static inline std::map<std::string,String> data;bool begin(const char*,bool){return true;}void end(){}unsigned putString(const char*k,const String&v){data[k]=v;return v.length();}String getString(const char*k,const String&d=""){return data.count(k)?data[k]:d;}};
inline uint32_t esp_random(){static uint32_t mockOnly=0;return ++mockOnly;}
class WebServer{
 public:
 std::map<std::string,std::function<void()>> routes;std::map<std::string,String> arguments,headers;int code=0;String response;bool allowAuth=true;
 WebServer(int){}void collectHeaders(const char**,int){}void collectHeaders(const char*,const char*){}bool authenticate(const char*,const char*){return allowAuth;}void requestAuthentication(){code=401;}
 String header(const char*n){return headers[n];}String hostHeader(){return "192.168.4.1";}String arg(const char*n){return arguments[n];}
 void on(const char*path,int method,std::function<void()>fn){routes[std::to_string(method)+path]=fn;}void onNotFound(std::function<void()>fn){routes["notFound"]=fn;}
 void send(int status,const char*,const String&body){code=status;response=body;}void send_P(int status,const char*,const char*body){code=status;response=body;}void sendHeader(const char*,const String&){}void begin(){}void handleClient(){}
 void request(const char*path,int method,const std::map<std::string,String>&args={},const String&token=""){arguments=args;headers={{"X-Pinway-Client",token}};code=0;response="";auto key=std::to_string(method)+path;if(routes.count(key))routes[key]();else routes["notFound"]();}
};

using ESP8266WebServer=WebServer;
extern "C" inline uint32_t os_random(){return esp_random();}
