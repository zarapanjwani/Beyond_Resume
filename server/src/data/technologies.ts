/**
 * Known technologies with their aliases. One shared synonym map is used by
 * resume extraction, JD matching, career roles and the no-fabrication check.
 * Format: "Canonical|alias|alias". A leading "=" marks names that clash with normal
 * English words, which are only matched with exact capitalisation.
 */
const RAW: string[] = [
  // Languages
  'JavaScript|js|javascript (es6)|es6|ecmascript', 'TypeScript|ts', 'Python|python3|py', 'Java|core java|java se', '=C', 'C++|cpp|c plus plus', 'C#|csharp|c sharp',
  '=Go|golang', '=Rust', '=Swift', 'Kotlin', '=Ruby', 'PHP', 'SQL|t-sql|tsql|pl/sql|plsql', '=R', 'MATLAB', 'Scala', 'Perl', '=Dart', 'Bash|shell scripting|shell|shell script',
  'HTML|html5', 'CSS|css3', 'Sass|scss', 'Objective-C', 'Assembly', 'Solidity', 'Lua', 'Haskell', 'Elixir', '=Julia', 'VBA', 'PowerShell',
  // Frontend
  'React|reactjs|react.js|react js', 'Redux|redux toolkit|rtk', 'Next.js|nextjs|next js', 'Angular|angularjs|angular.js', 'Vue.js|vuejs|vue', 'Svelte', 'Nuxt.js|nuxtjs|nuxt',
  'jQuery', 'Tailwind CSS|tailwind|tailwindcss', '=Bootstrap|bootstrap 5|bootstrap4', 'Material UI|mui|material-ui', 'Chakra UI', 'Ant Design|antd', 'Vite', 'Webpack', 'Babel',
  'React Native|reactnative', 'Flutter', 'Ionic', 'Electron', 'Three.js|threejs', 'D3.js|d3', 'Framer Motion', 'Storybook', 'Responsive Design|responsive web design',
  // Backend
  'Node.js|node|nodejs|node js', '=Express|express.js|expressjs|express js', 'NestJS|nest.js|nest', 'Django', '=Flask', 'FastAPI|fast api', 'Spring Boot|springboot|spring-boot', 'Spring|spring framework',
  'Hibernate', 'ASP.NET|asp.net core|.net core|dotnet|.net', 'Laravel', 'Ruby on Rails|rails|ror', 'Gin', 'GraphQL|graph ql', 'REST API|rest|restful api|restful apis|rest apis|restful services|rest api development',
  'gRPC', 'WebSockets|websocket|web sockets', 'Socket.io|socketio|socket.io', 'Microservices|micro services|microservice architecture', 'JWT|json web token|json web tokens', 'OAuth|oauth2|oauth 2.0',
  'Swagger|openapi', 'Postman', 'Kafka|apache kafka', 'RabbitMQ', 'Celery', 'Redis',
  // Databases
  'MySQL', 'PostgreSQL|postgres|postgresql db', 'MongoDB|mongo|mongo db', 'SQLite', 'Oracle|oracle db|oracle database', 'SQL Server|mssql|ms sql|microsoft sql server', 'MariaDB', 'Cassandra',
  'DynamoDB', 'Firebase|firestore', 'Supabase', 'Elasticsearch|elastic search', 'Neo4j', 'Mongoose', 'Prisma', 'Sequelize', 'SQLAlchemy', 'JPA', 'NoSQL|no sql|nosql databases',
  'Database Design|database management|dbms|rdbms', 'Data Modeling|data modelling',
  // Cloud & DevOps
  'AWS|amazon web services', 'Azure|microsoft azure', 'GCP|google cloud|google cloud platform', 'Docker|docker compose', 'Kubernetes|k8s', 'Terraform', 'Ansible', 'Jenkins',
  'GitHub Actions|github action', 'GitLab CI|gitlab ci/cd', 'CI/CD|cicd|ci cd|continuous integration', 'Linux|ubuntu', 'Nginx', 'Apache', 'Heroku', 'Vercel', 'Netlify', 'Prometheus', 'Grafana',
  'Git', 'GitHub', 'GitLab', 'Bitbucket', 'AWS Lambda|lambda', 'S3|aws s3', 'EC2|aws ec2', 'Serverless',
  // Data / AI
  'Pandas', 'NumPy|numpy', 'SciPy', 'Matplotlib', 'Seaborn', 'Scikit-learn|sklearn|scikit learn', 'TensorFlow|tensor flow', 'Keras', 'PyTorch|torch', 'OpenCV', 'NLTK', 'spaCy',
  'Hugging Face|huggingface|transformers', 'LangChain|lang chain', 'OpenAI API|openai|chatgpt api', 'LLM|llms|large language models', 'RAG|retrieval augmented generation', 'Machine Learning|ml',
  'Deep Learning|dl', 'NLP|natural language processing', 'Computer Vision', 'Generative AI|genai|gen ai', 'Prompt Engineering', 'Data Science', 'Data Analysis|data analytics', 'Data Visualization|data viz',
  'Statistics|statistical analysis', 'Power BI|powerbi', 'Tableau', 'Excel|microsoft excel|ms excel|advanced excel', 'Looker', 'Apache Spark|pyspark|=Spark', 'Hadoop', 'Airflow|apache airflow', 'dbt',
  'ETL', 'Data Warehousing|data warehouse', 'Snowflake', 'BigQuery', 'Jupyter|jupyter notebook', 'Streamlit', 'A/B Testing|ab testing',
  // Testing / Practices
  'Jest', 'Mocha', 'Cypress', 'Selenium', 'Playwright', 'JUnit', 'Pytest', 'Vitest', 'React Testing Library|rtl', 'Unit Testing|unit tests', 'Test Automation|automation testing', 'Manual Testing',
  'TDD|test driven development', 'Agile|agile methodology|agile methodologies', 'Scrum', 'Kanban', 'Jira', 'Confluence', 'Figma', 'Postman API',
  'OOP|oops|object oriented programming|object-oriented programming', 'Data Structures|dsa|data structures and algorithms|data structures & algorithms|algorithms', 'System Design',
  'Design Patterns', 'Operating Systems|os concepts', 'Computer Networks|networking', 'SOLID Principles|solid',
  // Mobile / other
  'Android|android development', 'iOS|ios development', 'Jetpack Compose', 'SwiftUI', 'Unity|=unity3d', 'Unreal Engine', 'Blender',
  // Non-technical / business
  'SEO|search engine optimization', 'SEM', 'Google Analytics|ga4', 'Google Ads|adwords', 'Content Writing|content creation', 'Copywriting', 'Social Media Marketing|smm', 'Digital Marketing',
  'Email Marketing', 'Canva', 'Adobe Photoshop|photoshop', 'Adobe Illustrator|illustrator', 'Adobe Premiere Pro|premiere pro', 'Recruitment|talent acquisition', 'Payroll', 'Tally|tally erp|tally prime',
  'Accounting', 'Financial Analysis|financial modeling|financial modelling', 'GST', 'Taxation', 'Auditing', 'Salesforce', 'HubSpot', 'CRM', 'MS Office|microsoft office', 'Communication Skills|communication',
  'Leadership', 'Teamwork|team work|team player', 'Problem Solving|problem-solving', 'Project Management', 'Customer Service', 'Negotiation', 'Public Speaking', 'Time Management',
];

