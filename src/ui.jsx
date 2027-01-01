import { ReportButton, VerifiedBadge } from './Trust';
import React, { useId, useState } from 'react';
import { api } from './api';

const icons = {
  arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
  down: <><path d="M12 4v15"/><path d="m6 13 6 6 6-6"/></>,
  pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18M10 13v2h4v-2"/></>,
  user: <><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/></>,
  student: <path d="m2 9 10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  upload: <><path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></>,
  file: <><path d="M6 3h8l5 5v13H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v6h5M8 13h7M8 17h7"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/></>,
};

export function Icon({ name, size = 18 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}

export function PortalHeading({ title, children }) {
  return <div className="portal-heading"><a className="back-link" href="#/">Home</a><span className="crumb-separator">/</span><span className="crumb-current">{title}</span><h1>{title}</h1><p>{children}</p></div>;
}

export function Field({ label, children, hint, full = false }) {
  return <label className={`field${full ? ' full-field' : ''}`}><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

export function FilePicker({ files, onFiles, multiple = false, allowDocx = false, disabled = false }) {
  const id = useId();
  const accept = allowDocx ? '.pdf,.docx' : '.pdf';
  return <div className="file-picker-wrap">
    <label className="file-picker" htmlFor={id} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!disabled) onFiles(Array.from(event.dataTransfer.files)); }}>
      <input id={id} className="visually-hidden" type="file" accept={accept} multiple={multiple} onChange={event => { onFiles(Array.from(event.target.files)); event.target.value = ''; }}/>
      <span className="upload-icon"><Icon name="upload" size={22}/></span>
      <span><strong>Choose {multiple ? 'PDF files' : 'a CV file'}</strong> or drop {multiple ? 'them' : 'it'} here</span>
      <small>{allowDocx ? 'PDF or DOCX' : 'PDF'} · up to 8 MB per file</small>
    </label>
    {files.length > 0 && <div className="selected-files">{files.map((file, index) => <div className="selected-file" key={`${file.name}-${index}`}><Icon name="file" size={17}/><span>{file.name}</span><button type="button" onClick={() => onFiles(files.filter((_, i) => i !== index), true)} aria-label={`Remove ${file.name}`}>Remove</button></div>)}</div>}
  </div>;
}

export function validFiles(files, allowDocx, multiple) {
  if (!multiple && files.length > 1) return 'Choose one CV file.';
  if (files.some(file => !((allowDocx ? /\.(pdf|docx)$/i : /\.pdf$/i).test(file.name)) || file.size > 8 * 1024 * 1024 || file.size === 0)) return `Choose ${allowDocx ? 'PDF or DOCX' : 'PDF'} files up to 8 MB each.`;
  return '';
}


export function Message({ error, success }) {
  if (error) return <p className="notice error" role="alert">{error}</p>;
  if (success) return <p className="notice success" role="status"><Icon name="check"/>{success}</p>;
  return null;
}

export function Download({ item }) {
  const [error,setError] = useState('');
  async function download() {
    setError('');
    try {
      const blob = await api('/resumes/' + (item.resumeId || item.id) + '/file', { download: true });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = item.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (err) { setError(err.message); }
  }
  return <div><button type="button" className="download-link" onClick={download}>Download</button><Message error={error}/></div>;
}

export function fileForm(file, fields = {}) {
  const form = new FormData();
  if (file) form.set('file', file);
  for (const [key,value] of Object.entries(fields)) if (value) form.set(key,value);
  return form;
}

export function JobCard({ job, index, onApply, user, login }) {
  return <article className="job-card">
    <div className="job-company"><span className={`company-mark tone-${index % 3}`}>{job.company.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
      <span className="company-label"><span>{job.company}</span><VerifiedBadge/></span>
    </div>
    <h3>{job.title}</h3>
    <div className="job-meta"><span><Icon name="pin" size={15}/>{job.location}</span><span className="meta-dot">·</span><span>{job.type}</span></div>
    <div className="skill-list">{job.skills.map(skill => <span className="skill" key={skill}>{skill}</span>)}</div>
    <div className="job-actions">{(!user || user.role==='STUDENT') && <a className="apply-link" onClick={onApply} href={`#/candidate?job=${encodeURIComponent(job.id)}`}>Apply Now <Icon name="arrow" size={17}/></a>}<ReportButton {...{job,user,login}}/></div>
  </article>;
}
