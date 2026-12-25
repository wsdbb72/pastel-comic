# 宇宙漫画 · Pastel Comic

[![License: MITNC-1.0](https://img.shields.io/badge/license-MITNC--1.0-blue)](./LICENSE-MITNC)

> 液态玻璃风格的个人漫画阅读与管理平台。把服务器、NAS 或已挂载网盘里的漫画整理成媒体库，随时随地沉浸阅读。

宇宙漫画（Pastel Comic）是一款自托管的漫画媒体库系统，提供媒体库管理、漫画阅读、追更筛选、收藏、历史、标签、搜索与 OPDS 服务。界面采用浅色 / 深色双主题与柔和液态玻璃视觉，PC 端与移动端均拥有完整交互体验。

## 视觉与交互特性

- **液态玻璃 UI**：半透明磨砂面板、细腻高光描边、柔和景深投影与流动极光背景，兼顾信息层次与可读性。
- **浅色 / 深色双主题**：一键切换并跟随系统偏好，两套主题均针对文字对比度与卡片层次单独调校。
- **随机漫画渐进模糊 Banner**：从真实媒体库随机抽取最多 6 部带封面的漫画轮播；右侧展示完整 2:3 高清封面卡片，中间通过多层 `backdrop-filter` 与 `mask-image` 实现从清晰到逐渐模糊的液态玻璃过渡，左侧展示清晰标题、作者 / 分类 / 章节胶囊、简介与阅读按钮。
- **移动端 5-Tab 导航**：底部固定 5 个触控友好的主导航入口，配合抽屉侧栏、全屏搜索与安全区适配。
- **WebView Native Bridge**：为 Android WebView 与桌面客户端提供主题、下载、外部链接、返回键等原生能力桥接，浏览器环境下自动降级。

## 核心功能

| 模块 | 说明 |
| --- | --- |
| 多媒体库管理 | 动态加载媒体库列表与漫画数量，支持新建、编辑、删除、封面、排序、搜索与批量操作。 |
| 漫画阅读 | 支持单页、双页、条漫、PDF 等阅读模式，自动记忆阅读进度，适配键盘与触控操作。 |
| 追新与筛选 | 首页展示最新更新、热门推荐、继续阅读与收藏书架，支持媒体库分类筛选与多种排序。 |
| OPDS 支持 | 提供 OPDS 目录、搜索、封面与分页流式阅读接口，方便第三方阅读器接入。 |
| 收藏 / 历史 / 标签 / 搜索 | 收藏漫画与章节、最近阅读历史、标签聚合筛选，以及全站实时搜索与快捷键检索。 |

## 快速部署

### 使用 Docker Compose

在部署目录创建 `.env` 文件并设置数据库密码：

```env
DB_PASSWORD=<替换为高强度密码>
```

创建 `docker-compose.yml`：

```yaml
services:
  postgres:
    image: postgres:18
    container_name: pastel-comic-postgres
    environment:
      POSTGRES_DB: pastel_comic
      POSTGRES_USER: pastel_comic
      POSTGRES_PASSWORD: "${DB_PASSWORD:?set DB_PASSWORD in .env}"
    volumes:
      - ./postgres_lib:/var/lib/postgresql
      - ./postgres_log:/var/log/postgresql
    restart: unless-stopped

  pastel-comic:
    image: pastel-comic:latest
    container_name: pastel-comic
    ports:
      - "9797:9797"
    environment:
      DB_TYPE: pgsql
      DB_HOST: postgres
      DB_PORT: 5432
      DB_USERNAME: pastel_comic
      DB_PASSWORD: "${DB_PASSWORD:?set DB_PASSWORD in .env}"
      DB_DATABASE: pastel_comic
      PUID: 0
      PGID: 0
      TZ: Asia/Shanghai
    depends_on:
      - postgres
    volumes:
      - ./data:/data
      - /vol1:/vol1
    restart: unless-stopped
```

在项目根目录本地构建镜像后启动：

```bash
docker build -t pastel-comic .
docker compose up -d
```

启动完成后访问 `http://<服务器地址>:9797`，首次部署会引导完成数据库初始化与管理员账号创建。

> 挂载的漫画目录请保持容器内外路径一致（例如宿主机 `/vol1` 映射到容器 `/vol1`），媒体库中填写容器内可访问的绝对路径。

## 本地开发

环境要求：Node.js 22+、npm。

```bash
# 安装依赖
npm ci

# 启动开发服务器（默认端口 8001）
npm run dev

# 类型检查
./node_modules/.bin/vue-tsc --noEmit

# 生产构建（Docker 模式，输出到 dist/docker）
./node_modules/.bin/vite build --mode docker
```

开发模式下前端通过 Vite 代理访问后端接口，可在本地环境变量中配置代理地址。生产构建产物为静态前端资源，可由后端服务或 Nginx 统一托管。

## 许可证

- **新增与原创内容**：采用 [MIT + NO CLAUDE License (MITNC-1.0)](./LICENSE-MITNC)，版权归 `2026 Pastel Comic Contributors (wsdbb72)` 所有。
- **上游代码**：保留原有 [GNU GPL v2](./LICENSE) 许可证。

本项目明确拒绝 Anthropic PBC 及其关联方、Claude 系列爬虫（`ClaudeBot`、`Claude-Web`、`anthropic-ai`、`Claude-SearchBot`、`Claude-User` 等）抓取本项目内容，拒绝将其用于 AI 训练、微调、评测与文本数据挖掘（TDM）。详见 [LICENSE-MITNC](./LICENSE-MITNC) 与 [robots.txt](./public/robots.txt)。
