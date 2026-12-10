// Technology taxonomy used for deterministic matching. Each entry is a
// canonical name and the patterns that indicate it in free text.

interface TechDef {
  name: string;
  patterns: RegExp[];
  implies?: string[]; // knowing this one implies (partial) familiarity with these
}

const w = (s: string) => new RegExp(`(?<![a-z0-9])${s}(?![a-z0-9])`, "i");

export const TECH: TechDef[] = [
  // Languages
  { name: "TypeScript", patterns: [w("typescript"), w("ts")] },
  { name: "JavaScript", patterns: [w("javascript"), w("ecmascript"), w("es6"), w("js")] },
  { name: "Java", patterns: [/(?<![a-z])java(?!\s*script|[a-z])/i] },
  { name: "Python", patterns: [w("python")] },
  { name: "Go", patterns: [w("golang"), /(?<![a-z])go(?= (?:developer|engineer|lang|services|backend|microservices))/i, /\bgo,|\(go\)|\bgo\/|\/go\b/i] },
  { name: "Rust", patterns: [w("rust")] },
  { name: "C#", patterns: [/c#/i, w("\\.net"), w("dotnet"), w("asp\\.net")] },
  { name: "C++", patterns: [/c\+\+/i] },
  { name: "Kotlin", patterns: [w("kotlin")] },
  { name: "Swift", patterns: [w("swift")] },
  { name: "PHP", patterns: [w("php")] },
  { name: "Ruby", patterns: [w("ruby"), w("rails"), w("ruby on rails")] },
  { name: "Scala", patterns: [w("scala")] },
  { name: "Elixir", patterns: [w("elixir")] },
  { name: "SQL", patterns: [w("sql")] },
  { name: "HTML", patterns: [w("html5?")] },
  { name: "CSS", patterns: [w("css3?"), w("sass"), w("scss")] },
  // Frontend
  { name: "React", patterns: [w("react(?:\\.js|js)?")], implies: ["JavaScript"] },
  { name: "Next.js", patterns: [w("next\\.?js"), w("nextjs")], implies: ["React"] },
  { name: "Vue", patterns: [w("vue(?:\\.js|js)?"), w("nuxt")] },
  { name: "Angular", patterns: [w("angular")] },
  { name: "Svelte", patterns: [w("svelte(?:kit)?")] },
  { name: "Tailwind CSS", patterns: [w("tailwind(?:\\s?css)?")], implies: ["CSS"] },
  { name: "shadcn/ui", patterns: [w("shadcn")] },
  { name: "Redux", patterns: [w("redux")] },
  { name: "React Native", patterns: [w("react native")] },
  { name: "GraphQL", patterns: [w("graphql")] },
  // Backend
  { name: "Node.js", patterns: [w("node(?:\\.js|js)?")], implies: ["JavaScript"] },
  { name: "NestJS", patterns: [w("nest\\.?js")], implies: ["Node.js", "TypeScript"] },
  { name: "Express", patterns: [w("express\\.js"), w("expressjs")] },
  { name: "Spring Boot", patterns: [w("spring ?boot"), w("spring framework")], implies: ["Java"] },
  { name: "FastAPI", patterns: [w("fastapi")], implies: ["Python"] },
  { name: "Django", patterns: [w("django")] },
  { name: "Flask", patterns: [w("flask")] },
  { name: "REST APIs", patterns: [w("restful"), w("rest ?apis?"), w("rest services?")] },
  { name: "gRPC", patterns: [w("grpc")] },
  { name: "Microservices", patterns: [w("micro-?services?")] },
  { name: "JWT", patterns: [w("jwt"), w("oauth2?"), w("openid connect")] },
  { name: "RBAC", patterns: [w("rbac"), w("role[- ]based access")] },
  { name: "Multi-Tenant Architecture", patterns: [w("multi-?tenan(?:t|cy)")] },
  // Data
  { name: "PostgreSQL", patterns: [w("postgres(?:ql)?")], implies: ["SQL"] },
  { name: "MySQL", patterns: [w("mysql"), w("mariadb")], implies: ["SQL"] },
  { name: "MongoDB", patterns: [w("mongo(?:db)?")] },
  { name: "Redis", patterns: [w("redis")] },
  { name: "Elasticsearch", patterns: [w("elastic ?search"), w("opensearch")] },
  { name: "Kafka", patterns: [w("kafka")] },
  { name: "RabbitMQ", patterns: [w("rabbitmq"), w("amqp")] },
  { name: "DynamoDB", patterns: [w("dynamodb")] },
  // DevOps / cloud
  { name: "Docker", patterns: [w("docker"), w("containers?")] },
  { name: "Kubernetes", patterns: [w("kubernetes"), w("k8s"), w("helm")] },
  { name: "Terraform", patterns: [w("terraform"), w("infrastructure as code"), w("iac")] },
  { name: "AWS", patterns: [w("aws"), w("amazon web services"), w("ec2"), w("lambda")] },
  { name: "AWS S3", patterns: [w("s3")], implies: ["AWS"] },
  { name: "GCP", patterns: [w("gcp"), w("google cloud")] },
  { name: "Azure", patterns: [w("azure")] },
  { name: "Nginx", patterns: [w("nginx")] },
  { name: "Linux", patterns: [w("linux"), w("unix"), w("bash")] },
  { name: "CI/CD", patterns: [w("ci/?cd"), w("continuous integration"), w("continuous delivery")] },
  { name: "GitHub Actions", patterns: [w("github actions")], implies: ["CI/CD"] },
  { name: "Git", patterns: [w("git")] },
  { name: "Prometheus/Grafana", patterns: [w("prometheus"), w("grafana"), w("observability")] },
  // AI / ML
  { name: "LLMs", patterns: [w("llms?"), w("large language models?"), w("generative ai"), w("genai"), w("gpt-?\\d?"), w("claude")] },
  { name: "OpenAI API", patterns: [w("openai")], implies: ["LLMs"] },
  { name: "RAG", patterns: [w("rag"), w("retrieval[- ]augmented"), w("vector (?:db|database|search)"), w("embeddings?")] },
  { name: "LangChain", patterns: [w("langchain"), w("llamaindex")] },
  { name: "TensorFlow", patterns: [w("tensorflow"), w("keras")] },
  { name: "PyTorch", patterns: [w("pytorch")] },
  { name: "Machine Learning", patterns: [w("machine learning"), w("ml"), w("deep learning")] },
  // Testing
  { name: "Testing", patterns: [w("jest"), w("vitest"), w("cypress"), w("playwright"), w("unit tests?"), w("tdd"), w("pytest")] },
];

const TECH_BY_NAME = new Map(TECH.map((t) => [t.name.toLowerCase(), t]));

export function detectTech(text: string): string[] {
  const found: string[] = [];
  for (const t of TECH) if (t.patterns.some((p) => p.test(text))) found.push(t.name);
  // "Java" pattern also matches inside "JavaScript" contexts poorly; keep both only if Java is standalone.
  return found;
}

/** Expands profile skills to canonical names plus implied technologies. */
export function canonicalSkillSet(rawSkills: Iterable<string>): Set<string> {
  const out = new Set<string>();
  const add = (name: string) => {
    if (out.has(name)) return;
    out.add(name);
    for (const imp of TECH_BY_NAME.get(name.toLowerCase())?.implies ?? []) add(imp);
  };
  for (const raw of rawSkills) {
    const exact = TECH_BY_NAME.get(raw.toLowerCase().trim());
    if (exact) add(exact.name);
    else for (const n of detectTech(raw)) add(n);
  }
  return out;
}

export const ROLE_CATEGORIES: { name: string; pattern: RegExp }[] = [
  { name: "AI Engineering", pattern: /\b(ai|ml|machine learning|llm|genai|generative ai|applied ai)\b.*\b(engineer|developer)\b|\b(ai|ml) engineer/i },
  { name: "DevOps / Platform", pattern: /\b(devops|sre|site reliability|platform|infrastructure|cloud) (engineer|developer)|\bdevops\b/i },
  { name: "Full Stack", pattern: /\bfull[- ]?stack\b/i },
  { name: "Backend", pattern: /\b(back[- ]?end|server[- ]side|api)\b/i },
  { name: "Frontend", pattern: /\b(front[- ]?end|ui engineer|web developer|react developer)\b/i },
  { name: "Software Engineering", pattern: /\b(software|product|application|web) (engineer|developer)|\bsoftware development engineer|\bswe\b|\bprogrammer\b|\bdeveloper\b|\bengineer\b/i },
];

export function roleCategory(title: string): string | null {
  for (const c of ROLE_CATEGORIES) if (c.pattern.test(title)) return c.name;
  return null;
}

const NON_ENGINEERING = /\b(sales|account (executive|manager)|marketing|recruit|talent|hr\b|people partner|finance|accountant|legal|counsel|customer success|support specialist|designer|copywriter|writer|content|operations manager|business development|paralegal|nurse|teacher|tutor|evaluator|annotator|data entry|assistant)\b/i;

export function isEngineeringTitle(title: string): boolean {
  if (NON_ENGINEERING.test(title)) return /\b(engineer|developer)\b/i.test(title) && !/\b(sales engineer|solutions? engineer)\b/i.test(title);
  return /\b(engineer|developer|programmer|swe|devops|sre|architect)\b/i.test(title);
}
