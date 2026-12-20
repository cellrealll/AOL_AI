import React, { useId } from 'react';
import './cartoon-rain.css';

const drops = [
  [18, .55, 6.8, -1.7], [51, .8, 5.7, -4.1], [83, .5, 7.6, -.8],
  [117, .7, 6.2, -3.2], [151, .45, 7.2, -5.8], [185, .6, 6.6, -2.6],
  [220, .5, 7.5, -5.1], [254, .75, 6.1, -.3], [288, .45, 7.8, -3.8],
  [325, .65, 6.9, -6.1], [343, .45, 7.1, -2.2], [69, .6, 6.4, -5.5],
  [137, .5, 7.3, -1.4], [306, .5, 6.5, -4.7],
  [9, .35, 5.8, -3.5], [38, .45, 6.4, -1.2], [97, .4, 6.9, -4.8],
  [165, .35, 5.9, -.6], [202, .5, 6.1, -2.3], [237, .4, 6.7, -5.4],
  [273, .35, 5.6, -3.9], [317, .4, 6.3, -1.9], [355, .35, 6.8, -4.2],
  [58, .3, 6.5, -2.7], [128, .4, 5.7, -4.5], [192, .3, 6.2, -.9],
  [261, .35, 5.8, -1.6], [335, .3, 6.6, -3.1],
];

export default function CartoonRain({ intensity }) {
  const gradient = useId();
  const { count, speed, scale, splashes } = {
    light: { count: 6, speed: 1.1, scale: .65, splashes: 2 },
    moderate: { count: 14, speed: .65, scale: .8, splashes: 4 },
    heavy: { count: 28, speed: .3, scale: .9, splashes: 6 },
  }[intensity] || { count: 0, speed: 1, scale: 1, splashes: 0 };
  return <div className="rain-overlay" data-style="cartoon" data-intensity={intensity} aria-hidden="true">
    <svg className="cartoon-rain" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--rain-drop-top)"/><stop offset="1" stopColor="var(--rain-drop-bottom)"/></linearGradient></defs>
      {drops.slice(0, count).map(([x, dropScale, duration, delay], index) => <g key={index} transform={`translate(${x} -34)`}>
        <g className="cartoon-drop-fall" style={{ animationDuration: `${duration * speed}s`, animationDelay: `${delay}s` }}>
          <g transform={`scale(${dropScale * scale})`}>
            <path d="M0-10C-1-6-8 1-8 6a8 8 0 0 0 16 0C8 1 1-6 0-10Z" fill={`url(#${gradient})`} stroke="#e6f8ff" strokeWidth="1"/>
            <path d="M-3 2Q-5 5-4 7" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" opacity=".85"/>
          </g>
        </g>
      </g>)}
      {[43, 139, 273, 327, 96, 208].slice(0, splashes).map((x, index) => <g key={x} transform={`translate(${x} 204)`}>
        <ellipse className="cartoon-rain-splash" rx="8" ry="2.5" style={{ animationDelay: `${index * -.9}s`, animationDuration: `${4 * speed}s` }}/>
      </g>)}
    </svg>
  </div>;
}
