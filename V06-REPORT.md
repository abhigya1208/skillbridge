# SkillBridge AI · V06 verification report

**Local presentation status — verified on Windows, 31 December 2026.** The development website and Spring API are available on loopback. No public release, deployment or Git push was performed. Gemini's live service remains unverified because the API key is pending.

## What changed

The starting checkout was version 0.4.0. It supported employer uploads and application statuses but lacked the V05 screening workflow described in the roadmap. This update completes that workflow within the existing Spring Boot, MySQL and React application.

| Area | Verified behavior |
| --- | --- |
| Accounts | Separate student and employer registration, sign-in, profile updates, session renewal, role boundaries and logout |
| Vacancies | Publish, edit, close, reopen and delete. Only real open roles appear publicly. Application history survives deletion. |
| Students | Save, replace, remove and download CVs. Apply with a file or a saved version. Track status changes. |
| Analysis | Compare a PDF with an open vacancy or pasted job description, extract sections and normalize skills. Report missing skills and the deterministic match percentage. |
| Employers | Import multiple PDFs, screen applicants and direct uploads against an owned vacancy, optionally include general uploads, download CVs and change application status. |
| Analytics | Rank numeric matches, show tied ranks, separate manual review, calculate average and count frequent gaps. Direct-upload shortlists persist by vacancy. |
| Optional AI | No-key notice, student-only consent workflow and failure handling. The response schema covers feedback, roadmap, careers and interview preparation. Live generation is pending. |

## Issues identified and resolved

- The earlier sample vacancies could receive applications. New installations no longer seed them. Existing sample listings are hidden from public matching and applications without deleting earlier records. Empty lists explain the next step.
- Multiple uploads previously stopped at the first bad file. Each upload now has an independent result. Successful files remain saved and rejected files stay selected for correction.
- A PDF header alone was enough to save a file. The isolated PDFBox worker now checks document structure, encryption, page limits and named scripts or embedded files before storage. DOCX checks validate the document XML, disable external entities and reject macro or embedded object entries.
- A rejected selection could leave the previous file active. The form now clears that selection. The dashboard refreshes current vacancy and application data when switching relevant tabs.
- Missing Gemini configuration previously appeared after the student tried to request guidance. The results now explain the missing service immediately. Scores and applications remain available.
- The initial Windows build resolved a similarly named module incorrectly. Explicit React and JavaScript imports fixed the build.
- Screening uses a bounded batch size of five, compiles each set of job requirements once per batch and reuses the student matching logic. Scoring failures cannot lower the average or automatically change a candidate's status.

## Test evidence

All verification used synthetic documents and disposable accounts. Browser and API workflow tests used actual application requests, MySQL records and local file storage. The regular database was kept separate from integration test accounts.

