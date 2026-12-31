import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';

const backgroundLabels = {
  education: 'Education', experience: 'Experience', workSkills: 'Skills mentioned at work', projectSkills: 'Project skills',
};

function Points({ title, items }) {
  return <div>
    <h4>{title}</h4>
    <ul>{items.map((item,i) => <li key={i}>{item}</li>)}</ul>
  </div>;
}

function Advice({ advice }) {
  const { feedback, roadmap, careers, interview } = advice;
  return <>
    <p className="muted" role="status">Guidance from Google Gemini is ready. Check suggestions against your own experience before using them.</p>
    <details open>
      <summary>Resume feedback</summary>
      <Points title="Strengths" items={feedback.strengths}/>
      <Points title="Where the evidence is thin" items={feedback.weaknesses}/>
      <Points title="How to improve your resume" items={feedback.resumeImprovements}/>
      <Points title="Preparing for this role" items={feedback.rolePreparation}/>
    </details>
    <details>
      <summary>Learning roadmap</summary>
      <p>Follow these steps in order. Time estimates assume five hours of study each week.</p>
      <ol>{roadmap.map((step,i) => <li key={i}>
        <h4>{step.skill} · {step.weeks} {step.weeks===1 ? 'week' : 'weeks'}</h4>
        <p>{step.sequence}</p>
        <p><strong>Practice project</strong> {step.project}</p>
        <p><strong>Resource search</strong> {step.resourceSearch}</p>
      </li>)}</ol>
    </details>
    <details>
      <summary>Career recommendations</summary>
      {careers.map((career,i) => <div key={i}>
        <h4>{career.role}</h4>
        <p>{career.reason}</p>
        <p><strong>Skills to explore</strong> {career.skillsToLearn.join(', ')}</p>
      </div>)}
    </details>
    <details>
      <summary>Interview preparation</summary>
      <Points title="Technical questions" items={interview.technicalQuestions}/>
      <Points title="HR questions" items={interview.hrQuestions}/>
      <Points title="Topics to review" items={interview.topics}/>
    </details>
  </>;
}

export function CareerGuidance({ preview, onLogin }) {
  const [consent,setConsent] = useState(false);
  const [includeBackground,setBackground] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [advice,setAdvice] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(),[]);

  async function generate() {
    if (!consent || busy) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort('timeout'),40000);
    setBusy(true);
    setError('');
    setConsent(false);
    try {
      const body = { analysisId:preview.analysisId, consent, includeBackground };
      const result = await api('/student/guidance',{method:'POST',body,signal:controller.signal});
      if (!controller.signal.aborted) setAdvice(result);
    } catch (err) {
      if (controller.signal.reason==='timeout') setError('Guidance took too long. Please try again later.');
      else if (!controller.signal.aborted) setError(err instanceof TypeError ? 'Could not connect. Please check your connection.' : err.message);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  if (onLogin) return <section className="guidance">
    <h3>Career guidance</h3>
    <p className="muted">Sign in as a student and run the analysis again to request optional feedback from Google Gemini.</p>
    <button type="button" className="secondary-button" onClick={onLogin}>Student login</button>
  </section>;
  if (!preview) return null;
  if (!preview.configured) return <section className="guidance">
    <h3>Career guidance</h3>
    <p className="muted">AI guidance is unavailable until Gemini is configured on the server. Your resume analysis and job match are ready above.</p>
  </section>;
  const { role, matchedSkills, missingSkills, otherSkills, background } = preview.facts;
  const optional = Object.entries(background);
  return <section className="guidance" aria-label="Career guidance">
    <h3>Career guidance</h3>
    {advice ? <Advice advice={advice}/> : <>
      <p className="muted">Get resume feedback, a learning plan, career ideas and interview questions. Your match stays the same.</p>
      <details className="candidate-info">
        <summary>Review what Google Gemini will receive</summary>
        <dl>
          {role && <><dt>Target role</dt><dd>{role}</dd></>}
          <dt>Matching skills</dt><dd>{matchedSkills.join(', ') || 'None detected'}</dd>
          <dt>Missing skills</dt><dd>{missingSkills.join(', ') || 'None detected'}</dd>
          {otherSkills.length>0 && <><dt>Other skills</dt><dd>{otherSkills.join(', ')}</dd></>}
          {includeBackground && optional.map(([key,values]) => <React.Fragment key={key}>
            <dt>{backgroundLabels[key]}</dt><dd>{values.join(', ')}</dd>
          </React.Fragment>)}
        </dl>
      </details>
      <p className="sample-note">Your PDF, name, contact fields and match percentage stay out of the request. You can request guidance within 15 minutes of analysis.</p>
      {optional.length>0 && <label>
        <input type="checkbox" checked={includeBackground} disabled={busy} onChange={event => {
          setBackground(event.target.checked);
          setConsent(false);
        }}/>
        <span>Include background details (optional)
          <small>{optional.map(([,values])=>values.join(', ')).join(' · ')}</small>
        </span>
      </label>}
      <label>
        <input type="checkbox" checked={consent} disabled={busy} onChange={event=>setConsent(event.target.checked)}/>
        <span>I agree to share the selected details with Google Gemini for this request.</span>
      </label>
      <button className="primary-button" type="button" disabled={!consent || busy} onClick={generate}>
        {busy ? 'Preparing guidance…' : 'Get career guidance'}
      </button>
      {busy && <p role="status" className="sample-note">Waiting for Gemini. You can still review your skill match above.</p>}
      {error && <p className="notice error" role="alert">{error} Your analysis is still available above.</p>}
    </>}
  </section>;
}
