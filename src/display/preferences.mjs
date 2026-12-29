const key='pinway.displayPreferences';
export const displayDefaults=Object.freeze({rulers:true,grid:false,bounds:false,console:false,snap:1});
export function sanitizeDisplayPreferences(value={}){const p={...displayDefaults};for(const k of ['rulers','grid','bounds','console'])if(typeof value?.[k]==='boolean')p[k]=value[k];if([1,2,4,5,8,10,16].includes(value?.snap))p.snap=value.snap;return p;}
export function readDisplayPreferences(){try{return sanitizeDisplayPreferences(JSON.parse(localStorage.getItem(key)));}catch{return {...displayDefaults};}}
export function saveDisplayPreferences(value,notify=true){const p=sanitizeDisplayPreferences(value);localStorage.setItem(key,JSON.stringify(p));if(notify)window.dispatchEvent(new window.CustomEvent('pinway-display-settings',{detail:p}));return p;}
