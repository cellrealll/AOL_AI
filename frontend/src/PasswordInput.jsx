import React, { useId, useState } from 'react';
import { Check, Circle } from 'lucide-react';
import './password-input.css';

const rules = [
  { test: value => value.length >= 8, id: 'Minimal 8 karakter', en: 'At least 8 characters' },
  { test: value => /[A-Z]/.test(value), id: 'Setidaknya satu huruf besar', en: 'At least one uppercase letter' },
  { test: value => /[a-z]/.test(value), id: 'Setidaknya satu huruf kecil', en: 'At least one lowercase letter' },
  { test: value => /\d/.test(value), id: 'Setidaknya satu angka', en: 'At least one number' },
  { test: value => /[^A-Za-z0-9\s]/.test(value), id: 'Setidaknya satu karakter spesial (contoh: #, $)', en: 'At least one special character (e.g. #, $)' },
];

export const passwordMeetsRequirements = value => rules.every(rule => rule.test(value));

export default function PasswordInput({ isIndonesian = false, onChange, ...props }) {
  const [value, setValue] = useState('');
  const hintId = useId();
  const showRequirements = props.name !== 'confirm-password';
  return <>
    <input {...props} type="password" value={value} aria-describedby={[props['aria-describedby'], showRequirements && hintId].filter(Boolean).join(' ') || undefined} onChange={event => { setValue(event.target.value); onChange?.(event); }}/>
    {showRequirements && <ul className="password-requirements" id={hintId} aria-label={isIndonesian ? 'Persyaratan kata sandi' : 'Password requirements'}>
      {rules.map(rule => {
        const met = rule.test(value);
        return <li key={rule.en} className={met ? 'is-met' : ''}>
          {met ? <Check size={14} aria-label={isIndonesian ? 'Terpenuhi' : 'Met'}/> : <Circle size={12} aria-label={isIndonesian ? 'Belum terpenuhi' : 'Not met'}/>}
          <span>{isIndonesian ? rule.id : rule.en}</span>
        </li>;
      })}
    </ul>}
  </>;
}
