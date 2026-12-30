# SkillBridge AI V01

SkillBridge AI is a B.Tech project for connecting student skills with industry opportunities. V01 provides the landing page, candidate portal and employer portal.

## Run locally

Install Node.js 20.19 or newer, or 22.12 or newer. Open a terminal in this folder and run:

```sh
npm install
npm run dev
```

Open the local address printed in the terminal, usually `http://127.0.0.1:5173`.

For a production build, run:

```sh
npm run build
npm start
```

The built site is served at `http://127.0.0.1:4173`. Set the `PORT` environment variable to change the production port.

The archive includes the built site in `dist/`. With Node.js installed, `npm start` can serve that build immediately.

## V01 workflows

- The landing page shows sample vacancies, links to applications and the project team.
- **Login / Sign Up** previews sample student and employer profiles. Both portals are available without signing in, and the preview collects no credentials.
- Candidates can select a website vacancy or paste an external description, attach a PDF or DOCX CV and generate an analysis preview. Applications to website vacancies can be submitted to the employer inbox.
- Employers can publish vacancies and upload one or more PDF resumes. The resume inbox lists applications and direct uploads and provides downloads.

The analysis preview shows the selected job and CV. Resume parsing and skill extraction are planned for V03, AI explanations for V04 and automated bulk screening and analytics for V05. Authentication is planned for V02.

## Local data

The local service saves published vacancies, resume metadata and files under `server/data/`. This directory is excluded from Git. Both development and production modes use the same data. Delete this directory while the service is stopped to reset the local data. The three sample vacancies remain available.

V01 has no authentication or access controls. Run it locally for project demonstrations. Add the planned authentication and security controls before using real candidate data in a shared deployment.

## Technology

The frontend uses React, Vite and Tailwind CSS. A small Node.js service handles the V01 local data and uploads. The synopsis proposes Spring Boot and MySQL for the full backend, which can replace this service as later versions are developed.
