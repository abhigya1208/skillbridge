-- Demo employers have no login credentials. Keep V01 vacancy URLs stable.
INSERT IGNORE INTO users(id,email,name,role) VALUES
('demo-northstar','northstar@example.invalid','Northstar Analytics','EMPLOYER'),
('demo-meridian','meridian@example.invalid','Meridian Systems','EMPLOYER'),
('demo-verve','verve@example.invalid','Studio Verve','EMPLOYER');

INSERT IGNORE INTO employer_profiles(user_id,company)
SELECT id, name FROM users WHERE id IN ('demo-northstar','demo-meridian','demo-verve');

INSERT IGNORE INTO jobs (id,employer_id,title,company,location,employment_type,skills,description,sample,created_at) VALUES
('data-analyst-intern','demo-northstar','Data Analyst Intern','Northstar Analytics','Noida','Internship','Python, SQL, Excel',
'Explore data sets, prepare reports and help turn business questions into clear insights. You will work alongside the analytics team on dashboards and data quality.',TRUE,'2025-01-03'),
('software-engineer-trainee','demo-meridian','Software Engineer Trainee','Meridian Systems','Bengaluru','Full-time','Java, Git, REST APIs',
'Work with the engineering team to build and maintain web services. Learn to write readable code, collaborate through Git and contribute to product features.',TRUE,'2025-01-02'),
('product-design-intern','demo-verve','Product Design Intern','Studio Verve','Remote','Internship','Figma, UX research, Prototyping',
'Support product research, create interface concepts and build prototypes with the design team. Help document decisions and improve the experience of everyday users.',TRUE,'2025-01-01');