| Verification | Result |
| --- | --- |
| Clean installation and build | `npm.cmd ci` and `npm.cmd run build` passed in an isolated source copy. The regular frontend build and packaged Spring build passed. |
| Startup modes | Tested separate frontend and backend commands, one-terminal `npm.cmd run dev` with the next available Vite port, and `npm.cmd start` on 4173. Guest PDF analysis returned 66.67% on the regular site and the presentation build. |
| Java suite | 13 passed, 0 failed, 0 skipped. Six Gemini client tests used a loopback HTTP fixture. Two PDF tests and five matching/parser tests passed. |
| MySQL | Tested an existing test schema and a fresh schema with application-level grants. Fresh startup created 10 tables, 175 skills, 142 aliases, zero sample jobs and an empty public listing. |
| API integration | `npm.cmd run test:api` passed on both schemas. The API tests and Chrome workflows together exercised all 28 mapped handlers, including negative paths. |
| Access boundaries | Wrong roles, missing consent, revoked sessions, duplicate applications, another employer's job or file, another student's saved CV, cross-vacancy batches and unauthorized shortlists were rejected. |
| Parsing and uploads | Tested valid text PDFs and DOCX, empty, damaged, oversized, encrypted and over-limit PDFs, scans, invalid DOCX, saved applications and rejected replacements. |
| Scoring | The same four out of six skills produced 66.67% in student and employer results. One batch returned 100%, 66.67%, 66.67%, 0% and one unscored scan. Ranks were 1, 2, 2 and 4. Average was 58.34%. |
| Bulk and manual review | A mixed upload saved five valid PDFs and reported the damaged file. Six resumes were processed across two requests. An all-DOCX review showed no numeric average. General upload inclusion and both shortlist types were verified. |
| Chrome | Tested two isolated browser sessions, registration, both logins, profile changes, persisted sessions, job lifecycle, submission, download, selection and logout. Checked 320, 390, 768, 1024 and 1366 pixel widths. No horizontal document overflow or page exceptions in the tested screens. |
| Dependency and configuration checks | `npm.cmd audit` reported zero known findings. Checked repository source and built assets for common secret patterns. No matching credentials were found. Verified security headers on the packaged site. |
| Offline AI | Missing-key handling, access and consent checks passed. Local tests covered rate limits, invalid configuration, stalled responses, provider errors, unwanted fields, links, invented gaps and percentages. No resumes were sent to Google. |

## Technology and safeguards

The verified installation used Node.js 24.14.0, React 19.3.1, Tailwind CSS 4.3.5, Vite 7.3.8, JDK 21, Maven 3.9.16, Spring Boot 4.2.1, Spring Security, JDBC, MySQL 8.4.13, PDFBox 3.0.8 and the Gemini REST client.

Access JWTs expire after 15 minutes and are held in browser memory. Refresh cookies are HttpOnly, SameSite Strict and scoped to the authentication routes. The server stores refresh token hashes, rotates cookies, checks the current session and verifies roles and ownership. Authentication requests use CSRF protection. Local sign-in and registration share a fixed-window limit of 30 attempts per source address per minute.

Files are kept outside the web project under generated identifiers. Downloads check ownership or an application relationship. Guidance uses a 15-minute, account-bound preview and explicit consent. The backend retains responsibility for matching. The UI renders guidance as text. See the [Spring Security JWT reference](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html), [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) for background on the review.

## Running the presentation

In VS Code open the repository root, run `npm.cmd ci` on first setup and then `npm.cmd run dev`. Open [the website](http://127.0.0.1:5173) and check [the API](http://127.0.0.1:8080/api/jobs). The configured MySQL port is 3317. A new MySQL installation normally uses 3306. Start with an employer account to publish a vacancy. Use a private browser window for the student. Stop the running command with **Ctrl+C** before switching modes.

The [VS Code guide](README.md) includes SQL grants, environment variables, separate frontend and backend commands, packaged startup, test configuration and troubleshooting. To enable Gemini, follow [the key setup steps](README.md#activate-gemini-later), restart the backend, sign in as a student, run a new analysis and check the four guidance sections using a synthetic resume.

## Limits and public deployment readiness

- No live Gemini call was made. A valid server key, provider access, compatible model and quota are required. Verify one consented test before presenting live AI.
- PDF extraction is best-effort. There is no OCR or automatic DOCX skill extraction. A match measures skill mentions. A recruiter should review the source document before changing a status.
- The application is ready for a local demonstration. Public release remains a separate step. Before accepting real candidate files online, complete HTTPS and proxy configuration, production secret handling, upload malware scanning, retention and deletion rules, database and file backup/restore checks, dependency review, load testing and independent security testing.
- The signing key, preview cache and request limits are local to a single Spring process. Restarts invalidate current access JWTs and previews. Valid refresh sessions can restore login. Multiple instances would require coordinated configuration.
- The checks cover the listed Windows and Chrome environment. No independent penetration test, full Java dependency vulnerability scan, cloud deployment, live provider test or cross-browser certification was performed.
