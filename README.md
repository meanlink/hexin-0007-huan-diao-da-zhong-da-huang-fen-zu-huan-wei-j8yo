# 环调 · 大钟打簧分组换位

回声钟楼养护坊的 5 名值班员管理老城北塔钟架。测振仪导出的峰位原先单独记在各次维护表中。不同批次的响应难比较，临时安排可能把相近音簧放到相邻挂位，回装后的实际位置也缺乏随手可查的凭据。环调将音簧实测、邻位分组检查、主值审批和回装交接放进同一条业务记录。

## 一班工作

1. 08:45　值班员清点北塔铜梁二排架与 J1–J6，查看 `NT-0620` 当前在架图。
2. 09:05　打开 J1 测振条带，对照 377.2 Hz 主峰和 1920 ms 衰减。
3. 09:29　发起当前六支音簧的后台响应分组。
4. 09:37　核对 `NT-1125`，A1 与 A2 仍放着同频组的 J1、J2。
5. 09:40　在换位图送审复测试算，记下摆法与各簧最近两次实测，等全部搭配核完。
6. 09:42　审批被挡回，交换 A2 与 B3 的音簧，再送审试算并提交。
7. 09:55　主值审批通过，值班员复点挂位并写明现场备注。
8. 10:10　回装单显示 `NT-1125` 为在架记录，旧案保留为退档。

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

`backend/migrations` 保存有类型的资产、测振、布置关系与复测试算单。 `backend/clocktower` 分别实现登记、响应分组、复测试算和回装校验。前端页在 `frontend/pages`，导航应用在 `frontend/app.js`。前后端共用枚举为挂位和布置状态，两份定义分别位于 `backend/clocktower/enums.py` 和 `frontend/tower-codes.js`，数据库约束在 `backend/migrations/20_tower.sql`。角色和队列状态位于 `backend/infra/roles.py`、`frontend/session.js`、`frontend/http.js`。

## 计算口径

按音簧编号读取最新一条测振，逐列标准化三个频率峰和衰减时长。以正的成对平方欧氏距离中位数作高斯核的带宽平方，构造无自环相似图。取对称归一化 Laplacian 的前三个特征向量，按行归一化后使用固定种子 17 的 K-means 得三组。组号按主峰均值升序重排。展示标准化空间的轮廓系数，指纹来自排序后的最新输入向量和时间。少于六支，或不足三种不同响应，拒绝拟合。挂架只把横竖直接相邻判为邻位。

## 复测试算

换位案在「换位图」送审时，试算单会记下当时的摆法与每支音簧最近两次实测。每支音簧从这两条读数里各取一条，试遍所有搭配；每套搭配沿用上面的原算法重新分组，再查横竖邻位。试算只读计算，不写入 `resonance_runs`，因此不顶替在用分组。

- 缺复测：最近两次实测不足的音簧会被点名退单，补测后再送审。
- 分不成三组或出现同组邻位：试算判为未过关，并指出卡住的那套读数（每支取了哪条、哪些挂位同组相邻）。
- 全部搭配过关只是可以签字；负责人审定时再核对试算单与当前摆法和所用读数一致，摆法或读数有变则这张试算单不能签字。
- 试算逐套落库，进程中断后从剩余搭配续跑；同一摆法与同一批读数重复送审命中唯一约束，重试不会新增试算单。
- 试算排队或运行时，仍可改挂位、登记测振；签字时以当时的摆法与读数为准。

MIT License.
