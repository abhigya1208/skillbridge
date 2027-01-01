import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './api';
import { Field, Message } from './ui';

const badgeExplanation = "The project team reviewed this employer’s documents. Review each offer independently and never pay a recruitment fee.";
export function VerifiedBadge() {
  return <span className="verified-badge" tabIndex={0} aria-label={'Verified Employer. '+badgeExplanation}>
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor"/><path fill="none" stroke="white" strokeWidth="1.7" d="m4 8 2.6 2.5L12 5"/></svg>
    Verified Employer<span className="badge-note" role="tooltip">{badgeExplanation}</span>
  </span>;
}

export function ReportButton({ job, user, login }) {
  const [open,setOpen]=useState(false);
  const [sent,setSent]=useState(false);
  if (user && user.role!=='STUDENT') return null;
  return <>
    <button type="button" className="report-link" disabled={sent} onClick={()=>user ? setOpen(true) : login('STUDENT')}>
      {sent ? 'Report submitted' : 'Report'}
    </button>
    {open && createPortal(<ReportDialog job={job} close={()=>setOpen(false)} sent={()=>{ setSent(true); setOpen(false); }}/>,document.body)}
  </>;
}

function ReportDialog({ job, close, sent }) {
  const ref=useRef(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{ ref.current.showModal(); },[]);
  async function send(event) {
    event.preventDefault();
    const body={jobId:job.id,...Object.fromEntries(new FormData(event.currentTarget))};
    setBusy(true);
    try { await api('/student/reports',{method:'POST',body}); sent(); }
    catch(err) { setError(err.message); setBusy(false); }
  }
  return <dialog className="account-dialog panel" ref={ref} onClose={close} aria-labelledby="report-title">
    <h2 id="report-title">Report a concern</h2>
    <p className="muted">{job.title} · {job.company}</p>
    <form className="field-stack" onSubmit={send}>
      <Field label="What are you reporting?"><select name="target"><option value="JOB">Job vacancy</option><option value="EMPLOYER">Employer</option></select></Field>
      <Field label="Reason"><select name="category" required defaultValue="">
        <option value="" disabled>Choose a reason</option>
        <option value="FAKE_JOB">Fake vacancy</option><option value="SUSPICIOUS_EMPLOYER">Suspicious employer</option>
        <option value="FEES">Request for recruitment fees</option><option value="MISLEADING">Misleading description</option>
        <option value="OTHER">Other suspicious activity</option>
      </select></Field>
      <Field label="What happened?"><textarea name="details" required rows="4" maxLength={1000}/></Field>
      <p className="sample-note">Only administrators see your report and account details. Leave out ID numbers and financial information.</p>
      <Message error={error}/>
      <div className="actions"><button type="submit" className="primary-button" disabled={busy}>Submit report</button>
        <button type="button" className="secondary-button" onClick={close}>Cancel</button></div>
    </form>
  </dialog>;
}

export function ProofDownload({ id, admin=false, label }) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function getFile() {
    setBusy(true);
    setError('');
    try {
      const blob=await api((admin ? '/admin' : '/employer/verification')+'/documents/'+id,{download:true});
      const bytes=new Uint8Array(await blob.slice(0,1).arrayBuffer());
      const ext=bytes[0]===37 ? 'pdf' : bytes[0]===137 ? 'png' : 'jpg';
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=label.toLowerCase().replaceAll(' ','-')+'.'+ext;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    } catch(err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div><button type="button" className="download-link" onClick={getFile} disabled={busy}>{label}</button><Message error={error}/></div>;
}

export const statusText={NOT_SUBMITTED:'Not submitted', PENDING:'Pending', VERIFIED:'Verified', REJECTED:'Rejected', CORRECTION_REQUESTED:'Corrections requested', SUSPENDED:'Suspended', RESOLVED:'Resolved', DISMISSED:'Dismissed'};

export function Status({ value }) {
  return <span className={'count-label status-'+value}>{statusText[value] || value}</span>;
}
