// Old documents keep their single action on release, matching physical firmware.
export const eventNames=['press','release','hold'];
export function eventAction(e,event){return e.events?.[event]??(event==='release'?e.action:{type:'none'});}
export function actions(e){return eventNames.map(event=>({event,action:eventAction(e,event)}));}
export function setEventAction(e,event,action){e.events??={};if(event==='release')e.action=action;else (e.events??={})[event]=action;if(e.events?.release)delete e.events.release;}
export function holdDelay(e){return e.holdMs??600;}
