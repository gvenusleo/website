export interface ProjectItem {
  name: string;
  href: string;
  summary: string;
  archived?: boolean;
}

export interface SocialLink {
  label: string;
  href: string;
  external?: boolean;
}

export const SITE = {
  name: "liuyuxin",
  handle: "gvenusleo",
  domain: "liuyu.xin",
  url: "https://liuyu.xin",
  city: "Beijing",
  email: "gvenusleo@gmail.com",
  githubUrl: "https://github.com/gvenusleo",
  title: "liuyuxin",
  description:
    "liuyuxin 的个人主页。全栈工程师、Agent 工程师，就职于北京大学中国社会科学调查中心（ISSS）。",
  workplace: {
    label: "ISSS",
    fullName: "北京大学中国社会科学调查中心",
    href: "https://www.isss.pku.edu.cn/",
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
    external: true,
  },
  {
    label: "X",
    href: "https://x.com/liuyu_xin",
    external: true,
  },
  {
    label: "即刻",
    href: "https://m.okjike.com/users/561f7160-d58c-4156-ab66-a103c9955e52",
    external: true,
  },
  {
    label: "Email",
    href: `mailto:${SITE.email}`,
    external: false,
  },
];
