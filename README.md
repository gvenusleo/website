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

- `src/components/TopoBanner.astro`：顶部极简地形等高线纹理画布外壳
- `src/components/ThemeToggle.astro`：明暗主题切换按钮
- `src/lib/topo.ts`：2D 噪声、Marching Squares 与自适应帧率 Canvas 控制器
- `src/lib/theme.ts`：主题状态读写、View Transitions 与系统偏好同步
- `src/data/site.ts`：个人简介、作品列表与社交链接单一数据源
- `src/layouts/Layout.astro`：页面骨架、SEO Meta、非阻塞在线衬线字体与主题防闪烁脚本
- `src/pages/index.astro`：首页视图与邮箱一键复制交互
- `src/pages/404.astro`：自定义 404 页面
- `src/styles/global.css`：全站思源衬线排版与浅/深色语义 Token
- `public/`：头像、OG 分享卡片、图标与 `robots.txt`
