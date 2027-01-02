import React, { useEffect, useRef, useState } from 'react';
import { authenticate } from './api';
import { Field, Icon, Message } from './ui';
import { ProofForm } from './Verification';
import { Status } from './Trust';

export function AuthDialog({ initialRole, message, onClose, onSuccess }) {
  const ref = useRef();
  const [role,setRole] = useState(initialRole);
  const [signup,setSignup] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [details,setDetails] = useState(null);
  const [review,setReview] = useState(null);
  const [step,setStep] = useState('account');
  const status=review?.verification;
  const registering=role==='EMPLOYER' && (signup || !!review?.resubmitToken);
  useEffect(()=>{ ref.current.showModal(); },[]);
  useEffect(()=>{ ref.current.scrollTop=0; },[step,signup,role]);

  function reset(nextRole,creating) {
    setDetails(null); setReview(null); setError(''); setStep('account');
    setRole(nextRole); setSignup(creating);
  }

  async function submit(event) {
    event.preventDefault();
    const form=Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    if (registering) {
      for (const key of ['name','company','address']) {
        form[key]=form[key].trim();
        if (!form[key]) return setError('Enter your name, company and business address.');
      }
      if (signup && form.password!==form.confirmPassword) return setError('The passwords do not match.');
      if (signup && new TextEncoder().encode(form.password).length>72) return setError('Use a password of at most 72 bytes.');
      setDetails(form);
      setStep('documents');
      return;
    }
    setBusy(true);
    try {
      const account=await authenticate(signup ? 'register' : 'login',{...form,role});
      if (account.verification) {
        setReview(account);
        setDetails(account.verification.details);
        setStep('status');
      } else onSuccess(account);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const title=step==='documents' ? 'Verification documents' : step==='status' ? 'Employer verification' :
    step==='submitted' ? 'Submission received' : review ? 'Check your details' :
    signup ? 'Create an account' : 'Log in to SkillBridge AI';
  return <dialog ref={ref} className={'account-dialog panel'+(registering && ['account','documents'].includes(step) ? ' employer-signup' : '')}
    aria-labelledby="account-title" closedby={busy ? 'none' : 'any'}
    onCancel={event=>{ if (busy) event.preventDefault(); }} onClose={onClose}>
    <div className="account-heading">
      <h2 id="account-title">{title}</h2>
      <button type="button" aria-label="Close" disabled={busy} onClick={()=>ref.current.close()}><Icon name="close" size={21}/></button>
    </div>
    {step==='submitted' ? <div className="review-result field-stack">
      <p>{review ? 'Your updated documents are pending review.' : 'New employer registrations go to the project team for review. If you already have an account, your details remain unchanged.'}</p>
      <p className="muted">Review usually takes up to 48 hours. Use your email and password to check the status.</p>
      <button className="primary-button" onClick={()=>reset('EMPLOYER',false)}>Return to login</button>
    </div> : step==='status' ? <div className="review-result field-stack">
      <Status value={status.status}/>
      <p>{status.message || status.reason || 'Please complete document verification before accessing the employer portal.'}</p>
      {review.resubmitToken && <>
        <p className="muted">Check your details and submit the complete set of documents within 15 minutes. You can sign in again if you need more time.</p>
        <button className="primary-button" onClick={()=>setStep('account')}>Continue verification</button>
      </>}
      <button className="back-link" onClick={()=>reset('EMPLOYER',false)}>Return to login</button>
    </div> : step==='documents' ?
      <ProofForm details={details} token={review?.resubmitToken} busy={busy} setBusy={setBusy}
        back={()=>setStep('account')} done={()=>{ setDetails(null); setStep('submitted'); }}/> :
    <>
      {!review && <div className="segmented" role="group" aria-label="Account type">
        {['STUDENT','EMPLOYER'].map(type=><button type="button" key={type} aria-pressed={role===type} disabled={busy}
          className={role===type ? 'selected' : ''} onClick={()=>{ if(role!==type) reset(type,signup); }}>
          <Icon name={type==='STUDENT' ? 'student' : 'briefcase'}/>{type==='STUDENT' ? 'Student' : 'Employer'}
        </button>)}
      </div>}
      {!signup && !review && role===initialRole && <Message success={message}/>}
      {registering && <p className="muted">Step 1 of 2 · Personal and business details</p>}
      <form className="field-stack" key={role+signup} onSubmit={submit}>
        <div className={registering ? 'field-grid' : 'field-stack'}>
          {(signup || registering) && <Field label="Full name"><input name="name" autoComplete="name" defaultValue={details?.name} maxLength={100} required/></Field>}
          {!review && <Field label="Email address"><input name="email" type="email" autoComplete="username" defaultValue={details?.email} maxLength={200} required/></Field>}
          {registering && <>
            <Field label="Mobile number"><input name="mobile" type="tel" autoComplete="tel" defaultValue={details?.mobile || ''} placeholder="10 digits, optional +91" pattern="([+]91)?[6-9][0-9]{9}" maxLength={13} required/></Field>
            <Field label="Company or business name"><input name="company" autoComplete="organization" defaultValue={details?.company} maxLength={100} required/></Field>
            <Field label="Business address" full><textarea name="address" rows="2" autoComplete="street-address" defaultValue={details?.address || ''} maxLength={300} required/></Field>
          </>}
          {!review && <Field label="Password" hint={signup ? 'Use at least 8 characters.' : null}>
            <input name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} defaultValue={details?.password} minLength={signup ? 8 : 1} maxLength={72} required/>
          </Field>}
          {registering && signup && <Field label="Confirm password"><input name="confirmPassword" type="password" autoComplete="new-password" defaultValue={details?.confirmPassword} minLength={8} maxLength={72} required/></Field>}
        </div>
        <Message error={error}/>
        <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Continue to documents' : signup ? 'Sign up' : 'Log in'} <Icon name="arrow"/></button>
      </form>
      <p className="auth-switch muted">{review ? '' : signup ? 'Already have an account?' : 'New to SkillBridge AI?'}{' '}
        <button className="back-link" disabled={busy} onClick={()=>reset(role,!review && !signup)}>{signup || review ? 'Log in' : 'Sign up'}</button>
      </p>
    </>}
  </dialog>;
}
