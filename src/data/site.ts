export interface ProjectItem {
  name: string;
  href: string;
  summary: string;
  archived?: boolean;
}

export interface SocialLink {
  label: string;
  href: string;
  lang: "en" | "zh-CN";
  external?: boolean;
  copyValue?: string;
}

const WORKPLACE = {
  label: "ISSS",
  fullName: "北京大学中国社会科学调查中心",
  href: "https://www.isss.pku.edu.cn/",
} as const;

const GITHUB_URL = "https://github.com/gvenusleo";

export const SITE = {
  name: "liuyuxin",
  handle: "gvenusleo",
  domain: "liuyu.xin",
  url: "https://liuyu.xin",
  city: "Beijing",
  email: "gvenusleo@gmail.com",
  githubUrl: GITHUB_URL,
  title: "liuyuxin",
  jobTitle: "Full-Stack & AI Agent Engineer",
  workplace: WORKPLACE,
  ogImage: "/og-card.png",
  ogImageAlt: "liuyuxin 的个人主页名片",
  introSummary: `全栈工程师、Agent 工程师，就职于${WORKPLACE.fullName}（${WORKPLACE.label}）。`,
  introFocus: "专注于 AI Agent 架构、原生桌面及全栈应用构建。",
  get description(): string {
    return `${this.name} 的个人主页。${this.introSummary}`;
  },
} as const;

export const PROJECTS: ProjectItem[] = [
  {
    name: "Atlas",
    href: `${SITE.githubUrl}/Atlas`,
    summary: "Go 编写的原生跨端 AI Agent",
  },
  {
    name: "mygo-pdf",
    href: `${SITE.githubUrl}/mygo-pdf`,
    summary: "基于 PDFium 的原生 PDF 查看与编辑库",
  },
  {
    name: "Tuck",
    href: `${SITE.githubUrl}/Tuck`,
    summary: "macOS 菜单栏轻量原生终端",
  },
  {
    name: "MeRead",
    href: `${SITE.githubUrl}/MeRead`,
    summary: "Flutter 开源 Material You RSS 阅读器",
    archived: true,
  },
];

export const SOCIALS: SocialLink[] = [
  {
    label: "GitHub",
    href: SITE.githubUrl,
    lang: "en",
    external: true,
  },
  {
    label: "X",
    href: "https://x.com/liuyu_xin",
    lang: "en",
    external: true,
  },
  {
    label: "即刻",
    href: "https://m.okjike.com/users/561f7160-d58c-4156-ab66-a103c9955e52",
    lang: "zh-CN",
    external: true,
  },
  {
    label: "Email",
    href: `mailto:${SITE.email}`,
    lang: "en",
    external: false,
    copyValue: SITE.email,
  },
];
