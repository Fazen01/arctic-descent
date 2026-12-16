import * as T from 'three';

// What each kind of weather does to the light, the air and the snow. The
// order matches the Conditions setting: clear sky, low sun, snowfall, aurora.
//  fog, reach     colour of the haze and, when set, how far one can see in metres
//  sun, sunPower  colour and strength of the direct light; sunHeight lifts it above the rider
//  air, airPower  colour and strength of the light from the whole sky
//  fresh          0..1, new snow lying on the groomed piste and softening its marks
//  blow           0..1, loose snow snaking over the ground in the wind
//  night          0..1, darkness: windows and the rider's lamp glow
//  glow           strength of the glare around the sun in the sky
export const weathers=[
 {name:'clear',fog:0xb0cce6,reach:0,sun:0xffebcc,sunPower:5.48,sunHeight:39,air:0x9abcfa,airPower:1.49,fresh:0,blow:0,night:0,glow:.56},
 {name:'low sun',fog:0xd3c7d6,reach:0,sun:0xffcf97,sunPower:6.52,sunHeight:15,air:0x9dbfff,airPower:1.68,fresh:0,blow:0,night:0,glow:1},
 {name:'snowfall',fog:0xaebfd4,reach:175,sun:0xeef3ff,sunPower:.85,sunHeight:49,air:0xc6daf7,airPower:2.55,fresh:1,blow:1,night:0,glow:.12},
 {name:'aurora',fog:0x243b66,reach:0,sun:0x83a6ff,sunPower:.97,sunHeight:49,air:0x86a0dd,airPower:1.1,fresh:0,blow:0,night:1,glow:0}
];
// In snowfall the wind comes in gusts that close the view in and open it again.
export const gust=time=>.5+.5*Math.sin(time*.23+Math.sin(time*.071)*2.1);
// The northern lights wax and wane. The same slow pulse tints the light on the snow.
export const auroraPulse=time=>.62+.38*Math.sin(time*.19+1.2*Math.sin(time*.043));
const green=new T.Color(0x3fe6a0),tint=new T.Color();
// The colour of the light from the sky at a moment in this weather.
export function airColor(weather,time){
 tint.set(weather.air);
 return weather.night?tint.lerp(green,.2*auroraPulse(time)):tint;
}
