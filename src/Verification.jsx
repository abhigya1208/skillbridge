import React, { useState } from 'react';
import { api, authenticate, submitVerification } from './api';
import { Field, Message } from './ui';
import { VerifiedBadge } from './Trust';

const proofs=[
  ['UDYAM','MSME / Udyam registration'],['REGISTRATION','Company registration certificate'],
  ['SHOP','Shop and Establishment registration'],['TRADE','Trade licence'],
  ['PARTNERSHIP','Partnership deed'],['OTHER','Other business existence proof']
];

function FileSlot({kind,label,file,change,optional=false}) {
  const [error,setError]=useState('');
  function select(event) {
    const next=event.target.files[0];
    event.target.value='';
    if (!next) return;
    if (!/\.(pdf|jpe?g)$/i.test(next.name) || !next.size || next.size>4194304) {
      setError('Choose a nonempty PDF, JPG or JPEG up to 4 MB.');
      change(null);
      return;
    }
    setError('');
    change(next);
  }
  function preview() {
    const type=/\.pdf$/i.test(file.name) ? 'application/pdf' : 'image/jpeg';
    const url=URL.createObjectURL(new Blob([file],{type}));
    window.open(url,'_blank','noopener,noreferrer');
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  return <div className="proof-slot">
    <span className="field-label">{label}</span>
    <div className="proof-choice">
      {file && <span className="proof-name">{file.name}</span>}
      {file && <button type="button" className="download-link" onClick={preview}>Preview</button>}
      <label className="choose-proof">{file ? 'Replace' : optional ? 'Add document' : 'Choose file'}
        <input type="file" name={kind} aria-label={label} accept=".pdf,.jpg,.jpeg" onChange={select}/>
      </label>
      {file && <button type="button" className="download-link danger" onClick={()=>change(null)}>Remove</button>}
    </div>
    <Message error={error}/>
  </div>;
}

export function ProofForm({details,token,busy,setBusy,back,done}) {
  const [files,setFiles]=useState({});
  const [identity,setIdentity]=useState('');
  const [gst,setGst]=useState('');
  const [business,setBusiness]=useState('');
  const [note,setNote]=useState('');
  const [consent,setConsent]=useState(false);
  const [masked,setMasked]=useState(false);
  const [error,setError]=useState('');
  const [progress,setProgress]=useState('');
  const other=identity==='OTHER' || business==='OTHER';
  const ready=files.identity && files.pan && files.business && identity && business && gst &&
    (!other || note.trim()) && (identity!=='MASKED_AADHAAR' || masked) && consent;
  function change(kind,file) {
    setError('');
    setFiles(previous=>{
      const next={...previous};
      if (file) next[kind]=file;
      else delete next[kind];
      return next;
    });
  }
  const slot=(kind,label,optional=false)=><FileSlot key={kind} kind={kind} label={label} optional={optional}
    file={files[kind]} change={file=>change(kind,file)}/>;
  const extras=['extra1','extra2','extra3','extra4','extra5'];
  const free=extras.find(kind=>!files[kind]);

  async function submit(event) {
    event.preventDefault();
    if (busy || !ready) return;
    setError(''); setBusy(true);
    try {
      await submitVerification(details,{identityType:identity,businessType:business,gstRegistered:gst==='yes',
        explanation:other ? note.trim() : '',consent,masked},files,token,setProgress);
      done();
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); setProgress(''); }
  }
  return <form className="verification-form field-stack" onSubmit={submit}>
    <p className="muted">Step 2 of 2 · Submit three required documents and up to five supporting files. PDF, JPG or JPEG, up to 4 MB each.</p>
    <fieldset className="field-stack" disabled={busy}>
      <div className="field-grid">
        <Field label="Government identity proof"><select name="identityType" required value={identity} onChange={e=>{
          setIdentity(e.target.value);setMasked(false);change('identity',null);
        }}>
          <option value="">Choose an ID</option><option value="MASKED_AADHAAR">Masked Aadhaar</option>
          <option value="OTHER">Other government photo ID</option>
        </select></Field>
        <Field label="Is the business GST registered?"><select name="gst" required value={gst} onChange={e=>{
          setGst(e.target.value);setBusiness(e.target.value==='yes' ? 'GST' : '');change('business',null);
        }}><option value="">Select an answer</option><option value="yes">Yes</option><option value="no">No</option></select></Field>
        {gst==='no' && <Field label="Alternative business proof" full><select name="businessType" required value={business}
          onChange={e=>{setBusiness(e.target.value);change('business',null);}}>
          <option value="">Choose a document</option>{proofs.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></Field>}
        {other && <Field label="Describe the alternative proof" hint="Leave out identity numbers." full>
          <textarea name="explanation" rows="2" required maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/>
        </Field>}
      </div>
      {identity==='MASKED_AADHAAR' && <label className="consent-line">
        <input type="checkbox" required checked={masked} onChange={e=>setMasked(e.target.checked)}/>
        I have hidden the first eight Aadhaar digits. Only the last four are visible. I can use a different government photo ID instead.
      </label>}
      <div className="proof-slots">
        {identity && slot('identity',identity==='MASKED_AADHAAR' ? 'Masked Aadhaar' : 'Government photo ID')}
        {slot('pan','PAN card')}
        {business && slot('business',gst==='yes' ? 'GST registration certificate' : 'Business proof')}
        {extras.filter(kind=>files[kind] || kind===free).map(kind=>slot(kind,'Supporting document '+kind.slice(-1)+' (optional)',true))}
      </div>
      <p className="sample-note">Previews stay on this device. After submission, the admin reviews encrypted files for verification only. We delete them at a decision or after 30 days. Incomplete uploads expire after 30 minutes. Use synthetic files for demos.</p>
      <label className="consent-line"><input type="checkbox" name="consent" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>
        I consent to storage and manual review for employer verification. I have masked unnecessary details and included no full Aadhaar numbers.
      </label>
    </fieldset>
    <Message error={error}/>
    <div className="actions">
      <button type="button" disabled={busy} onClick={back} className="secondary-button">Back</button>
      <button type="submit" disabled={busy || !ready} className="primary-button">{busy ? progress : token ? 'Resubmit documents' : 'Submit for review'}</button>
    </div>
  </form>;
}

export function Verification({data, selectTab}) {
  return <section className="panel form-panel field-stack">
    <h2>Employer verification</h2>
    <div className="company-label">{data.profile.company} <VerifiedBadge/></div>
    <p className="muted">The project team reviewed your documents. You can publish vacancies and review applicants.</p>
    <div><button className="secondary-button" onClick={()=>selectTab('My profile')}>My profile</button></div>
  </section>;
}

export function PasswordForm({login}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function change(event) {
    event.preventDefault();
    const form=Object.fromEntries(new FormData(event.currentTarget));
    if (form.newPassword!==form.confirmPassword) return setError('The new passwords do not match.');
    setBusy(true);setError('');
    try {
      await api('/auth/employer/password',{method:'POST',body:form});
      await authenticate('logout');
      login('EMPLOYER','Password changed. Log in with your new password.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <details className="panel form-panel password-panel">
    <summary>Change password</summary>
    <form className="field-stack" onSubmit={change}>
      <Field label="Current password"><input type="password" autoComplete="current-password" name="currentPassword" maxLength={72} required/></Field>
      <Field label="New password" hint="Use at least 8 characters."><input type="password" autoComplete="new-password" name="newPassword" minLength={8} maxLength={72} required/></Field>
      <Field label="Confirm new password"><input type="password" autoComplete="new-password" name="confirmPassword" minLength={8} maxLength={72} required/></Field>
      <p className="muted">Changing your password signs you out on all devices.</p>
      <Message error={error}/>
      <div><button className="primary-button" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button></div>
    </form>
  </details>;
}
