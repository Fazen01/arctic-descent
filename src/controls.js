// What every control does on each thing the rider can be on, for keyboard, gamepad and
// touch. One table feeds the hint bar at the start of a run, the How to play panel and
// the labels of the touch buttons, so the three always agree with each other.
// Pure data and text. game.js reads the devices themselves.
//
// A row is {does, keys, pad, touch, hint?, button?}:
//  does    what the control does, in words
//  keys, pad, touch   what to press on each device: key caps separated by spaces, and
//          alternatives separated by ' / '. An underscore stands for a space inside a cap.
//  hint    the short label on the hint bar; rows without one are left off it
//  button  for touch: [code of the touch button, its label], see #touch in shell.html
export const devices=[{id:'keys',name:'Keyboard'},{id:'pad',name:'Gamepad'},{id:'touch',name:'Touch'}];
export const deviceOf=id=>devices.find(d=>d.id===id)??devices[0];

const steer=(does,hint)=>({does,hint,keys:'← → / A D',pad:'Left_stick / D-pad_← →',touch:'‹ ›'});
const rocket={does:'Rocket boost, when it is switched on in Equipment: hold for a burst of thrust',hint:'Rocket',keys:'Shift / B',pad:'L3 / R3',touch:'Rocket',button:['ShiftLeft','Rocket']};
const camera={does:'Change camera',keys:'C',pad:'Y',touch:'Camera_button'};
const pause={does:'Pause / resume',keys:'Esc / P',pad:'Start / B',touch:'Pause_button'};
const restart={does:'Restart run',keys:'R',pad:'Start,_then_Restart',touch:'Pause,_then_Restart'};
const onSnow=[
 steer('Carve left / right','Carve'),
 {does:'Tuck for speed',hint:'Tuck',keys:'↑ / W',pad:'RT / D-pad_↑',touch:'Tuck',button:['ArrowUp','Tuck']},
 {does:'Brake',hint:'Brake',keys:'↓ / S',pad:'LT / D-pad_↓',touch:'Brake',button:['ArrowDown','Brake']},
 {does:'Jump',hint:'Jump',keys:'Space',pad:'A',touch:'Jump',button:['Space','Jump']},
 {does:'Front flip / backflip, in the air. In Realistic physics, hold Jump as well',keys:'↑ ↓',pad:'Right_stick_↑ ↓',touch:'Tuck Brake'},
 {does:'Side flip, in the air',keys:'Q E',pad:'LB RB / Right_stick_← →',touch:'Jump_+_‹ ›'},
 {does:'Grab, in the air: hold it. Steering left or right as the hand goes down picks the grab',keys:'G',pad:'LB_+_RB',touch:'Grab',button:['KeyG','Grab']}
];
// The things a rider can be on. `rows(o)` lists the controls; o.rocket says a rocket pack
// is worn and o.drag that the lift is a drag lift.
export const controlSets={
 ski:{id:'ski',name:'Skis',rows:o=>[...onSnow,
   {does:'Spin a 360 in the air',keys:'X',pad:'X',touch:'Spin',button:['KeyX','Spin']},
   ...(o.rocket?[rocket]:[]),camera,pause,restart]},
 board:{id:'board',name:'Snowboard',rows:o=>[...onSnow,
   {does:'Turn the board round to ride switch. In the air: spin a 180',hint:'Switch',keys:'X',pad:'X',touch:'Switch',button:['KeyX','Switch']},
   ...(o.rocket?[rocket]:[]),camera,pause,restart]},
 sled:{id:'sled',name:'Steering sled',rows:o=>[
   steer('Turn the steering wheel. At a standstill: turn the sled round on the spot','Steer'),
   {does:'Lean forward for speed. When slow: push off with the feet, or walk the sled uphill',hint:'Lean forward, push off when slow',keys:'↑ / W',pad:'RT / D-pad_↑',touch:'Push',button:['ArrowUp','Push']},
   {does:'Brake. Braking in a hard turn keeps the sled from tipping',hint:'Brake',keys:'↓ / S',pad:'LT / D-pad_↓',touch:'Brake',button:['ArrowDown','Brake']},
   ...(o.rocket?[rocket]:[]),camera,pause,restart]},
 snowmobile:{id:'snowmobile',name:'Snowmobile',rows:()=>[
   steer('Steer','Steer'),
   {does:'Throttle',hint:'Throttle',keys:'↑ / W',pad:'RT / D-pad_↑',touch:'Gas',button:['ArrowUp','Gas']},
   {does:'Brake. Held at a standstill: reverse',hint:'Brake, hold to reverse',keys:'↓ / S',pad:'LT / D-pad_↓',touch:'Brake',button:['ArrowDown','Brake']},
   {does:'Get off, once stopped: ski from there, take a lift or drive on',hint:'Get off',keys:'Enter / Space',pad:'A',touch:'Get_off',button:['Space','Get off']},
   camera,pause,restart]},
 lift:{id:'lift',name:'Lifts',rows:o=>[
   {does:'Fast-forward the ride while held',hint:'Hold to fast-forward',keys:'↑ / W',pad:'RT / D-pad_↑',touch:'Fast',button:['ArrowUp','Fast']},
   {does:'Skip to the top',hint:'Skip to the top',keys:'Enter / Space',pad:'A',touch:'Skip',button:['Space','Skip']},
   o.drag===undefined?steer('Chairlift: look around. Drag lift: keep your balance and stay in the track'):steer(o.drag?'Keep your balance and stay in the track':'Look around',o.drag?'Balance':'Look around'),
   camera,pause]}
};
export const controlList=Object.values(controlSets);
export const controlsOf=id=>controlSets[id]??controlSets.ski;
export const controlRows=(id,o={})=>controlsOf(id).rows(o);

const esc=text=>text.replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[ch]);
// The key caps of one row on one device, as HTML: caps side by side, alternatives after a slash.
export function caps(row,device='keys'){
 return row[deviceOf(device).id].split(' / ').map(group=>group.split(' ').map(cap=>'<kbd>'+esc(cap.replaceAll('_',' '))+'</kbd>').join('')).join(' / ');
}
// The hint bar for a list of rows: the first way to do each thing that has a short label.
export function hintHtml(rows,device='keys'){
 const d=deviceOf(device).id;
 return rows.filter(r=>r.hint).map(r=>r[d].split(' / ')[0].split(' ').map(cap=>'<kbd>'+esc(cap.replaceAll('_',' '))+'</kbd>').join('')+' '+esc(r.hint)).join(' ');
}
// The touch buttons a list of rows uses: a Map from the button's code to its label.
export function touchButtons(rows){
 return new Map(rows.filter(r=>r.button).map(r=>r.button));
}
