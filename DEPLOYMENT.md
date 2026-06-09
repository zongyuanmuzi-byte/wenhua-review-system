# 贝尔格莱德中国文化中心文稿智能审校系统部署说明

本文档用于把当前项目部署成一个可公开访问的免费在线演示版本。

部署目标：

- 前端：Vercel 免费版
- 后端：Render 免费 Web Service
- 不使用数据库
- 不使用 Docker
- 不把任何 API Key 写进代码或提交到 GitHub

## 一、后端部署到 Render

### 1. 准备 GitHub 仓库

将项目提交到 GitHub。注意不要提交真实密钥文件：

- `.env`
- `backend/.env`
- `frontend/.env`

### 2. 创建 Render Web Service

在 Render 控制台中：

1. 选择 `New +`
2. 选择 `Web Service`
3. 连接 GitHub 仓库
4. 选择当前项目仓库

Render 配置：

- Root Directory: `backend`
- Runtime: `Python`
- Build Command: `pip install -r requirements.txt`
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`

### 3. Render 环境变量

在 Render 的 Environment 页面配置：

```text
ENABLE_LLM_REVIEW=true
DEEPSEEK_API_KEY=你的 DeepSeek API Key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
FRONTEND_ORIGINS=https://你的-vercel-前端地址.vercel.app
REVIEW_ACCESS_TOKEN=你自己设置的一段访问 token
```

说明：

- `DEEPSEEK_API_KEY` 不要写进代码。
- `FRONTEND_ORIGINS` 必须填写前端 Vercel 域名。
- 如果有多个前端来源，用英文逗号分隔。
- `REVIEW_ACCESS_TOKEN` 如果配置了，前端必须配置相同的 `VITE_REVIEW_ACCESS_TOKEN`。

### 4. 测试 Render 后端

部署完成后，访问：

```text
https://你的-render后端地址.onrender.com/api/health
```

正常返回：

```json
{
  "status": "ok",
  "service": "chinese-article-review-backend"
}
```

## 二、前端部署到 Vercel

### 1. 创建 Vercel 项目

在 Vercel 控制台中：

1. 选择 `Add New Project`
2. 导入 GitHub 仓库
3. Framework Preset 选择 `Vite`

当前前端在项目根目录，所以配置：

- Root Directory: 项目根目录
- Build Command: `npm run build`
- Output Directory: `dist`

### 2. Vercel 环境变量

在 Vercel 的 Environment Variables 中配置：

```text
VITE_API_BASE_URL=https://你的-render后端地址.onrender.com
VITE_REVIEW_ACCESS_TOKEN=与后端 REVIEW_ACCESS_TOKEN 保持一致
```

说明：

- `VITE_API_BASE_URL` 不要带 `/api`，代码会自动请求 `/api/review`、`/api/rewrite`。
- 如果后端没有配置 `REVIEW_ACCESS_TOKEN`，前端也可以不配置 `VITE_REVIEW_ACCESS_TOKEN`。

## 三、本地开发环境变量

前端本地示例：

```text
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_REVIEW_ACCESS_TOKEN=dev-review-token
```

后端本地示例：

```text
ENABLE_LLM_REVIEW=true
DEEPSEEK_API_KEY=your_deepseek_api_key_here
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
LLM_TIMEOUT_SECONDS=30
FRONTEND_ORIGINS=http://127.0.0.1:5174,http://localhost:5174
REVIEW_ACCESS_TOKEN=dev-review-token
```

真实密钥只放在本地 `.env` 或部署平台环境变量中。

## 四、本地验证

### 1. 启动后端

```powershell
cd C:\Users\宗元\Desktop\003wenhua\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

如果要模拟 Render 启动命令：

```powershell
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 2. 启动前端

```powershell
cd C:\Users\宗元\Desktop\003wenhua
npm run dev -- --host 127.0.0.1 --port 5174
```

访问：

```text
http://127.0.0.1:5174
```

### 3. 测试接口

健康检查：

```powershell
Invoke-WebRequest http://127.0.0.1:8000/api/health -UseBasicParsing
```

审校接口：

```powershell
$headers = @{ "Content-Type" = "application/json"; "X-Review-Access-Token" = "dev-review-token" }
$body = @{
  title = "测试"
  article_type = "通用文章"
  text = "本次活动隆重召开，吸引了约150余名高校高校学生参加。活动包括书法,茶艺。"
} | ConvertTo-Json -Depth 5
Invoke-WebRequest http://127.0.0.1:8000/api/review -Method POST -Headers $headers -Body $body -UseBasicParsing
```

如果后端没有配置 `REVIEW_ACCESS_TOKEN`，可以不传 `X-Review-Access-Token`。

## 五、部署后测试流程

1. 访问 Render 后端 `/api/health`。
2. 访问 Vercel 前端页面。
3. 使用登录账号 `admin/admin123` 登录。
4. 填入或粘贴一段测试文稿。
5. 点击“开始审校”。
6. 确认可以返回规则审校结果。
7. 如果 DeepSeek 环境变量正确，确认可以返回 `规则 + AI 审校` 结果。
8. 在浏览器控制台确认没有 CORS 报错。
9. 选择可自动修改的问题，点击“一键修改文章”。
10. 确认右侧可以显示修改后文章。

## 六、免费版限制

Render 免费 Web Service 闲置后可能会休眠。

第一次访问后端可能较慢，这是免费版正常现象。

如果要长期稳定使用，建议后续升级为 Render 付费实例，或迁移到 VPS。

## 七、安全注意事项

- 不要把 `DEEPSEEK_API_KEY` 写进代码。
- 不要提交真实 `.env`。
- Vercel 的 `VITE_REVIEW_ACCESS_TOKEN` 会打包进前端，只适合作为演示版的轻量访问门槛，不等同于真正的安全认证。
- 正式生产使用需要更完整的后端鉴权、限流和日志策略。
