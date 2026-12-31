import React, { useEffect, useRef, useState } from 'react';
import { authenticate } from './api';
import { Field, Icon, Message } from './ui';

export function AuthDialog({ initialRole, onClose, onSuccess }) {
  const ref = useRef();
  const [role,setRole] = useState(initialRole);
  const [signup,setSignup] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useEffect(() => { ref.current.showModal(); }, []);

  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const user = await authenticate(signup ? 'register' : 'login', { ...form, role });
      onSuccess(user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <dialog ref={ref} className="account-dialog panel" aria-labelledby="account-title" closedby={busy ? 'none' : 'any'}
    onCancel={event => { if (busy) event.preventDefault(); }} onClose={onClose}>
    <div className="account-heading">
      <h2 id="account-title">{signup ? 'Create an account' : 'Log in to SkillBridge AI'}</h2>
      <button type="button" aria-label="Close" disabled={busy} onClick={() => ref.current.close()}><Icon name="close" size={21}/></button>
    </div>
    <div className="segmented" role="group" aria-label="Account type">
      {['STUDENT','EMPLOYER'].map(type => <button type="button" key={type} aria-pressed={role===type} disabled={busy}
        className={role===type ? 'selected' : ''} onClick={() => { setRole(type); setError(''); }}>
        <Icon name={type==='STUDENT' ? 'student' : 'briefcase'}/>{type==='STUDENT' ? 'Student' : 'Employer'}
      </button>)}
    </div>
    <form className="field-stack" key={role+signup} onSubmit={submit}>
      {signup && <Field label="Full name"><input name="name" autoComplete="name" maxLength={100} required/></Field>}
      {signup && role==='EMPLOYER' && <Field label="Company name"><input name="company" autoComplete="organization" maxLength={100} required/></Field>}
      <Field label="Email address"><input name="email" type="email" autoComplete="username" maxLength={200} required/></Field>
      <Field label="Password" hint={signup ? 'Use at least 8 characters.' : null}>
        <input name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : 1} maxLength={72} required/>
      </Field>
      <Message error={error}/>
      <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'} <Icon name="arrow"/></button>
    </form>
    <p className="auth-switch muted">{signup ? 'Already have an account?' : 'New to SkillBridge AI?'}{' '}
      <button className="back-link" disabled={busy} onClick={() => { setSignup(!signup); setError(''); }}>{signup ? 'Log in' : 'Sign up'}</button>
    </p>
  </dialog>;
}
