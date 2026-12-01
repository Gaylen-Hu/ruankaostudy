# 部署说明

## 本地 Docker（已配置好）
```powershell
docker compose up -d --build   # 启动 / 更新（代码修改后重新执行即可）
docker compose ps              # 查看状态
docker compose logs -f app     # 查看后端日志
docker compose down            # 停止（数据保留在 ruankao_mysql-data 卷中）
```
- 网站：http://localhost:8787
- MySQL：127.0.0.1:3306，用户 root，密码见 `.env` 的 `DB_PASSWORD`，库名 `ruankao`（可用 Navicat 连接）
- 首次启动自动建库建表（`server/schema.sql`）

## 本地开发（前端热更新）
```powershell
docker compose up -d mysql     # 只启动数据库
npm run server                 # 后端 :8787
npm run dev                    # 前端 :5188，/api 自动代理到后端
```

## 部署到服务器
1. 服务器安装 Docker，上传项目（不含 node_modules、dist）
2. 新建 `.env`：设置强密码 `DB_PASSWORD`、随机 `JWT_SECRET`（`openssl rand -base64 48`）
3. 删除 `docker-compose.yml` 中 mysql 的 `ports`（不对外暴露数据库）
4. `docker compose up -d --build`
5. 用 Nginx 反向代理 8787 端口并配置 HTTPS（登录凭证需要 HTTPS 保护）

## 备份数据库
```powershell
docker compose exec mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" ruankao' > backup.sql
```
