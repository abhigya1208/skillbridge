import React, { useState } from 'react';
import { api } from './api';
import { Field, Message } from './ui';
import { Status, ProofDownload, VerifiedBadge } from './Trust';

export function Verification({ data, refresh, selectTab }) {
  const {profile,verification:v}=data;
  const [identity,setIdentity]=useState('');
  const [business,setBusiness]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const other=identity==='OTHER' || business==='OTHER';
  const complete=profile.company?.trim() && profile.designation?.trim() && profile.location?.trim();
  async function submit(event) {
    event.preventDefault();
    const body=new FormData(event.currentTarget);
    for (const field of ['identity','business']) {
      const file=body.get(field);
      if (!/\.(pdf|png|jpe?g)$/i.test(file.name) || !file.size || file.size>4194304)
        return setError('Each proof must be a PDF, JPG or PNG of up to 4 MB.');
    }
    setBusy(true);
    setError('');
    try { await api('/employer/verification',{method:'POST',body}); await refresh(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="portal-grid">
    <section className="panel form-panel">
      <div className="inbox-heading"><h2>Employer verification</h2><Status value={v.status}/></div>
      {v.status==='VERIFIED' ? <>
        <p className="muted">The project team reviewed your documents. You can publish vacancies and review applicants.</p>
        <button className="primary-button" onClick={()=>selectTab('Overview')}>Open dashboard</button>
      </> : v.status==='PENDING' ? <>
        <p className="muted">Your documents are awaiting manual review. Check back here for the decision.</p>
        <p className="sample-note">Submitted {new Date(v.submittedAt).toLocaleDateString('en-IN')} · Expires {new Date(v.expiresAt).toLocaleDateString('en-IN')}</p>
        <div className="proof-links">{v.documents.map(doc=><ProofDownload key={doc.id} id={doc.id} label={doc.kind==='identity' ? 'Identity proof' : 'Business proof'}/>)}</div>
        <button className="secondary-button" onClick={refresh}>Refresh status</button>
      </> : <>
        <p className="muted">Complete your profile and submit two documents. You can publish jobs and access candidate resumes after approval.</p>
        {v.status==='REJECTED' && <div className="notice error" role="alert"><strong>Review note</strong><p>{v.reason}</p><p>Correct the issue and submit both documents again.</p></div>}
        {!complete ? <>
          <p className="muted">Add your company name, designation and location in My profile first.</p>
          <button className="primary-button" onClick={()=>selectTab('My profile')}>Complete profile</button>
        </> : !v.configured ? <p className="notice error">Document storage is unavailable. Contact the project team before submitting.</p> :
        <form className="field-stack verification-form" onSubmit={submit}>
          <Field label="Government identity proof"><select name="identityType" value={identity} required onChange={e=>setIdentity(e.target.value)}>
            <option value="">Choose a document</option><option value="MASKED_AADHAAR">Masked Aadhaar</option><option value="PAN">PAN card</option><option value="OTHER">Other government ID</option>
          </select></Field>
          <Field label="Identity document" hint="If using Aadhaar, hide the first eight digits. Never upload an unmasked copy.">
            <input type="file" required name="identity" accept=".pdf,.png,.jpg,.jpeg"/>
          </Field>
          <Field label="Business proof"><select name="businessType" value={business} required onChange={e=>setBusiness(e.target.value)}>
            <option value="">Choose a document</option><option value="GST">GST registration</option><option value="UDYAM">Udyam registration</option><option value="REGISTRATION">Company registration certificate</option><option value="OTHER">Other business document</option>
          </select></Field>
          <Field label="Business document" hint="PDF, JPG or PNG · 4 MB per file"><input type="file" required name="business" accept=".pdf,.png,.jpg,.jpeg"/></Field>
          {other && <Field label="Explain your alternative document" hint="Do not include identity numbers."><textarea name="explanation" required rows="3" maxLength={500}/></Field>}
          <label className="consent-line"><input type="checkbox" required name="consent" value="true"/>
            <span>I consent to the project team storing and reviewing these documents for verification. I have masked unnecessary personal details.</span></label>
          <Message error={error}/>
          <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Submitting…' : v.status==='REJECTED' ? 'Resubmit documents' : 'Submit for review'}</button>
        </form>}
      </>}
    </section>
    <aside className="panel summary-panel">
      <h2>{profile.company}</h2>
      {v.status==='VERIFIED' && <VerifiedBadge/>}
      <p>{profile.name}</p><p className="muted">{profile.email}</p>
      <p className="muted">{[profile.designation,profile.location].filter(Boolean).join(' · ')}</p>
      <button className="download-link" onClick={()=>selectTab('My profile')}>Edit profile</button>
      <h4>Document privacy</h4>
      <p className="muted">Only you and the project administrator can access the uploaded files. We delete them after a decision, a profile change or 30 days, whichever comes first.</p>
      <p className="sample-note">Use synthetic documents for demonstrations.</p>
    </aside>
  </div>;
}
