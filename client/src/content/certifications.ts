import type { ExperienceLevel } from '@/services/types';

/**
 * Certifications catalogue. Website only: no server, no API, nothing is stored.
 * Every link goes to the provider's own official page (Google certificates are taught on Coursera,
 * so they open on Coursera). To add one: add it to CERTS, then put its id in one or more TRACKS.
 *
 * Levels use the same scale as the rest of the app:
 *   fresher (students and interns) · 0-1 year · 1-3 years · 3-5 years
 */

export type CertCost = 'free' | 'free_to_learn' | 'paid';
export type Cert = {
  id: string;
  name: string;
  /** Who issues the certificate. */
  provider: string;
  /** Where the course or exam lives, shown on the button ("Open on Coursera"). */
  site: string;
  url: string;
  cost: CertCost;
  levels: ExperienceLevel[];
  about: string;
};

const BEGIN: ExperienceLevel[] = ['fresher', '0-1'];
const EARLY: ExperienceLevel[] = ['fresher', '0-1', '1-3'];
const MID: ExperienceLevel[] = ['0-1', '1-3', '3-5'];
const SENIOR: ExperienceLevel[] = ['1-3', '3-5'];
const ALL: ExperienceLevel[] = ['fresher', '0-1', '1-3', '3-5'];

const coursera = (path: string) => `https://www.coursera.org/${path}`;
const msLearn = (slug: string) => `https://learn.microsoft.com/en-us/credentials/certifications/${slug}/`;
const aws = (slug: string) => `https://aws.amazon.com/certification/${slug}/`;
const gcloud = (slug: string) => `https://cloud.google.com/learn/certification/${slug}`;

