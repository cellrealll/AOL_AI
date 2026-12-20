import React from 'react';
import CartoonRain from './CartoonRain.jsx';
import './weather-atmosphere.css';

export default function WeatherAtmosphere({ sky, rain }) {
  return <div className="weather-atmosphere" aria-hidden="true">
    {sky === 'clear' && <span className="weather-sun-glow"/>}
    {['cloudy', 'light-rain', 'rain', 'heavy-rain', 'storm', 'fog', 'snow'].includes(sky) && <div className="weather-clouds"><span/><span/><span/></div>}
    {rain !== 'none' && <CartoonRain intensity={rain}/>}
    {sky === 'storm' && <>
      <span className="weather-lightning-glow"/>
      <svg className="weather-lightning" viewBox="0 0 360 220" preserveAspectRatio="none" focusable="false">
        <g className="weather-bolt weather-bolt-first"><path d="M237 -4 222 29 240 24 217 62 232 55 211 94"/><path className="weather-bolt-branch" d="m229 43 19 6 9 16"/></g>
        <g className="weather-bolt weather-bolt-second"><path d="m68 -4 12 25-18 12 17 22-8 29"/><path className="weather-bolt-branch" d="m70 43-19 8-5 17"/></g>
      </svg>
    </>}
    {sky === 'snow' && <div className="weather-snow">{Array.from({ length: 15 }, (_, index) => <i key={index} style={{ left: `${(index * 37) % 100}%`, animationDelay: `${index * -.7}s`, animationDuration: `${6 + index % 4}s` }}/>)}</div>}
  </div>;
}
