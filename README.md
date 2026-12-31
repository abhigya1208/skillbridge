# SkillBridge AI V04

SkillBridge AI connects students with industry opportunities. V04 adds optional Google Gemini career guidance to the existing PDF analysis and skill matching workflow.

## Start on the configured Windows computer

From this directory, run `npm run dev`. The launcher starts the local MySQL instance if needed, builds Spring Boot, then starts Vite. Open the address Vite prints, normally [http://127.0.0.1:5173](http://127.0.0.1:5173). Use Ctrl+C in the terminal to stop the app. MySQL keeps running locally.

If Vite is already running separately, use `npm run backend` for the API on port 8080. To serve a compiled frontend and backend together, stop the development server and run `npm start`. Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Use one Spring process per database at a time.

The local Java, Maven and MySQL installations are under `%LOCALAPPDATA%\SkillBridgeAI`. The launcher reads the database connection from `local.properties` there. MySQL listens on 127.0.0.1 port 3317. Keep the database and configuration files private and outside the repository.

## Set up another computer

Install Node.js 22.12+ or 24, JDK 21, Maven 3.9+ and MySQL 8.4. Make `java` and `mvn` available in the terminal. Start MySQL and run the following SQL as a database administrator, replacing the example password with a locally generated value.

```sql
CREATE DATABASE skillbridge CHARACTER SET utf8mb4;
CREATE USER 'skillbridge'@'localhost' IDENTIFIED BY 'replace-with-local-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX
  ON skillbridge.* TO 'skillbridge'@'localhost';
```

Set `DB_PASSWORD` in the terminal environment to the password you chose. Optional variables include `DB_USER` (default `skillbridge`), `DB_URL` (default `jdbc:mysql://127.0.0.1:3306/skillbridge?connectionTimeZone=UTC`) and `RESUME_DIR` (default `~/.skillbridge/resumes`). Point storage outside the web project. Then run

```sh
npm ci
npm run dev
```

Spring runs the initial schema and sample data scripts in `backend/src/main/resources` on startup. The first Maven build needs an internet connection. Database credentials and uploaded files belong outside Git. The V01 local JSON service is retired. Its files, if present, have no verified account ownership and are left untouched.

## Try both roles

- **Public pages** include the landing page, About Us, open vacancies and one-time PDF analysis. **Apply Now** retains the selected vacancy while the student logs in or registers.
- **Login / Sign Up** offers Student and Employer registration. Each email belongs to one role. Use two different emails and separate browser profiles or a private window for a simultaneous demo.
- **Employers** can edit their personal and company profiles, publish and manage vacancies, download applicant CVs, update application statuses and upload one or multiple external PDFs. Closing a vacancy removes it from public listings. Deleting it also removes it from the management list and preserves its applications.
- **Students** can edit personal and academic details, save and manage PDF or DOCX resumes, apply once per vacancy and track the employer's decision. Replacing or removing a saved resume preserves the submitted version for each application. Files are limited to 8 MB each.
- The three V01 sample vacancies belong to demo employers without login credentials. Students can try applying, but no recruiter monitors those jobs. Publish a new vacancy with an employer account to demonstrate both sides.

## Analyze a resume

Open **Candidate** or the student dashboard's **Resume analysis** tab. Choose an open vacancy or paste an external job description, then select a PDF and click **Generate analysis**. Signed-in students can also select their own saved PDF. Analysis does not submit an application, change a profile or share results with employers.

The Spring Boot server uses Apache PDFBox to extract selectable text. It identifies the name and email near the top and uses headings to group education, experience and projects. These fields are best-effort. Unusual headings, multi-column layouts and nonstandard fonts may affect extraction. Scans require a text layer. Password-protected PDFs and unreadable files produce an error. DOCX remains available for storage and applications.

Each analysis processes one file. The PDF reader runs in a separate Java process with a 128 MB heap and a 12-second deadline. Input is limited to 8 MB, 20 pages and 100,000 extracted characters. Up to two readers run at once. The server does not save one-time uploads, parsed text or results in the application database or resume library.

### How the percentage works

The same MySQL dictionary matches technical and soft skills in both texts. Aliases such as JS and JavaScript count as one skill. Longer labels take precedence over overlapping matches. The parser skips common phrases that mark skills as optional or unnecessary. A listing's explicit required skills always count, even when a custom skill is outside the dictionary. Manual descriptions use recognized skills in the description.

**Job match = 100 × number of distinct matching skills ÷ number of distinct required skills**, rounded to two decimal places. Four matches out of six give 66.67%. Repeated mentions and extra skills cannot raise or lower the score. When no requirements are recognized, the percentage is unavailable. The score measures mentions, without evaluating proficiency, qualifications or years of experience. Spring Boot calculates the complete match before any optional guidance request.

### Analysis API

| Method and route | Resume input | Access |
| --- | --- | --- |
| `POST /api/analysis` | `file` containing one PDF | Guest or signed in |
| `POST /api/student/analysis` | `resumeId` for an active personal PDF | Student JWT and ownership check |

Send multipart form data with either `jobId` or `description` (up to 5,000 characters). The response contains `candidate` with detected fields and `match` with extracted, required, matching, missing, additional and soft skills. The numeric `matchPercentage` is null when the job has no recognizable requirements.

## Optional career guidance

1. Create a key using [Google's Gemini API key guide](https://ai.google.dev/gemini-api/docs/api-key). On Windows, open **Edit environment variables for your account** and add a user variable named `GEMINI_API_KEY`. Keep its value outside project files, frontend variables, commands and Git. The default model is [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite). Set `GEMINI_MODEL` only to select another model supporting structured output.
2. Restart the backend from a fresh terminal. Use `npm run dev` for both services or `npm run backend` with a separately running frontend. A missing key only affects optional guidance.
3. Sign in as a student and analyze a PDF against a vacancy or a manual description. Include a job title for more targeted suggestions. At least one shareable job requirement is needed. Expand **Review what Google Gemini will receive** and optionally include the detected background labels. Check the consent box and select **Get career guidance**. Gemini usage is subject to your Google account's terms, quota and pricing.

Spring prepares a short summary from the role, matching skills, missing skills, other skills and selected education, work and project labels. It excludes the PDF, raw resume sections, contact fields, full job description, account identifiers and match percentage. Background labels are approximate and off by default. Review job titles and skill labels for sensitive details before sharing. Nothing is sent to Google by **Generate analysis**.

For student analyses, the optional `guidance` field contains an `analysisId` and the preview `facts`. Manual descriptions can include a `title`. Spring holds up to 256 account-bound previews in memory. Each expires after 15 minutes, a successful request or a restart. No new MySQL tables or guidance history are needed.

The student-only `POST /api/student/guidance` accepts JSON with `analysisId`, `consent` (required and true) and `includeBackground` (defaults to false). It returns `feedback`, `roadmap`, `careers` and `interview`. Roadmap steps prioritize detected gaps or deepen matching skills when there are no gaps. Resources are search phrases. Guidance is advisory and may contain mistakes. Review it before use.

Requests have a 30-second provider timeout, a 30-second cooldown per student and a four-request concurrency limit. A provider error, rate limit or invalid response leaves the original results visible. Wait before retrying and confirm the sharing choice again. Run a new analysis if the preview expires.

## Project structure

- `src/` contains the React screens, shared controls, API client and Tailwind/CSS styles. The original hash routes `#/`, `#/candidate` and `#/employer` remain available.
- `backend/` contains the Spring Boot API, Spring Security configuration, JDBC queries and MySQL schema. V03 adds `skills` and `skill_aliases` to the existing seven tables. The startup scripts create and seed them without rebuilding existing records. The dictionary lives in `backend/src/main/resources/skills.sql`.
- `scripts/start.mjs` launches the local services. Vite proxies `/api` to Spring Boot. The packaged JAR serves the compiled frontend directly.

Passwords use BCrypt. Access JWTs last 15 minutes and stay in tab memory. The server rotates an HttpOnly refresh cookie within a seven-day session and stores its hash. Logging out revokes the session. School and company information is editable. The email used to sign in is fixed. Private file downloads require a matching owner or an application to the requesting employer's vacancy.

## Run the tests

Run `mvn -f backend/pom.xml test` for Java parsing, skill matching and Gemini tests. A loopback HTTP server simulates Gemini success, errors, timeouts and unsafe responses. No API key is needed. The API integration test covers one-time and saved analysis, guidance access, consent, invalid inputs, ownership, application history and the V02 account workflows.

Use a separate MySQL database and file directory. The test creates disposable accounts and records and never resets a database. Build the JAR with `npm run build` followed by `mvn -f backend/pom.xml clean package` when the app is stopped. Run it on port 18081 with the test database variables, then run `npm run test:api` in a second terminal.

On the configured computer, the following PowerShell commands use the dedicated test database and the existing JAR. MySQL must be running.

```powershell
$root = Join-Path $env:LOCALAPPDATA 'SkillBridgeAI'
& "$root\jdk21.0.13_1\bin\java.exe" -jar backend/target/skillbridge.jar "--spring.config.additional-location=file:$root\check.properties"
```

This is a local development build. Use demonstration data until deployment hardening and file scanning are in place.
