import React from 'react';
import logo from '../../assets/logo-v2.png';
import './app-logo.css';

export default function AppLogo() {
  // Frame the artwork without the source image's large outer margins.
  return <svg className="app-logo" viewBox="500 120 1200 490" role="img" aria-label="AIR — Stay ready. Stay safe." focusable="false">
    <image href={logo} width="2172" height="724"/>
  </svg>;
}
