# Garden Godmother

自托管花园管理应用：计划种植、智能浇水、作物记录与多用户协作。

## 🛠 技术栈
- Frontend: Next.js 15 + TypeScript + Tailwind CSS
- Backend: Python 3.12 + FastAPI
- Database: SQLite（Docker volume 持久化）

## 🚀 启动指南 (How to Run)
1. 确保 Docker Desktop 已启动。
2. 在根目录执行：`docker compose up --build`
3. 等待容器启动完成...

## 🔗 服务地址 (Services)
- Frontend: http://localhost:3825
- Backend API: http://localhost:8825
- API 文档: http://localhost:8825/docs

## 🧪 测试账号
- Admin: admin / 123456
- User: user / 123456

## ✅ Verification
1. 打开 Frontend（http://localhost:3825），进入登录页。
2. 使用 `admin / 123456` 登录，确认能进入仪表盘。
3. 打开左侧导航，进入 Plants（植物库），确认能看到植物列表。
4. 进入 Tasks（任务）或 Calendar（日历），确认页面可正常打开。
5. 打开 API 文档（http://localhost:8825/docs），确认接口文档可访问。

---

## 🐳 Docker 镜像源配置 (Docker Registry Configuration)

### 推荐配置（基于实际项目验证）

#### 1. Docker 镜像源
本项目 Dockerfile 已使用 **DaoCloud 镜像**（国内拉取更稳定）：

```yaml
# docker-compose.yml
services:
  garden-api:
    build: ./garden-api

  garden-web:
    build: ./garden-web
```

镜像来源示例：
- `docker.m.daocloud.io/library/python:3.12-slim`
- `docker.m.daocloud.io/library/node:20-alpine`

#### 2. npm 依赖源
**使用淘宝镜像**（国内访问快）

在 `garden-web/Dockerfile` 中已配置：
```dockerfile
RUN npm config set registry https://registry.npmmirror.com && npm ci
```

#### 3. Python 依赖源
后端构建使用清华 PyPI 镜像：
```dockerfile
RUN pip install -i https://pypi.tuna.tsinghua.edu.cn/simple --trusted-host pypi.tuna.tsinghua.edu.cn --no-cache-dir -r requirements.txt
```

#### 4. 前端构建加速规范 (Fast Build with npm ci)

为了极致的构建速度和依赖一致性，**必须**遵循以下流程：

1.  **本地预处理**: 在提交代码前，**必须**在本地运行一次 `npm install`，确保 `garden-web/package-lock.json` 文件存在且是最新的。
2.  **锁文件提交**: **绝对严禁**在 `.gitignore` 中忽略锁文件。必须将锁文件提交至仓库，这是容器内高效构建的前提。
3.  **容器内安装**: 在 `Dockerfile` 中，必须使用 `npm ci` 代替 `npm install`。
    -   **优势**: `npm ci` 比 `npm install` 快 2-3 倍，且会根据锁文件进行 100% 确定性的安装，避免“本地能跑，容器报错”的灵异问题。
    -   **注意**: `npm ci` 要求工作目录必须存在 `package-lock.json`，否则会报错。

---

### 常用镜像推荐

| 技术栈 | 推荐镜像 | 说明 |
| :--- | :--- | :--- |
| Python | `python:3.12-slim` | FastAPI 后端 |
| Node.js | `node:20-alpine` | Next.js 前端构建与运行 |

### 配置示例

#### 前端 Dockerfile（多阶段构建）
```dockerfile
FROM docker.m.daocloud.io/library/node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm config set registry https://registry.npmmirror.com && npm ci
COPY . .
RUN npm run build
```

### 使用建议

1. ✅ **优先使用国内镜像加速**：DaoCloud + npm 淘宝源 + 清华 PyPI
2. ✅ **使用 Alpine / slim 版本**：镜像体积小，构建速度快
3. ✅ **配置 npm 淘宝源**：加速国内依赖下载
4. ✅ **多阶段构建**：减小最终镜像体积

### 常见问题

**Q: Docker 镜像拉取失败？**
A: 检查网络连接，确保 Docker Desktop 正常运行

**Q: npm install 很慢？**
A: 确保已配置淘宝镜像源：`npm config set registry https://registry.npmmirror.com`

**Q: pip install 很慢？**
A: 确保已使用清华源：`https://pypi.tuna.tsinghua.edu.cn/simple`

**Q: 是否需要配置 Docker Hub 镜像加速器？**
A: 通常不需要，项目已使用 DaoCloud 镜像前缀。如遇到问题再考虑配置 Docker Desktop 镜像加速

**Q: Docker端口冲突问题？**
A: 根据项目文件夹的名称进行设置，本项目 `GSB0825`：前端端口 `3825`，后端端口 `8825`
