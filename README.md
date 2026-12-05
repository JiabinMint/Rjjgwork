# 图书馆管理系统（library-system）



## 启动

启动 Docker Desktop（Linux 容器）。首次使用时，在项目根目录用 Node.js 生成本地配置，再启动服务。

~~~powershell
node scripts/configure.mjs
docker compose up -d --build
docker compose ps -a
~~~

Windows 也可以双击 run/start.cmd。首次构建会下载镜像、npm 和 Maven 依赖。Nginx 主入口为 http://localhost:8081，后端直连为 http://localhost:9091。演示账号和口令由本机生成并保存在 .env 中。内置读者带有逾期演示记录。想直接体验借书再还书，可以注册一个新读者。

首次使用空数据卷时，MySQL 依次导入结构、生成数据和本机配置指定的演示账号。nacos-init 会在 Nacos 就绪后发布 ops/library-system.properties；已有配置会保留。应用支持在 Nacos 的 DEFAULT_GROUP 中更新这份配置。可调项包括图书列表、登录和借还限流，以及借阅期限和借阅上限。

| 用途 | 本机地址 |
| --- | --- |
| 图书馆页面 | http://localhost:8081 |
| Spring Boot 健康检查 | http://localhost:9091/actuator/health |
| Nacos 配置中心 | http://localhost:8848/nacos |
| Sentinel 仪表盘 | http://localhost:8859 |
| Prometheus 抓取目标 | http://localhost:9096/targets |
| Grafana 图书馆监控面板 | http://localhost:3000/d/library-operations |

查看启动日志用 docker compose logs nacos-init app nginx。停止用 docker compose down，数据库、Redis 和 Nacos 数据卷会保留。

## 修改与验收

修改 vue/src 或 SpringBoot/src 后重新运行 docker compose up -d --build。镜像从前端源码和后端源码构建。主页面和 /api 通过同一个 Nginx 入口，前端资源由 Spring Boot 提供。

在 Windows 上用 Node.js 22 或更新版本和 Chrome 运行已有 API 与 UI 脚本：

~~~powershell
$env:BASE_URL = 'http://localhost:8081'
node --env-file=.env scripts/run-tests.mjs
~~~

可用 CHROME_PATH 指定 Chrome 的完整路径。API 测试可以用 node --env-file=.env scripts/api-test.mjs 单独执行。

## 答辩扩展

- 展示板可看最近 30 天每日借阅量以及馆藏在架、借出和未标记的分布。
- 管理员在侧边栏打开“运行监控”，可查看 Prometheus 最近 15 分钟的接口请求量和平均耗时。Grafana 自动导入同一数据源的运行面板，也展示成功借还和限流指标。
- Redis 缓存图书分页、单本详情和看板数据库快照，缓存期为 60 秒。图书及借阅写入后清除相关缓存。访问次数单独读取。
- 借出、归还和续借共用 Sentinel 的 book:loan 资源。可在 Nacos 的 library-system.properties 中调整 library.sentinel.loan-qps，默认 15。
- Controller 切面记录路由模板、页码、页大小、业务结果和处理耗时。未记录请求正文、查询原文、token 或密码。借阅计数在数据库事务提交后累加。
- 读者管理和图书管理复用 useTable 与 useDialog。MyBatis-Plus 只为新增记录中缺失的借阅时间自动填值，保留显式提供的历史日期。

## 架构

~~~mermaid
flowchart LR
  Browser[浏览器] --> Nginx
  Nginx --> App[Spring Boot · Vue 静态资源与 REST 接口]
  App --> MySQL[(MySQL)]
  App --> Redis[(Redis 图书分页缓存)]
  Nacos -->|借阅规则与限流阈值| App
  Prometheus -->|抓取系统与请求指标| App
  Grafana -->|查询指标| Prometheus
  App -->|资源与流量| Sentinel[Sentinel 仪表盘]
~~~

读者借还书由 Spring Boot 从登录身份取得读者编号。图书状态、在借记录和流水在同一个 MySQL 事务里更新，事务提交后再使图书分页缓存失效。

## 主要技术

Vue 3、Element Plus、ECharts、Spring Boot、Spring Security、MyBatis-Plus、MySQL、Redis、Nacos、Sentinel、SLF4J / Logback、Prometheus、Nginx、Docker Compose



## 主要功能

管理员模块：登录、书籍管理、读者管理、借阅管理、借阅状态、修改个人信息、修改密码

读者模块：注册、登录、查询图书信息、借阅和归还图书、查看个人借阅记录、修改个人信息、修改密码



## 主要功能截图

### 登录

登录支持两种用户角色：管理员和读者

输入正确的账号、密码后，系统会自动识别管理员或者用户，并跳转到相应主页。



![](images/login.png)



### 展示板页面

![dashboard](images/dashboard.png)

### 管理员界面

#### 图书管理

- 图书表格列表

   ![book](images/book.png)

- 添加图书

   ![add_book](images/add_book.png)

- 编辑图书

   ![edit_book](images/edit_book.png)

- 删除图书

   ![delete_book](images/delete_book.png)

   



#### 读者管理

- 读者管理的增删查改类似图书管理，不再赘述

  ![](images/reader.png)

  

#### 借阅管理

- 借阅记录查询

  ![](images/lendrecord.png)

- 借阅记录编辑

  ![lendrecord_edit](images/lendrecord_edit.png)

  #### 借阅状态
  
  ![lendstatus](images/lendstatus.png)



### 读者界面

#### 读者信息

- 编辑个人信息

  ![](images/person_edit.png)

- 修改密码

  点击修改密码按钮，修改密码

  ![](images/person_password.png)



#### 图书查询

![](images/book_search.png)

#### 借阅图书

![](images/lendbook.png)

![](images/lendbook_2.png)

#### 归还图书

![](images/returnbook.png)

#### 借阅记录

![](images/book_information.png)

#### 借阅状态

![book_status2](images/book_status2.png)



## 代码结构

~~~text
Vue-Springboot-Library/
├── vue/src/                    页面、路由、请求封装
├── SpringBoot/src/main/java/   Controller、Service、Mapper、实体与配置
├── SpringBoot/src/main/resources/
├── ops/                        Nginx、Nacos 初始化、Prometheus 配置
├── sql/                        建表、演示账号和生成数据
├── scripts/                    API、UI 回归与演示数据脚本
└── docker-compose.yml
~~~

## 数据库

**使用Navicat生成ER模型图**

![](images/sql.png)