const list: Cert[] = [
  /* ---------------------------------------------------------------- every role */
  { id: 'google-ai-essentials', name: 'Google AI Essentials', provider: 'Google', site: 'Coursera', url: coursera('specializations/ai-essentials-google'), cost: 'paid', levels: ALL, about: 'Use AI tools well at work: prompts, everyday tasks and responsible use.' },
  { id: 'anthropic-academy', name: 'Anthropic Academy: Claude courses', provider: 'Anthropic', site: 'Anthropic Academy', url: 'https://anthropic.skilljar.com/', cost: 'free', levels: ALL, about: 'Free courses on working with Claude, AI fluency and building with the Claude API.' },
  { id: 'great-learning', name: 'Great Learning Academy free courses', provider: 'Great Learning', site: 'Great Learning', url: 'https://www.mygreatlearning.com/academy', cost: 'free', levels: BEGIN, about: 'Short free courses with a certificate of completion. Search for your role on the page.' },
  { id: 'nptel', name: 'NPTEL online courses (IITs and IISc)', provider: 'NPTEL', site: 'NPTEL', url: 'https://nptel.ac.in/courses', cost: 'free_to_learn', levels: EARLY, about: 'University-level courses from IIT and IISc faculty. Learning is free; the proctored exam for the certificate has a small fee.' },

  /* ---------------------------------------------------------------- data */
  { id: 'google-data-analytics', name: 'Google Data Analytics Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-data-analytics'), cost: 'paid', levels: BEGIN, about: 'Spreadsheets, SQL, Tableau and R from scratch, with a portfolio case study.' },
  { id: 'google-advanced-data-analytics', name: 'Google Advanced Data Analytics Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-advanced-data-analytics'), cost: 'paid', levels: MID, about: 'Python, statistics, regression and machine learning basics for analysts.' },
  { id: 'google-bi', name: 'Google Business Intelligence Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-business-intelligence'), cost: 'paid', levels: MID, about: 'Data modelling, ETL pipelines and dashboards for BI roles.' },
  { id: 'ibm-data-analyst', name: 'IBM Data Analyst Professional Certificate', provider: 'IBM', site: 'Coursera', url: coursera('professional-certificates/ibm-data-analyst'), cost: 'paid', levels: BEGIN, about: 'Excel, SQL, Python and dashboards, for beginners.' },
  { id: 'ibm-data-science', name: 'IBM Data Science Professional Certificate', provider: 'IBM', site: 'Coursera', url: coursera('professional-certificates/ibm-data-science'), cost: 'paid', levels: EARLY, about: 'Python, SQL, data analysis and machine learning with hands-on labs.' },
  { id: 'ms-pl300', name: 'Microsoft Certified: Power BI Data Analyst Associate (PL-300)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('data-analyst-associate'), cost: 'free_to_learn', levels: MID, about: 'The standard Power BI certification. Free learning paths; the exam is paid.' },
  { id: 'kaggle-learn', name: 'Kaggle Learn courses', provider: 'Kaggle', site: 'Kaggle', url: 'https://www.kaggle.com/learn', cost: 'free', levels: EARLY, about: 'Short free courses in Python, Pandas, SQL and machine learning, each with a certificate.' },
  { id: 'fcc-data-analysis', name: 'freeCodeCamp Data Analysis with Python', provider: 'freeCodeCamp', site: 'freeCodeCamp', url: 'https://www.freecodecamp.org/learn/data-analysis-with-python', cost: 'free', levels: BEGIN, about: 'Free certification built on NumPy, Pandas and five real projects.' },
  { id: 'gcp-data-engineer', name: 'Google Cloud Professional Data Engineer', provider: 'Google Cloud', site: 'Google Cloud', url: gcloud('data-engineer'), cost: 'paid', levels: SENIOR, about: 'Design and run data pipelines on Google Cloud.' },
  { id: 'aws-data-engineer', name: 'AWS Certified Data Engineer – Associate', provider: 'Amazon Web Services', site: 'AWS', url: aws('certified-data-engineer-associate'), cost: 'paid', levels: MID, about: 'Data ingestion, transformation and storage on AWS.' },

  /* ---------------------------------------------------------------- AI and machine learning */
  { id: 'dl-ml-specialization', name: 'Machine Learning Specialization (DeepLearning.AI and Stanford)', provider: 'DeepLearning.AI', site: 'Coursera', url: coursera('specializations/machine-learning-introduction'), cost: 'free_to_learn', levels: EARLY, about: 'Andrew Ng’s beginner course: regression, classification, trees and neural networks.' },
  { id: 'dl-deep-learning', name: 'Deep Learning Specialization', provider: 'DeepLearning.AI', site: 'Coursera', url: coursera('specializations/deep-learning'), cost: 'free_to_learn', levels: MID, about: 'Neural networks, CNNs, sequence models and how to tune them.' },
  { id: 'ibm-ai-engineering', name: 'IBM AI Engineering Professional Certificate', provider: 'IBM', site: 'Coursera', url: coursera('professional-certificates/ai-engineer'), cost: 'paid', levels: MID, about: 'Machine learning and deep learning with scikit-learn, Keras and PyTorch.' },
  { id: 'aws-ai-practitioner', name: 'AWS Certified AI Practitioner', provider: 'Amazon Web Services', site: 'AWS', url: aws('certified-ai-practitioner'), cost: 'paid', levels: BEGIN, about: 'Foundations of AI, machine learning and generative AI on AWS.' },
  { id: 'aws-ml-engineer', name: 'AWS Certified Machine Learning Engineer – Associate', provider: 'Amazon Web Services', site: 'AWS', url: aws('certified-machine-learning-engineer-associate'), cost: 'paid', levels: SENIOR, about: 'Build, deploy and monitor ML models on AWS.' },
  { id: 'ms-ai900', name: 'Microsoft Certified: Azure AI Fundamentals (AI-900)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('azure-ai-fundamentals'), cost: 'free_to_learn', levels: BEGIN, about: 'AI and machine learning basics on Azure. Free learning paths; the exam is paid.' },
  { id: 'ms-ai102', name: 'Microsoft Certified: Azure AI Engineer Associate (AI-102)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('azure-ai-engineer'), cost: 'free_to_learn', levels: SENIOR, about: 'Build AI solutions with Azure AI services.' },
  { id: 'ms-dp100', name: 'Microsoft Certified: Azure Data Scientist Associate (DP-100)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('azure-data-scientist'), cost: 'free_to_learn', levels: SENIOR, about: 'Train and deploy models with Azure Machine Learning.' },
  { id: 'gcp-ml-engineer', name: 'Google Cloud Professional Machine Learning Engineer', provider: 'Google Cloud', site: 'Google Cloud', url: gcloud('machine-learning-engineer'), cost: 'paid', levels: ['3-5'], about: 'Production machine learning on Google Cloud.' },

  /* ---------------------------------------------------------------- software and web */
  { id: 'meta-front-end', name: 'Meta Front-End Developer Professional Certificate', provider: 'Meta', site: 'Coursera', url: coursera('professional-certificates/meta-front-end-developer'), cost: 'paid', levels: BEGIN, about: 'HTML, CSS, JavaScript and React, ending with a portfolio project.' },
  { id: 'meta-back-end', name: 'Meta Back-End Developer Professional Certificate', provider: 'Meta', site: 'Coursera', url: coursera('professional-certificates/meta-back-end-developer'), cost: 'paid', levels: BEGIN, about: 'Python, Django, APIs and databases.' },
  { id: 'ibm-full-stack', name: 'IBM Full Stack Software Developer Professional Certificate', provider: 'IBM', site: 'Coursera', url: coursera('professional-certificates/ibm-full-stack-cloud-developer'), cost: 'paid', levels: EARLY, about: 'Front end, back end, cloud-native apps, containers and microservices.' },
  { id: 'fcc', name: 'freeCodeCamp certifications', provider: 'freeCodeCamp', site: 'freeCodeCamp', url: 'https://www.freecodecamp.org/learn', cost: 'free', levels: BEGIN, about: 'Free certifications in responsive web design, JavaScript, front-end libraries and more.' },
  { id: 'ms-az204', name: 'Microsoft Certified: Azure Developer Associate (AZ-204)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('azure-developer'), cost: 'free_to_learn', levels: MID, about: 'Build and deploy cloud apps on Azure.' },
  { id: 'aws-developer', name: 'AWS Certified Developer – Associate', provider: 'Amazon Web Services', site: 'AWS', url: aws('certified-developer-associate'), cost: 'paid', levels: MID, about: 'Develop, deploy and debug applications on AWS.' },

  /* ---------------------------------------------------------------- cloud and DevOps */
  { id: 'aws-cloud-practitioner', name: 'AWS Certified Cloud Practitioner', provider: 'Amazon Web Services', site: 'AWS', url: aws('certified-cloud-practitioner'), cost: 'paid', levels: BEGIN, about: 'The entry-level AWS certificate: core services, pricing and security.' },
  { id: 'ms-az900', name: 'Microsoft Certified: Azure Fundamentals (AZ-900)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('azure-fundamentals'), cost: 'free_to_learn', levels: BEGIN, about: 'Cloud concepts and core Azure services. Free learning paths; the exam is paid.' },
  { id: 'gcp-digital-leader', name: 'Google Cloud Digital Leader', provider: 'Google Cloud', site: 'Google Cloud', url: gcloud('cloud-digital-leader'), cost: 'paid', levels: BEGIN, about: 'Cloud basics and what Google Cloud products do.' },
  { id: 'aws-solutions-architect', name: 'AWS Certified Solutions Architect – Associate', provider: 'Amazon Web Services', site: 'AWS', url: aws('certified-solutions-architect-associate'), cost: 'paid', levels: MID, about: 'Design reliable, secure and cost-aware systems on AWS.' },
  { id: 'ms-az104', name: 'Microsoft Certified: Azure Administrator Associate (AZ-104)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('azure-administrator'), cost: 'free_to_learn', levels: MID, about: 'Manage Azure identity, storage, networking and compute.' },
  { id: 'gcp-associate-engineer', name: 'Google Cloud Associate Cloud Engineer', provider: 'Google Cloud', site: 'Google Cloud', url: gcloud('cloud-engineer'), cost: 'paid', levels: MID, about: 'Deploy and run applications on Google Cloud.' },
  { id: 'gcp-cloud-architect', name: 'Google Cloud Professional Cloud Architect', provider: 'Google Cloud', site: 'Google Cloud', url: gcloud('cloud-architect'), cost: 'paid', levels: ['3-5'], about: 'Design cloud architecture for real businesses.' },
  { id: 'cka', name: 'Certified Kubernetes Administrator (CKA)', provider: 'The Linux Foundation', site: 'Linux Foundation', url: 'https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/', cost: 'paid', levels: SENIOR, about: 'Hands-on exam for running Kubernetes clusters.' },

  /* ---------------------------------------------------------------- security and IT support */
  { id: 'google-cybersecurity', name: 'Google Cybersecurity Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-cybersecurity'), cost: 'paid', levels: BEGIN, about: 'Security basics, Linux, SQL, Python and SIEM tools for entry-level roles.' },
  { id: 'ibm-cybersecurity', name: 'IBM Cybersecurity Analyst Professional Certificate', provider: 'IBM', site: 'Coursera', url: coursera('professional-certificates/ibm-cybersecurity-analyst'), cost: 'paid', levels: BEGIN, about: 'Threats, network security, incident response and compliance.' },
  { id: 'isc2-cc', name: 'ISC2 Certified in Cybersecurity (CC)', provider: 'ISC2', site: 'ISC2', url: 'https://www.isc2.org/certifications/cc', cost: 'free_to_learn', levels: BEGIN, about: 'Entry-level certification from ISC2. Check the page for current free training and exam offers.' },
  { id: 'cisco-netacad', name: 'Cisco Networking Academy courses', provider: 'Cisco', site: 'Cisco NetAcad', url: 'https://www.netacad.com/', cost: 'free', levels: BEGIN, about: 'Free courses in networking, cybersecurity and Linux, with badges.' },
  { id: 'ms-sc900', name: 'Microsoft Certified: Security, Compliance, and Identity Fundamentals (SC-900)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('security-compliance-and-identity-fundamentals'), cost: 'free_to_learn', levels: BEGIN, about: 'Security and identity basics on Microsoft cloud.' },
  { id: 'comptia-security', name: 'CompTIA Security+', provider: 'CompTIA', site: 'CompTIA', url: 'https://www.comptia.org/en-us/certifications/security/', cost: 'paid', levels: MID, about: 'The widely asked-for vendor-neutral security certification.' },
  { id: 'ms-sc200', name: 'Microsoft Certified: Security Operations Analyst Associate (SC-200)', provider: 'Microsoft', site: 'Microsoft Learn', url: msLearn('security-operations-analyst'), cost: 'free_to_learn', levels: MID, about: 'Detect and respond to threats with Microsoft security tools.' },
  { id: 'isc2-cissp', name: 'ISC2 CISSP', provider: 'ISC2', site: 'ISC2', url: 'https://www.isc2.org/certifications/cissp', cost: 'paid', levels: ['3-5'], about: 'Senior security certification. Full certification needs years of security work experience.' },
  { id: 'google-it-support', name: 'Google IT Support Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-it-support'), cost: 'paid', levels: BEGIN, about: 'Troubleshooting, networking, operating systems and security for help-desk roles.' },
  { id: 'google-it-automation', name: 'Google IT Automation with Python Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-it-automation'), cost: 'paid', levels: EARLY, about: 'Python, Git and automating IT tasks.' },

  /* ---------------------------------------------------------------- design */
  { id: 'google-ux', name: 'Google UX Design Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-ux-design'), cost: 'paid', levels: BEGIN, about: 'User research, wireframes and prototypes in Figma, with three portfolio projects.' },
  { id: 'idf-ux', name: 'Interaction Design Foundation courses', provider: 'Interaction Design Foundation', site: 'IxDF', url: 'https://ixdf.org/', cost: 'paid', levels: ALL, about: 'Self-paced UX and UI design courses with certificates, from beginner to advanced.' },
  { id: 'nng-ux', name: 'NN/g UX Certification', provider: 'Nielsen Norman Group', site: 'Nielsen Norman Group', url: 'https://www.nngroup.com/ux-certification/', cost: 'paid', levels: SENIOR, about: 'Advanced UX training and exams from a leading research firm.' },

  /* ---------------------------------------------------------------- product, project, business analysis */
  { id: 'google-project-management', name: 'Google Project Management Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-project-management'), cost: 'paid', levels: BEGIN, about: 'Project planning, Agile and Scrum basics for first PM roles.' },
  { id: 'pmi-capm', name: 'PMI Certified Associate in Project Management (CAPM)', provider: 'PMI', site: 'PMI', url: 'https://www.pmi.org/certifications/certified-associate-capm', cost: 'paid', levels: EARLY, about: 'Entry-level project management certification from PMI.' },
  { id: 'pmi-pmp', name: 'PMI Project Management Professional (PMP)', provider: 'PMI', site: 'PMI', url: 'https://www.pmi.org/certifications/project-management-pmp', cost: 'paid', levels: ['3-5'], about: 'The best-known project management certification. Needs project experience to apply.' },
  { id: 'scrum-psm1', name: 'Professional Scrum Master I (PSM I)', provider: 'Scrum.org', site: 'Scrum.org', url: 'https://www.scrum.org/assessments/professional-scrum-master-i-certification', cost: 'paid', levels: MID, about: 'Shows you understand Scrum and the Scrum Master role.' },
  { id: 'scrum-pspo1', name: 'Professional Scrum Product Owner I (PSPO I)', provider: 'Scrum.org', site: 'Scrum.org', url: 'https://www.scrum.org/professional-scrum-product-owner-certifications', cost: 'paid', levels: MID, about: 'Product ownership and backlog management in Scrum.' },
  { id: 'iiba-ecba', name: 'IIBA Entry Certificate in Business Analysis (ECBA)', provider: 'IIBA', site: 'IIBA', url: 'https://www.iiba.org/business-analysis-certifications/ecba/', cost: 'paid', levels: EARLY, about: 'Entry-level business analysis certification. No work experience needed.' },
  { id: 'iiba-cbap', name: 'IIBA Certified Business Analysis Professional (CBAP)', provider: 'IIBA', site: 'IIBA', url: 'https://www.iiba.org/business-analysis-certifications/cbap/', cost: 'paid', levels: ['3-5'], about: 'Senior business analysis certification for experienced analysts.' },

  /* ---------------------------------------------------------------- marketing, content, sales */
  { id: 'google-digital-marketing', name: 'Google Digital Marketing & E-commerce Professional Certificate', provider: 'Google', site: 'Coursera', url: coursera('professional-certificates/google-digital-marketing-ecommerce'), cost: 'paid', levels: BEGIN, about: 'SEO, search and social ads, email marketing and online stores.' },
  { id: 'google-skillshop', name: 'Google Skillshop: Google Ads and Analytics certifications', provider: 'Google', site: 'Google Skillshop', url: 'https://skillshop.withgoogle.com/', cost: 'free', levels: ALL, about: 'Free official certifications for Google Ads and Google Analytics.' },
  { id: 'hubspot-academy', name: 'HubSpot Academy certifications', provider: 'HubSpot', site: 'HubSpot Academy', url: 'https://academy.hubspot.com/', cost: 'free', levels: ALL, about: 'Free certifications in inbound marketing, content marketing, SEO and sales.' },
  { id: 'meta-social-media', name: 'Meta Social Media Marketing Professional Certificate', provider: 'Meta', site: 'Coursera', url: coursera('professional-certificates/facebook-social-media-marketing'), cost: 'paid', levels: BEGIN, about: 'Social media strategy, content and ads on Facebook and Instagram.' },
  { id: 'meta-marketing-analytics', name: 'Meta Marketing Analytics Professional Certificate', provider: 'Meta', site: 'Coursera', url: coursera('professional-certificates/facebook-marketing-analytics'), cost: 'paid', levels: MID, about: 'Measure campaigns with data, SQL, Python and Tableau.' },
  { id: 'salesforce-trailhead', name: 'Salesforce Trailhead badges and superbadges', provider: 'Salesforce', site: 'Trailhead', url: 'https://trailhead.salesforce.com/', cost: 'free', levels: EARLY, about: 'Free hands-on learning for CRM, sales tools and Salesforce skills.' },
  { id: 'salesforce-admin', name: 'Salesforce Certified Platform Administrator', provider: 'Salesforce', site: 'Trailhead', url: 'https://trailhead.salesforce.com/credentials/platformadministrator', cost: 'paid', levels: MID, about: 'The core Salesforce certification for admins and sales operations.' },

  /* ---------------------------------------------------------------- HR and finance */
  { id: 'hrm-specialization', name: 'Human Resource Management: HR for People Managers', provider: 'University of Minnesota', site: 'Coursera', url: coursera('specializations/human-resource-management'), cost: 'free_to_learn', levels: EARLY, about: 'Hiring, performance, pay and HR basics.' },
  { id: 'wharton-people-analytics', name: 'People Analytics (Wharton)', provider: 'University of Pennsylvania', site: 'Coursera', url: coursera('learn/wharton-people-analytics'), cost: 'free_to_learn', levels: MID, about: 'Use data for hiring, performance and retention decisions.' },
  { id: 'hrci', name: 'HRCI certifications (aPHRi, PHRi)', provider: 'HRCI', site: 'HRCI', url: 'https://www.hrci.org/', cost: 'paid', levels: MID, about: 'International HR certifications for early and mid-career HR roles.' },
  { id: 'nism', name: 'NISM certifications', provider: 'NISM (set up by SEBI)', site: 'NISM', url: 'https://www.nism.ac.in/', cost: 'paid', levels: ALL, about: 'India’s securities market certifications, needed for many finance and broking jobs.' },
  { id: 'yale-financial-markets', name: 'Behavioral Finance: Understand Markets and Financial Risk (Yale University)', provider: 'Yale University', site: 'Coursera', url: coursera('learn/financial-markets-global'), cost: 'free_to_learn', levels: BEGIN, about: 'Yale’s introduction to financial markets, risk and how investors behave.' },
  { id: 'cfa', name: 'CFA Program', provider: 'CFA Institute', site: 'CFA Institute', url: 'https://www.cfainstitute.org/programs/cfa-program', cost: 'paid', levels: SENIOR, about: 'The leading investment analysis qualification. A long, three-level programme.' },
];

export const CERTS: Record<string, Cert> = Object.fromEntries(list.map((c) => [c.id, c]));

export type Track = { id: string; label: string; match: RegExp; certs: string[] };

/**
 * A role is matched to the first track whose pattern fits its title, so order matters:
 * specific tracks (Data Scientist) come before broad ones (Software).
 */
export const TRACKS: Track[] = [
  { id: 'data-scientist', label: 'Data Scientist', match: /data scien|research scientist|statistic/i, certs: ['ibm-data-science', 'kaggle-learn', 'dl-ml-specialization', 'google-advanced-data-analytics', 'dl-deep-learning', 'ms-dp100', 'aws-ml-engineer', 'gcp-ml-engineer'] },
  { id: 'ai-ml', label: 'AI / Machine Learning Engineer', match: /\b(ai|ml|machine learning|deep learning|gen ?ai|llm|nlp|computer vision|prompt)\b/i, certs: ['dl-ml-specialization', 'kaggle-learn', 'ms-ai900', 'aws-ai-practitioner', 'dl-deep-learning', 'ibm-ai-engineering', 'ms-ai102', 'aws-ml-engineer', 'gcp-ml-engineer'] },
  { id: 'data-engineer', label: 'Data Engineer', match: /data engineer|etl|big data|data platform|data warehouse/i, certs: ['ibm-data-science', 'kaggle-learn', 'google-bi', 'aws-data-engineer', 'ms-az900', 'gcp-data-engineer'] },
  { id: 'data-analyst', label: 'Data Analyst', match: /data analy|\bbi\b|business intelligence|power ?bi|\bmis\b|analytics|reporting analyst|tableau/i, certs: ['google-data-analytics', 'ibm-data-analyst', 'fcc-data-analysis', 'kaggle-learn', 'google-advanced-data-analytics', 'google-bi', 'ms-pl300'] },
  { id: 'business-analyst', label: 'Business Analyst', match: /business analy|product analyst|functional analyst|process analyst/i, certs: ['google-data-analytics', 'iiba-ecba', 'google-bi', 'ms-pl300', 'scrum-pspo1', 'iiba-cbap'] },
  { id: 'security', label: 'Cybersecurity', match: /secur|cyber|\bsoc\b|penetration|ethical hack|vapt|threat/i, certs: ['google-cybersecurity', 'ibm-cybersecurity', 'isc2-cc', 'cisco-netacad', 'ms-sc900', 'comptia-security', 'ms-sc200', 'isc2-cissp'] },
  { id: 'cloud-devops', label: 'Cloud / DevOps Engineer', match: /cloud|devops|\bsre\b|site reliability|platform engineer|kubernetes|infrastructure/i, certs: ['aws-cloud-practitioner', 'ms-az900', 'gcp-digital-leader', 'aws-solutions-architect', 'ms-az104', 'gcp-associate-engineer', 'cka', 'gcp-cloud-architect'] },
  { id: 'it-support', label: 'IT Support / Networking', match: /it support|help ?desk|system admin|sysadmin|network|technical support|desktop support|it executive/i, certs: ['google-it-support', 'cisco-netacad', 'google-it-automation', 'ms-az900', 'comptia-security', 'ms-az104'] },
  { id: 'frontend', label: 'Front-End / Web Developer', match: /front[\s-]?end|web developer|web designer|react|angular|\bvue\b|ui developer|javascript/i, certs: ['meta-front-end', 'fcc', 'ibm-full-stack', 'aws-cloud-practitioner', 'ms-az204', 'aws-developer'] },
  { id: 'ux', label: 'UI / UX Designer', match: /\bux\b|\bui\b|user experience|product design|interaction design|graphic design|visual design/i, certs: ['google-ux', 'great-learning', 'idf-ux', 'nng-ux'] },
  { id: 'product', label: 'Product Manager', match: /product manag|product owner|\bapm\b/i, certs: ['google-project-management', 'google-data-analytics', 'scrum-pspo1', 'scrum-psm1', 'pmi-pmp'] },
  { id: 'project', label: 'Project Manager', match: /project manag|program manag|programme manag|scrum master|delivery manag|project coordinator/i, certs: ['google-project-management', 'pmi-capm', 'scrum-psm1', 'pmi-pmp'] },
  { id: 'software', label: 'Software Developer', match: /software|back[\s-]?end|full[\s-]?stack|developer|\bsde\b|\bswe\b|programmer|engineer|mern|mean|java|python|node|android|ios|mobile|\bqa\b|tester|testing/i, certs: ['meta-back-end', 'ibm-full-stack', 'fcc', 'meta-front-end', 'aws-cloud-practitioner', 'ms-az900', 'ms-az204', 'aws-developer', 'aws-solutions-architect'] },
  { id: 'marketing', label: 'Digital Marketing', match: /marketing|\bseo\b|\bsem\b|social media|growth|brand|performance|campaign|ads?\b/i, certs: ['google-digital-marketing', 'google-skillshop', 'hubspot-academy', 'meta-social-media', 'meta-marketing-analytics'] },
  { id: 'content', label: 'Content Writer', match: /content|writer|writing|copy|editor|journalis|communication/i, certs: ['hubspot-academy', 'google-digital-marketing', 'google-skillshop', 'meta-social-media', 'great-learning'] },
  { id: 'sales', label: 'Sales / Business Development', match: /sales|business development|\bbde\b|\bbdm\b|account (executive|manager)|inside sales|customer success|relationship manag/i, certs: ['hubspot-academy', 'salesforce-trailhead', 'google-digital-marketing', 'salesforce-admin'] },
  { id: 'hr', label: 'Human Resources', match: /\bhr\b|human resource|talent|recruit|people (ops|operations|partner)/i, certs: ['hrm-specialization', 'great-learning', 'wharton-people-analytics', 'hrci'] },
  { id: 'finance', label: 'Finance / Accounting', match: /financ|accountant|accounting|audit|\btax\b|investment|banking|equity|credit analyst|chartered/i, certs: ['yale-financial-markets', 'nism', 'great-learning', 'google-data-analytics', 'cfa'] },
];

/** Useful whatever the role: shown under every track. */
export const EVERY_ROLE = ['google-ai-essentials', 'anthropic-academy', 'great-learning', 'nptel'];

export const trackForRole = (role: string): Track | null => TRACKS.find((t) => t.match.test(role)) ?? null;

/** Certifications for a track and level, best fit first: ones made for exactly this level, then the rest that still fit. */
export function certsFor(track: Track, level: ExperienceLevel): { main: Cert[]; general: Cert[] } {
  const fits = (id: string) => CERTS[id] && CERTS[id].levels.includes(level);
  const main = track.certs.filter(fits).map((id) => CERTS[id]!);
  const general = EVERY_ROLE.filter((id) => fits(id) && !track.certs.includes(id)).map((id) => CERTS[id]!);
  return { main, general };
}
