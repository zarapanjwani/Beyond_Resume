/**
 * Starting role catalogue. It is copied into the job_roles table on first start; after that the
 * admin edits roles there. Aliases are titles that mean the same job, chosen narrowly:
 * a vaguely similar title is NOT an alias ("Data Analyst" is not a "Data Engineer").
 * Skills are typical skills for the role, used to explain matches when a posting lists few.
 */
export type RoleSeed = { name: string; category: string; aliases?: string[]; skills?: string[] };

const C = {
  dev: 'Software Development',
  ai: 'AI and Data',
  cloud: 'Cloud and Infrastructure',
  sales: 'Business Development and Sales',
  mkt: 'Marketing',
  design: 'Design and Product',
  other: 'Other Professional Roles',
};

export const ROLE_SEEDS: RoleSeed[] = [
  // Software development
  { name: 'Software Engineer', category: C.dev, aliases: ['Software Development Engineer', 'SDE', 'SWE', 'Member of Technical Staff'], skills: ['Data Structures', 'OOP', 'Git', 'SQL'] },
  { name: 'Software Developer', category: C.dev, aliases: ['Software Programmer', 'Application Developer'], skills: ['Data Structures', 'OOP', 'Git', 'SQL'] },
  { name: 'Full Stack Developer', category: C.dev, aliases: ['Full Stack Engineer', 'Fullstack Developer', 'Fullstack Engineer', 'Full-Stack Developer', 'Full-Stack Engineer'], skills: ['JavaScript', 'React', 'Node.js', 'REST API', 'SQL'] },
  { name: 'Frontend Developer', category: C.dev, aliases: ['Frontend Engineer', 'Front End Developer', 'Front End Engineer', 'Front-End Developer', 'Front-End Engineer', 'UI Developer', 'UI Engineer'], skills: ['JavaScript', 'TypeScript', 'React', 'HTML', 'CSS'] },
  { name: 'Backend Developer', category: C.dev, aliases: ['Backend Engineer', 'Back End Developer', 'Back End Engineer', 'Back-End Developer', 'Back-End Engineer', 'Server Side Developer'], skills: ['REST API', 'SQL', 'Microservices', 'Docker'] },
  { name: 'MERN Stack Developer', category: C.dev, aliases: ['MERN Developer', 'MERN Stack Engineer'], skills: ['MongoDB', 'Express', 'React', 'Node.js', 'JavaScript'] },
  { name: 'MEAN Stack Developer', category: C.dev, aliases: ['MEAN Developer', 'MEAN Stack Engineer'], skills: ['MongoDB', 'Express', 'Angular', 'Node.js', 'TypeScript'] },
  { name: 'React Developer', category: C.dev, aliases: ['React Engineer', 'ReactJS Developer', 'React.js Developer', 'React JS Developer'], skills: ['React', 'JavaScript', 'TypeScript', 'Redux', 'HTML', 'CSS'] },
  { name: 'Angular Developer', category: C.dev, aliases: ['AngularJS Developer', 'Angular Engineer'], skills: ['Angular', 'TypeScript', 'HTML', 'CSS'] },
  { name: 'Vue.js Developer', category: C.dev, aliases: ['Vue Developer', 'VueJS Developer', 'Vue Engineer'], skills: ['Vue.js', 'JavaScript', 'HTML', 'CSS'] },
  { name: 'Node.js Developer', category: C.dev, aliases: ['Node Developer', 'NodeJS Developer', 'Node.js Engineer', 'Node Engineer'], skills: ['Node.js', 'Express', 'JavaScript', 'REST API', 'MongoDB'] },
  { name: 'Java Developer', category: C.dev, aliases: ['Java Engineer', 'Java Software Engineer', 'Java Backend Developer', 'Java Full Stack Developer'], skills: ['Java', 'Spring Boot', 'Hibernate', 'SQL', 'Microservices'] },
  { name: 'Python Developer', category: C.dev, aliases: ['Python Engineer', 'Python Backend Developer', 'Django Developer', 'Flask Developer'], skills: ['Python', 'Django', 'FastAPI', 'Flask', 'SQL'] },
  { name: 'C++ Developer', category: C.dev, aliases: ['C++ Engineer', 'C++ Software Engineer'], skills: ['C++', 'Data Structures', 'Linux'] },
  { name: '.NET Developer', category: C.dev, aliases: ['Dot Net Developer', 'DotNet Developer', 'C# Developer', 'ASP.NET Developer', '.NET Engineer'], skills: ['C#', 'ASP.NET', 'SQL Server'] },
  { name: 'PHP Developer', category: C.dev, aliases: ['Laravel Developer', 'PHP Engineer', 'WordPress Developer'], skills: ['PHP', 'Laravel', 'MySQL'] },
  { name: 'Mobile App Developer', category: C.dev, aliases: ['Mobile Developer', 'Mobile Engineer', 'App Developer', 'Flutter Developer', 'React Native Developer'], skills: ['Flutter', 'React Native', 'Android', 'iOS'] },
  { name: 'Android Developer', category: C.dev, aliases: ['Android Engineer', 'Android App Developer'], skills: ['Android', 'Kotlin', 'Java', 'Jetpack Compose'] },
  { name: 'iOS Developer', category: C.dev, aliases: ['iOS Engineer', 'iOS App Developer'], skills: ['iOS', 'Swift', 'SwiftUI'] },
  { name: 'SDE Intern', category: C.dev, aliases: ['Software Development Engineer Intern', 'SDE Internship', 'SWE Intern'], skills: ['Data Structures', 'OOP', 'Git'] },
  { name: 'Software Engineering Intern', category: C.dev, aliases: ['Software Engineer Intern', 'Software Developer Intern', 'Software Development Intern', 'Software Intern'], skills: ['Data Structures', 'OOP', 'Git'] },

  // AI and data
  { name: 'AI Engineer', category: C.ai, aliases: ['Artificial Intelligence Engineer', 'AI/ML Engineer', 'AI ML Engineer', 'Applied AI Engineer'], skills: ['Python', 'Machine Learning', 'Deep Learning', 'LLM', 'PyTorch'] },
  { name: 'Machine Learning Engineer', category: C.ai, aliases: ['ML Engineer', 'Applied Scientist', 'Machine Learning Scientist'], skills: ['Python', 'Machine Learning', 'PyTorch', 'TensorFlow', 'Scikit-learn'] },
  { name: 'Agentic AI Engineer', category: C.ai, aliases: ['Agentic AI Developer', 'AI Agents Engineer'], skills: ['Python', 'LLM', 'LangChain', 'RAG', 'Prompt Engineering'] },
  { name: 'AI Agent Developer', category: C.ai, aliases: ['AI Agent Engineer', 'Agent Developer'], skills: ['Python', 'LLM', 'LangChain', 'RAG'] },
  { name: 'Generative AI Engineer', category: C.ai, aliases: ['GenAI Engineer', 'Gen AI Engineer', 'Generative AI Developer', 'GenAI Developer'], skills: ['Python', 'LLM', 'Generative AI', 'RAG', 'Prompt Engineering'] },
  { name: 'LLM Engineer', category: C.ai, aliases: ['Large Language Model Engineer', 'LLM Developer'], skills: ['Python', 'LLM', 'PyTorch', 'Hugging Face', 'RAG'] },
  { name: 'NLP Engineer', category: C.ai, aliases: ['Natural Language Processing Engineer', 'NLP Scientist'], skills: ['Python', 'NLP', 'Hugging Face', 'PyTorch'] },
  { name: 'Computer Vision Engineer', category: C.ai, aliases: ['CV Engineer', 'Vision Engineer'], skills: ['Python', 'Computer Vision', 'OpenCV', 'PyTorch', 'Deep Learning'] },
  { name: 'Data Scientist', category: C.ai, aliases: ['Data Science Engineer', 'Decision Scientist'], skills: ['Python', 'Machine Learning', 'Statistics', 'SQL', 'Pandas'] },
  { name: 'Data Analyst', category: C.ai, aliases: ['Data Analytics Analyst', 'Analytics Analyst', 'Business Data Analyst'], skills: ['SQL', 'Excel', 'Power BI', 'Tableau', 'Python'] },
  { name: 'Data Engineer', category: C.ai, aliases: ['Big Data Engineer', 'ETL Developer', 'Data Pipeline Engineer'], skills: ['Python', 'SQL', 'Apache Spark', 'Airflow', 'ETL'] },
  { name: 'Business Intelligence Analyst', category: C.ai, aliases: ['BI Analyst', 'BI Developer', 'Power BI Developer', 'Business Intelligence Developer'], skills: ['SQL', 'Power BI', 'Tableau', 'Data Visualization'] },
  { name: 'Deep Learning Engineer', category: C.ai, aliases: ['Deep Learning Scientist'], skills: ['Python', 'Deep Learning', 'PyTorch', 'TensorFlow'] },
  { name: 'MLOps Engineer', category: C.ai, aliases: ['ML Ops Engineer', 'Machine Learning Operations Engineer', 'ML Platform Engineer'], skills: ['Python', 'Docker', 'Kubernetes', 'CI/CD', 'Machine Learning'] },

  // Cloud and infrastructure
  { name: 'DevOps Engineer', category: C.cloud, aliases: ['DevOps Developer', 'DevSecOps Engineer', 'Build and Release Engineer'], skills: ['Docker', 'Kubernetes', 'CI/CD', 'Linux', 'AWS', 'Terraform'] },
  { name: 'Cloud Engineer', category: C.cloud, aliases: ['Cloud Developer', 'Cloud Infrastructure Engineer', 'Cloud Architect'], skills: ['AWS', 'Azure', 'GCP', 'Terraform', 'Linux'] },
  { name: 'AWS Engineer', category: C.cloud, aliases: ['AWS Cloud Engineer', 'AWS Developer', 'AWS DevOps Engineer'], skills: ['AWS', 'Terraform', 'Linux', 'Docker'] },
  { name: 'Azure Engineer', category: C.cloud, aliases: ['Azure Cloud Engineer', 'Azure Developer', 'Azure DevOps Engineer'], skills: ['Azure', 'Terraform', 'PowerShell'] },
  { name: 'Google Cloud Engineer', category: C.cloud, aliases: ['GCP Engineer', 'GCP Cloud Engineer'], skills: ['GCP', 'Kubernetes', 'Terraform'] },
  { name: 'Site Reliability Engineer', category: C.cloud, aliases: ['SRE', 'Reliability Engineer'], skills: ['Linux', 'Kubernetes', 'Prometheus', 'Grafana', 'Python'] },
  { name: 'Platform Engineer', category: C.cloud, aliases: ['Platform Developer'], skills: ['Kubernetes', 'Docker', 'Terraform', 'CI/CD'] },
  { name: 'Infrastructure Engineer', category: C.cloud, aliases: ['Infra Engineer', 'System Administrator', 'Linux Administrator'], skills: ['Linux', 'Bash', 'Ansible', 'Terraform'] },
  { name: 'Cybersecurity Analyst', category: C.cloud, aliases: ['Cyber Security Analyst', 'Security Analyst', 'SOC Analyst', 'Information Security Analyst'], skills: ['Linux', 'Computer Networks'] },
  { name: 'Security Engineer', category: C.cloud, aliases: ['Application Security Engineer', 'Cloud Security Engineer', 'Information Security Engineer', 'Product Security Engineer'], skills: ['Linux', 'Computer Networks', 'Python'] },

  // Business development and sales
  { name: 'Business Development Executive', category: C.sales, aliases: ['BDE', 'Business Development Representative', 'BDR'], skills: ['CRM', 'Negotiation', 'Communication Skills'] },
  { name: 'Business Development Associate', category: C.sales, aliases: ['BDA'], skills: ['CRM', 'Negotiation', 'Communication Skills'] },
  { name: 'Business Development Manager', category: C.sales, aliases: ['BDM'], skills: ['CRM', 'Negotiation', 'Leadership'] },
  { name: 'Sales Executive', category: C.sales, aliases: ['Sales Officer', 'Field Sales Executive', 'Sales Associate'], skills: ['CRM', 'Negotiation', 'Communication Skills'] },
  { name: 'Sales Development Representative', category: C.sales, aliases: ['SDR'], skills: ['CRM', 'Salesforce', 'HubSpot', 'Communication Skills'] },
  { name: 'Business Development Intern', category: C.sales, aliases: ['BD Intern', 'Sales Intern'], skills: ['Communication Skills', 'MS Office'] },
  { name: 'Account Executive', category: C.sales, aliases: ['AE'], skills: ['Salesforce', 'CRM', 'Negotiation'] },
  { name: 'Account Manager', category: C.sales, aliases: ['Key Account Manager', 'KAM'], skills: ['CRM', 'Negotiation', 'Customer Service'] },
  { name: 'Growth Associate', category: C.sales, aliases: ['Growth Executive', 'Growth Analyst'], skills: ['Google Analytics', 'Excel', 'Digital Marketing'] },
  { name: 'Partnership Executive', category: C.sales, aliases: ['Partnerships Executive', 'Partnerships Associate', 'Partnerships Manager', 'Alliances Manager'], skills: ['Negotiation', 'Communication Skills'] },
  { name: 'Client Relationship Executive', category: C.sales, aliases: ['Relationship Manager', 'Client Relationship Manager', 'Client Servicing Executive'], skills: ['Customer Service', 'CRM', 'Communication Skills'] },
  { name: 'Inside Sales Executive', category: C.sales, aliases: ['Inside Sales Representative', 'Inside Sales Associate', 'Tele Sales Executive', 'Telesales Executive'], skills: ['CRM', 'Communication Skills'] },
  { name: 'Technical Sales Executive', category: C.sales, aliases: ['Technical Sales Engineer', 'Sales Engineer', 'Pre-Sales Engineer', 'Presales Engineer', 'Solutions Engineer'], skills: ['CRM', 'Communication Skills'] },

  // Marketing
  { name: 'Digital Marketing Executive', category: C.mkt, aliases: ['Digital Marketing Specialist', 'Digital Marketing Associate', 'Digital Marketing Manager'], skills: ['Digital Marketing', 'SEO', 'Google Ads', 'Social Media Marketing', 'Google Analytics'] },
  { name: 'SEO Executive', category: C.mkt, aliases: ['SEO Specialist', 'SEO Analyst', 'SEO Manager'], skills: ['SEO', 'Google Analytics', 'Content Writing'] },
  { name: 'Social Media Manager', category: C.mkt, aliases: ['Social Media Executive', 'Social Media Specialist', 'Social Media Associate'], skills: ['Social Media Marketing', 'Canva', 'Content Writing'] },
  { name: 'Content Marketing Executive', category: C.mkt, aliases: ['Content Marketing Specialist', 'Content Marketing Manager', 'Content Writer', 'Content Strategist'], skills: ['Content Writing', 'SEO', 'Copywriting'] },
  { name: 'Performance Marketing Executive', category: C.mkt, aliases: ['Performance Marketing Specialist', 'Performance Marketing Manager', 'Paid Media Specialist'], skills: ['Google Ads', 'Google Analytics', 'SEM', 'Excel'] },
  { name: 'Marketing Analyst', category: C.mkt, aliases: ['Marketing Data Analyst'], skills: ['Excel', 'SQL', 'Google Analytics'] },
  { name: 'Marketing Associate', category: C.mkt, aliases: ['Marketing Executive', 'Marketing Coordinator', 'Marketing Specialist'], skills: ['Digital Marketing', 'Communication Skills'] },
  { name: 'Brand Executive', category: C.mkt, aliases: ['Brand Manager', 'Brand Associate', 'Brand Marketing Executive'], skills: ['Digital Marketing', 'Communication Skills'] },

  // Design and product
  { name: 'UI Designer', category: C.design, aliases: ['User Interface Designer', 'Visual Designer'], skills: ['Figma', 'Adobe Illustrator'] },
  { name: 'UX Designer', category: C.design, aliases: ['User Experience Designer', 'UX Researcher', 'Interaction Designer'], skills: ['Figma'] },
  { name: 'UI/UX Designer', category: C.design, aliases: ['UI UX Designer', 'UX/UI Designer', 'UX UI Designer'], skills: ['Figma', 'Adobe Photoshop', 'Adobe Illustrator'] },
  { name: 'Product Designer', category: C.design, aliases: ['Product Design Engineer'], skills: ['Figma'] },
  { name: 'Graphic Designer', category: C.design, aliases: ['Graphics Designer', 'Communication Designer', 'Visual Communication Designer'], skills: ['Adobe Photoshop', 'Adobe Illustrator', 'Canva'] },
  { name: 'Product Manager', category: C.design, aliases: ['Technical Product Manager'], skills: ['Jira', 'Agile', 'SQL'] },
  { name: 'Associate Product Manager', category: C.design, aliases: ['APM', 'Product Associate'], skills: ['Jira', 'Agile', 'SQL'] },
  { name: 'Product Analyst', category: C.design, aliases: ['Product Data Analyst'], skills: ['SQL', 'Excel', 'Google Analytics', 'A/B Testing'] },
  { name: 'Project Coordinator', category: C.design, aliases: ['Project Associate', 'Program Coordinator'], skills: ['Project Management', 'Jira', 'MS Office'] },
  { name: 'Business Analyst', category: C.design, aliases: ['BA', 'IT Business Analyst', 'Business Systems Analyst'], skills: ['SQL', 'Excel', 'Jira', 'Power BI'] },

  // Other professional roles
  { name: 'HR Executive', category: C.other, aliases: ['Human Resources Executive', 'HR Generalist', 'HR Associate', 'HR Coordinator', 'People Operations Associate'], skills: ['Recruitment', 'Payroll', 'MS Office'] },
  { name: 'HR Recruiter', category: C.other, aliases: ['Recruiter', 'Technical Recruiter', 'IT Recruiter', 'Recruitment Executive'], skills: ['Recruitment', 'Communication Skills'] },
  { name: 'Talent Acquisition Associate', category: C.other, aliases: ['Talent Acquisition Executive', 'Talent Acquisition Specialist', 'Talent Acquisition Partner'], skills: ['Recruitment', 'Communication Skills'] },
  { name: 'Operations Executive', category: C.other, aliases: ['Operations Associate', 'Operations Coordinator', 'Operations Manager'], skills: ['Excel', 'MS Office'] },
  { name: 'Operations Analyst', category: C.other, aliases: ['Business Operations Analyst'], skills: ['Excel', 'SQL'] },
  { name: 'Technical Support Engineer', category: C.other, aliases: ['Technical Support Executive', 'Support Engineer', 'Application Support Engineer', 'IT Support Engineer', 'Customer Support Engineer'], skills: ['Linux', 'SQL', 'Customer Service'] },
  { name: 'Customer Support Executive', category: C.other, aliases: ['Customer Service Executive', 'Customer Support Associate', 'Customer Care Executive', 'Customer Support Representative'], skills: ['Customer Service', 'Communication Skills'] },
  { name: 'Customer Success Associate', category: C.other, aliases: ['Customer Success Manager', 'Customer Success Executive', 'CSM'], skills: ['CRM', 'Customer Service'] },
  { name: 'QA Engineer', category: C.other, aliases: ['Quality Assurance Engineer', 'QA Analyst', 'Test Engineer', 'Software Test Engineer', 'SDET', 'Software Development Engineer in Test'], skills: ['Manual Testing', 'Selenium', 'Test Automation', 'Jira'] },
  { name: 'Manual Tester', category: C.other, aliases: ['Manual Test Engineer', 'Manual QA', 'Software Tester'], skills: ['Manual Testing', 'Jira'] },
  { name: 'Automation Tester', category: C.other, aliases: ['Automation Test Engineer', 'QA Automation Engineer', 'Test Automation Engineer', 'Automation QA'], skills: ['Selenium', 'Test Automation', 'Java', 'Python', 'Cypress'] },
  { name: 'Finance Analyst', category: C.other, aliases: ['Financial Analyst', 'FP&A Analyst', 'Finance Associate', 'Finance Executive'], skills: ['Excel', 'Financial Analysis', 'Accounting'] },
  { name: 'Accountant', category: C.other, aliases: ['Accounts Executive', 'Accounts Assistant', 'Junior Accountant', 'Senior Accountant', 'Accounts Officer'], skills: ['Accounting', 'Tally', 'GST', 'Excel'] },
  { name: 'Research Associate', category: C.other, aliases: ['Research Analyst', 'Research Assistant', 'Research Fellow'], skills: ['Excel', 'Data Analysis'] },
];