type TechEntry = { canonical: string; aliases: string[]; exact: boolean };

function parse(raw: string): TechEntry {
  const exact = raw.startsWith('=');
  const parts = (exact ? raw.slice(1) : raw).split('|').map((p) => p.replace(/^=/, '').trim());
  return { canonical: parts[0]!, aliases: parts, exact };
}

export const TECH_ENTRIES: TechEntry[] = RAW.map(parse);

const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** alias (lowercase) -> canonical name */
const ALIAS_TO_CANONICAL = new Map<string, string>();
for (const e of TECH_ENTRIES) for (const a of e.aliases) if (!ALIAS_TO_CANONICAL.has(key(a))) ALIAS_TO_CANONICAL.set(key(a), e.canonical);

const EXACT_ENTRIES = new Set(TECH_ENTRIES.filter((e) => e.exact).map((e) => e.canonical));

/**
 * Normalise one skill name using the synonym map ("reactjs" -> "React").
 * Unknown skills are kept as typed (trimmed, single spaces).
 */
export function normalizeSkill(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, '');
  return ALIAS_TO_CANONICAL.get(key(cleaned)) ?? cleaned;
}

/** Canonical form used only for comparing two skills (case/spacing insensitive). */
export const skillKey = (raw: string): string => key(normalizeSkill(raw));

export function dedupeSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of skills) {
    const n = normalizeSkill(s);
    const k = key(n);
    if (!n || n.length > 60 || seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const compiled: Array<{ canonical: string; re: RegExp }> = [];
for (const e of TECH_ENTRIES) {
  for (const alias of e.aliases) {
    if (alias.length < 2 && !e.exact) continue;
    // Short lowercase aliases like "js", "ts", "os concepts" are too ambiguous for free-text scanning.
    if (alias.length <= 2 && alias !== e.canonical) continue;
    const flags = e.exact ? '' : 'i';
    compiled.push({ canonical: e.canonical, re: new RegExp(`(?<![A-Za-z0-9+#.])${escapeRe(alias)}(?![A-Za-z0-9+#]|\\.[A-Za-z0-9])`, flags) });
  }
}

/** Find known technologies mentioned in free text (case-insensitive except ambiguous names). */
export function findTechnologies(text: string): string[] {
  const found = new Set<string>();
  for (const { canonical, re } of compiled) {
    if (found.has(canonical)) continue;
    if (re.test(text)) found.add(canonical);
  }
  return [...found];
}

export const isKnownTechnology = (name: string) => ALIAS_TO_CANONICAL.has(key(name));
export const isAmbiguousName = (canonical: string) => EXACT_ENTRIES.has(canonical);
export const ALL_CANONICAL_TECH = TECH_ENTRIES.map((e) => e.canonical);
