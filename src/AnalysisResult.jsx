import React, { useEffect, useRef } from 'react';
import { CareerGuidance } from './CareerGuidance';

function SkillGroup({ title, skills, tone = '' }) {
  if (!skills.length) return null;
  return <div className={'analysis-group ' + tone}>
    <h4>{title} <span>({skills.length})</span></h4>
    <div className="skill-list">{skills.map(skill => <span className="skill" key={skill}>{skill}</span>)}</div>
  </div>;
}

export function AnalysisResult({ analysis, jobTitle, filename, onLogin }) {
  const section = useRef(null);
  const { candidate, match } = analysis;
  const { extractedSkills, requiredSkills, matchingSkills, missingSkills, additionalSkills, softSkills, matchPercentage } = match;
  const technical = extractedSkills.filter(skill => !softSkills.includes(skill));
  const hasRequirements = matchPercentage != null;
  useEffect(()=>{
    section.current.focus({preventScroll:true});
    section.current.scrollIntoView({block:'nearest'});
  },[analysis]);

  return <section className="analysis-result" ref={section} tabIndex={-1} aria-labelledby="analysis-title">
    <h2 id="analysis-title">Resume analysis</h2>
    <p className="muted">{jobTitle} · {filename}</p>
    <div className="match-summary" role="status">
      {hasRequirements ? <>
        <div className="match-heading"><h3>Job match</h3><strong>{matchPercentage}%</strong></div>
        <progress aria-label="Percentage of required skills matched" max="100" value={matchPercentage}/>
        <p>{matchingSkills.length} of {requiredSkills.length} required skills matched</p>
        <p>Each requirement counts once. {matchingSkills.length} ÷ {requiredSkills.length} × 100 = {matchPercentage}%</p>
      </> : <>
        <h3>Insufficient job requirements</h3>
        <p>No required skills were detected. Choose another job or add specific requirements to the description.</p>
      </>}
    </div>
    {hasRequirements && <>
      <SkillGroup title="Matching skills" skills={matchingSkills} tone="matched"/>
      {!matchingSkills.length && <p className="muted">No matching skills were detected in this resume.</p>}
      <SkillGroup title="Missing skills" skills={missingSkills} tone="missing"/>
      <SkillGroup title="Additional skills" skills={additionalSkills}/>
      <details><summary>All required skills ({requiredSkills.length})</summary>
        <p>{requiredSkills.join(', ')}</p>
      </details>
    </>}
    <details open={!hasRequirements}>
      <summary>Extracted skills ({extractedSkills.length})</summary>
      <SkillGroup title="Technical skills" skills={technical}/>
      <SkillGroup title="Soft skills" skills={softSkills}/>
      {!extractedSkills.length && <p>No skills in the dictionary were detected.</p>}
    </details>
    <details className="candidate-info">
      <summary>Extracted candidate information</summary>
      <dl>
        <dt>Name</dt><dd>{candidate.name || 'Not detected'}</dd>
        <dt>Email</dt><dd>{candidate.email || 'Not detected'}</dd>
        {['education','experience','projects'].map(key=><React.Fragment key={key}>
          <dt>{key}</dt><dd>{candidate[key].join('\n') || 'Not detected'}</dd>
        </React.Fragment>)}
      </dl>
    </details>
    <p className="sample-note">The score measures skill mentions in the PDF. It does not assess proficiency or years of experience.</p>
    {hasRequirements && <CareerGuidance key={analysis.guidance?.analysisId} preview={analysis.guidance} onLogin={onLogin}/>}
  </section>;
}
