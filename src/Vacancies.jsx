import React, { useRef, useState } from 'react';
import { api } from './api';
import { Field, Icon, Message } from './ui';

export function Vacancies({ data, refresh }) {
  const empty = { title:'', company:data.profile.company, location:'', type:'Internship', skills:'', description:'' };
  const [form,setForm] = useState(empty);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const editor = useRef();
  const update = key => event => setForm({ ...form, [key]:event.target.value });

  async function change(path,method,body,success,reset) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await api('/employer/jobs' + path,{ method,body });
      if (reset) setForm(empty);
      setMessage(success);
      await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function save(event) {
    event.preventDefault();
    const skills = form.skills.split(',').map(s=>s.trim()).filter(Boolean);
    change(form.id ? '/' + form.id : '',form.id ? 'PUT' : 'POST',{...form,skills},form.id ? 'Vacancy updated.' : 'Vacancy published.',true);
  }

  function edit(job) {
    setForm({...job,company:data.profile.company,skills:job.skills.join(', ')});
    setMessage('');
    setError('');
    editor.current.querySelector('input').focus();
  }

  function remove(job) {
    if (window.confirm('Delete “' + job.title + '”? Existing applications will remain available.'))
      change('/' + job.id,'DELETE',null,'Vacancy deleted.',form.id===job.id);
  }

  return <div className="portal-grid">
    <form className="panel form-panel" ref={editor} onSubmit={save}>
      <section className="form-section"><h2>{form.id ? 'Edit vacancy' : 'Publish a vacancy'}</h2><p className="muted">Add the details candidates will see when they apply.</p>
        <div className="field-grid">
          <Field label="Job title"><input required value={form.title} onChange={update('title')} placeholder="e.g. Data Analyst Intern" maxLength={100}/></Field>
          <Field label="Company name"><input readOnly value={form.company} placeholder="Company name" maxLength={100}/></Field>
          <Field label="Location"><input required value={form.location} onChange={update('location')} placeholder="City or Remote" maxLength={100}/></Field>
          <Field label="Employment type"><select value={form.type} onChange={update('type')}>{['Internship', 'Full-time', 'Part-time', 'Contract'].map(type => <option key={type}>{type}</option>)}</select></Field>
          <Field label="Required skills" full hint="Separate skills with commas."><input required value={form.skills} onChange={update('skills')} placeholder="e.g. Python, SQL, Excel" maxLength={400}/></Field>
          <Field label="Job description" full><textarea required value={form.description} onChange={update('description')} placeholder="Describe the role and responsibilities" rows="6" maxLength={5000}/></Field>
        </div>
      </section>
      <Message error={error} success={message}/>
      <div className="actions">
        <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Publish vacancy'} <Icon name="arrow" size={17}/></button>
        {form.id && <button type="button" className="secondary-button" onClick={()=>setForm(empty)}>Cancel</button>}
      </div>
    </form>
    <aside className="panel summary-panel">
      <div className="summary-icon"><Icon name="briefcase" size={21}/></div><h2>My vacancies</h2>
      <p className="muted">{data.jobs.length ? 'Manage the roles you have published.' : 'Your published roles will appear here.'}</p>
      <div className="compact-list">{data.jobs.map(job => <div className="compact-item" key={job.id}>
        <strong>{job.title}</strong>
          {job.company!==data.profile.company && <p className="sample-note">Hidden until you edit and save with your approved company name.</p>}
        <span>{job.location} · {job.status==='OPEN' ? 'Open' : 'Closed'}</span>
        <div className="row-actions">
          <button className="download-link" disabled={busy} onClick={()=>edit(job)}>Edit</button>
          <button className="download-link" disabled={busy} onClick={() => change('/'+job.id+'?status='+(job.status==='OPEN'?'CLOSED':'OPEN'),'PATCH',null,'Vacancy updated.')}>{job.status==='OPEN' ? 'Close' : 'Reopen'}</button>
          <button className="download-link danger" disabled={busy} onClick={()=>remove(job)}>Delete</button>
        </div>
      </div>)}</div>
    </aside>
  </div>;
}
