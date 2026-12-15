import React, { useId } from 'react';
import './cartoon-rain.css';

const drops = [
  [18, .55, 6.8, -1.7], [51, .8, 5.7, -4.1], [83, .5, 7.6, -.8],
  [117, .7, 6.2, -3.2], [151, .45, 7.2, -5.8], [185, .6, 6.6, -2.6],
  [220, .5, 7.5, -5.1], [254, .75, 6.1, -.3], [288, .45, 7.8, -3.8],
  [325, .65, 6.9, -6.1], [343, .45, 7.1, -2.2], [69, .6, 6.4, -5.5],
  [137, .5, 7.3, -1.4], [306, .5, 6.5, -4.7],
];

export default function CartoonRain({ intensity }) {
  const gradient = useId();
  const heavy = intensity === 'heavy';
  return <div className="rain-overlay" data-style="cartoon" aria-hidden="true">
    <svg className="cartoon-rain" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--rain-drop-top)"/><stop offset="1" stopColor="var(--rain-drop-bottom)"/></linearGradient></defs>
      {drops.slice(0, heavy ? 14 : 9).map(([x, scale, duration, delay], index) => <g key={index} transform={`translate(${x} -34)`}>
        <g className="cartoon-drop-fall" style={{ animationDuration: `${duration * (heavy ? .7 : 1)}s`, animationDelay: `${delay}s` }}>
          <g transform={`scale(${scale})`}>
            <path d="M0-10C-1-6-8 1-8 6a8 8 0 0 0 16 0C8 1 1-6 0-10Z" fill={`url(#${gradient})`} stroke="#e6f8ff" strokeWidth="1"/>
            <path d="M-3 2Q-5 5-4 7" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" opacity=".85"/>
          </g>
        </g>
      </g>)}
      {[43, 139, 273, 327].map((x, index) => <g key={x} transform={`translate(${x} 204)`}>
        <ellipse className="cartoon-rain-splash" rx="8" ry="2.5" style={{ animationDelay: `${index * -.9}s`, animationDuration: heavy ? '3.4s' : '5.2s' }}/>
      </g>)}
    </svg>
  </div>;
}
