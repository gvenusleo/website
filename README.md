# liuyu.xin

liuyuxin 的个人主页，使用 Astro 静态构建，由 `mise` 统一管理工具链。

## 开发与构建

```bash
mise run install   # 安装依赖
mise run dev       # 本地开发预览
mise run check     # Astro 类型检查与生产构建
mise run preview   # 预览 dist/ 静态产物
```

## 目录结构

| 位置 | 用途 |
| --- | --- |
| [DESIGN.md](DESIGN.md) | 设计规范与验收要点 |
| `src/styles/` | 设计变量、排版角色、全局基础样式 |
| `src/layouts/Layout.astro` | SEO、字体、首屏主题、通栏画布、窄栏与页脚 |
| `src/pages/` | 首页内容编排与 404 页面 |
| `src/components/` | 个人信息、项目列表、社交链接与复制反馈、页脚、主题按钮、等高线画布 |
| `src/lib/` | 主题管理和 Canvas 等高线绘制 |
| `src/data/site.ts` | 站点信息、作品与社交链接 |
| `public/` | 头像、分享卡片、图标与 robots.txt |
