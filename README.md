# 环调 · 大钟打簧分组换位

回声钟楼养护坊的 5 名值班员管理老城北塔钟架。测振仪导出的峰位原先单独记在各次维护表中。不同批次的响应难比较，临时安排可能把相近音簧放到相邻挂位，回装后的实际位置也缺乏随手可查的凭据。环调将音簧实测、邻位分组检查、主值审批和回装交接放进同一条业务记录。

## 一班工作

1. 08:45　值班员清点北塔铜梁二排架与 J1–J6，查看 `NT-0620` 当前在架图。
2. 09:05　打开 J1 测振条带，对照 377.2 Hz 主峰和 1920 ms 衰减。
3. 09:29　发起当前六支音簧的后台响应分组。
4. 09:37　核对 `NT-1125`，A1 与 A2 仍放着同频组的 J1、J2。
5. 09:42　审批被挡回，交换 A2 与 B3 的音簧，再提交。
6. 09:55　主值审批通过，值班员复点挂位并写明现场备注。
7. 10:10　回装单显示 `NT-1125` 为在架记录，旧案保留为退档。

| 角色 | 权限 | 演示账号 |
|---|---|---|
| viewer | 四个页面只读 | viewer@demo.test |
| operator | 登记测振、计算分组、创建和编辑布置、写回装记录 | operator@demo.test |
| admin | 上述操作和审定挂位 | admin@demo.test |

三账号密码均为 `Demo2026!`。发布新测振后，旧拟定和已审案都会被后续审批或回装校验挡回。测振可重算分组，再创建基于新指纹的换位案。业务只记录人工复点，现场安装步骤由养护坊执行。

## 启动和开发

```sh
cp .env.example .env
docker compose up -d --build --wait
docker compose exec -T backend python -m scripts.seed_demo
```

网页在 <http://127.0.0.1:18346>，API 文档在 <http://127.0.0.1:19346/docs>，数据库映射到本机 17846。五服务为 Nginx、FastAPI、Python worker、PostgreSQL 16、Redis 7。Python 使用 3.11 和 NumPy / scikit-learn 计算，浏览器使用原生 ES modules。改动前端后可用 `docker compose up -d --build frontend` 任务复验。后端开发后用 `docker compose up -d --build backend worker` 复验。改动宿主端口用 `FRONTEND_PORT`、`BACKEND_PORT`、`DB_PORT`，本地凭证设置见 `.env.example` 中 `DB_PASSWORD`、`JWT_SECRET`、`DEMO_PASSWORD` 和 `SEED_DEMO`。

`backend/migrations` 保存有类型的资产、测振和布置关系。 `backend/clocktower` 分别实现登记、响应分组和回装校验。前端页在 `frontend/pages`，导航应用在 `frontend/app.js`。前后端共用枚举为挂位和布置状态，两份定义分别位于 `backend/clocktower/enums.py` 和 `frontend/tower-codes.js`，数据库约束在 `backend/migrations/20_tower.sql`。角色和队列状态位于 `backend/infra/roles.py`、`frontend/session.js`、`frontend/http.js`。

## 计算口径

按音簧编号读取最新一条测振，逐列标准化三个频率峰和衰减时长。以正的成对平方欧氏距离中位数作高斯核的带宽平方，构造无自环相似图。取对称归一化 Laplacian 的前三个特征向量，按行归一化后使用固定种子 17 的 K-means 得三组。组号按主峰均值升序重排。展示标准化空间的轮廓系数，指纹来自排序后的最新输入向量和时间。少于六支，或不足三种不同响应，拒绝拟合。挂架只把横竖直接相邻判为邻位。

MIT License.
