import React from 'react';
import logo from '../../assets/logo-v2.png';
<<<<<<< HEAD
import './app-logo.css';

export default function AppLogo() {
=======
import darkLogo from '../../assets/logo-dark-mode.png';
import './app-logo.css';

export default function AppLogo({ theme = 'light' }) {
  if (theme === 'dark') {
    return <svg className="app-logo app-logo-dark" viewBox="70 220 880 500" role="img" aria-label="AIR — Stay ready. Stay safe." focusable="false">
      <image href={darkLogo} width="1024" height="1024"/>
    </svg>;
  }

>>>>>>> 5e1a142 (Initial AIR project commit)
  // Frame the artwork without the source image's large outer margins.
  return <svg className="app-logo" viewBox="500 120 1200 490" role="img" aria-label="AIR — Stay ready. Stay safe." focusable="false">
    <image href={logo} width="2172" height="724"/>
  </svg>;
}
