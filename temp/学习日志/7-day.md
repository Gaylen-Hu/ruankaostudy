# 第 7 天：SQL、事务并发控制与 NoSQL 学习笔记

## 今日范围

资料：《基础录播课讲义汇编.md》第九章「数据库设计」。

- SQL 分类、查询顺序、聚合、分组、连接和子查询
- 事务 ACID 特性与并发异常
- S 锁、X 锁和三级封锁协议ff
- 事务隔离级别与封锁代价
- NoSQL 分类及 Redis、MongoDB、HBase、Neo4j
- Redis 五类基础数据结构与常见用途

## 一、SQL 语言：先分清命令负责什么

SQL 常按用途分为以下几类：

| 类别 | 用途 | 常见命令 |
| --- | --- | --- |
| DDL | 定义数据库对象 | `CREATE`、`ALTER`、`DROP`、`TRUNCATE` |
| DML | 插入、修改、删除数据 | `INSERT`、`UPDATE`、`DELETE` |
| DQL | 查询数据 | `SELECT` |
| TCL | 控制事务 | `COMMIT`、`ROLLBACK`、`SAVEPOINT` |
| DCL | 管理权限 | `GRANT`、`REVOKE` |

考试中容易混淆 `DELETE`、`TRUNCATE` 和 `DROP`：

- `DELETE FROM 表 WHERE 条件` 删除符合条件的行，属于 DML。
- `TRUNCATE TABLE 表` 快速清空表中的全部行，通常属于 DDL，具体事务行为由数据库决定。
- `DROP TABLE 表` 删除表对象，表结构和数据都不再保留。

更新和删除语句忘写 `WHERE` 会影响整张表。做 SQL 填空题时，先检查操作对象，再检查筛选条件。

## 二、SELECT 的书写顺序和逻辑执行顺序

常见查询写法：

```sql
SELECT 分组列, 聚合表达式
FROM 表
JOIN 另一张表 ON 连接条件
WHERE 行过滤条件
GROUP BY 分组列
HAVING 分组过滤条件
ORDER BY 排序列 ASC|DESC;
```

SQL 的书写顺序不等于逻辑处理顺序。理解下面的顺序能解释别名、聚合和筛选问题：

```text
FROM / JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY
```

数据库先确定数据来源并连接表，再用 WHERE 删除不合格的原始行；剩余行按 GROUP BY 分组，HAVING 筛选分组；SELECT 计算输出列，ORDER BY 最后排序。

### 1. WHERE 与 HAVING

`WHERE` 过滤分组前的行，不能直接拿聚合结果做条件；`HAVING` 过滤分组后的组，可以使用聚合函数。

例：查询平均成绩超过 80 分的班级：

```sql
SELECT s.class_id, AVG(sc.score) AS avg_score
FROM student AS s
JOIN score AS sc ON sc.student_id = s.student_id
GROUP BY s.class_id
HAVING AVG(sc.score) > 80;
```

若只统计及格成绩，应先在 WHERE 中过滤单行：

```sql
SELECT s.class_id, AVG(sc.score) AS avg_score
FROM student AS s
JOIN score AS sc ON sc.student_id = s.student_id
WHERE sc.score >= 60
GROUP BY s.class_id;
```

这两个查询含义不同。第一个计算全部成绩的平均值，再选平均分超过 80 的班级；第二个先丢掉不及格记录，再计算剩余记录的平均值。

### 2. GROUP BY 与聚合函数

常见聚合函数：

| 函数 | 作用 | NULL 处理 |
| --- | --- | --- |
| `COUNT(*)` | 统计行数 | 行存在就计数 |
| `COUNT(列)` | 统计该列的非空值数量 | 忽略 NULL |
| `SUM(列)` | 求和 | 忽略 NULL |
| `AVG(列)` | 求平均值 | 忽略 NULL，不把 NULL 当 0 |
| `MAX(列)`、`MIN(列)` | 最大值、最小值 | 忽略 NULL |

使用 GROUP BY 后，SELECT 中的普通列应出现在 GROUP BY 中，其余输出应由聚合函数产生。

正确例子：

```sql
SELECT course_id, AVG(score) AS avg_score,
       MAX(score) - MIN(score) AS score_gap
FROM score
GROUP BY course_id;
```

错误思路是同时输出 `student_id`，却只按 `course_id` 分组。一个课程组内有多个学生，数据库无法确定该显示哪个学生号。部分数据库在宽松模式下可能随意取值，但结果不可靠。

### 3. ORDER BY、DISTINCT、LIKE 与 NULL

`ORDER BY 列 ASC` 升序排列，ASC 可省略；`DESC` 表示降序。多列排序按书写顺序决定优先级：

```sql
ORDER BY class_id ASC, score DESC
```

`DISTINCT` 删除查询结果中的重复行：

```sql
SELECT DISTINCT class_id FROM student;
```

`LIKE` 中 `%` 匹配任意长度字符串，`_` 只匹配一个字符。查询姓「张」的学生可写：

```sql
WHERE name LIKE '张%'
```

NULL 表示未知或缺失，不能用 `= NULL` 判断。应使用：

```sql
WHERE phone IS NULL
WHERE phone IS NOT NULL
```

## 三、连接查询：决定保留哪些没有匹配的行

假设有两张表：

```text
student(student_id, name, class_id)
score(student_id, course_id, score)
```

### 1. 内连接与外连接

| 连接类型 | 返回哪些记录 |
| --- | --- |
| `INNER JOIN` | 只返回两边连接条件匹配的记录 |
| `LEFT JOIN` | 保留左表全部记录，右表无匹配时补 NULL |
| `RIGHT JOIN` | 保留右表全部记录，左表无匹配时补 NULL |
| `FULL OUTER JOIN` | 两边记录都保留，无匹配的一侧补 NULL |

查询有成绩记录的学生：

```sql
SELECT s.student_id, s.name, sc.course_id, sc.score
FROM student AS s
INNER JOIN score AS sc ON sc.student_id = s.student_id;
```

查询全部学生，包括还没有成绩的学生：

```sql
SELECT s.student_id, s.name, sc.course_id, sc.score
FROM student AS s
LEFT JOIN score AS sc ON sc.student_id = s.student_id;
```

### 2. LEFT JOIN 的筛选陷阱

下面的语句虽然写了 LEFT JOIN，但 WHERE 会把右表为 NULL 的行过滤掉，效果接近内连接：

```sql
SELECT s.student_id, s.name, sc.score
FROM student AS s
LEFT JOIN score AS sc ON sc.student_id = s.student_id
WHERE sc.score >= 60;
```

若要求保留没有成绩的学生，同时只连接及格成绩，应把右表条件放进 ON：

```sql
SELECT s.student_id, s.name, sc.score
FROM student AS s
LEFT JOIN score AS sc
  ON sc.student_id = s.student_id
 AND sc.score >= 60;
```

### 3. 自然连接

自然连接会自动拿两张表中所有同名列作为等值连接条件，并在结果中只保留一份同名连接列。它写起来短，却容易因新增同名字段而改变语义。考试要记住「自然连接去掉重复的同名连接列」；实际开发中通常明确写出 `JOIN ... ON ...` 更安全。

## 四、子查询：先求出一个结果，再交给外层查询

### 1. 标量子查询

标量子查询只能返回一个值。查询成绩高于全体平均分的记录：

```sql
SELECT student_id, course_id, score
FROM score
WHERE score > (SELECT AVG(score) FROM score);
```

### 2. IN 子查询

IN 适合判断某个值是否属于子查询结果集合：

```sql
SELECT student_id, name
FROM student
WHERE student_id IN (
    SELECT student_id
    FROM score
    WHERE score = 100
);
```

### 3. EXISTS 子查询

EXISTS 只判断子查询是否至少返回一行，常与关联子查询一起使用：

```sql
SELECT s.student_id, s.name
FROM student AS s
WHERE EXISTS (
    SELECT 1
    FROM score AS sc
    WHERE sc.student_id = s.student_id
      AND sc.score < 60
);
```

它查询至少有一门课程不及格的学生。`SELECT 1` 只是表达「只关心行是否存在」，不要求真的返回数字 1 给外层。

## 五、事务 ACID：四个字母分别保护什么

事务是一组逻辑上不可分割的数据库操作。转账时，账户 A 扣款和账户 B 入账应放在同一事务中。

| 特性 | 含义 | 转账例子 |
| --- | --- | --- |
| 原子性 Atomicity | 要么全部成功，要么全部回滚 | 不能只扣 A 而不给 B 加钱 |
| 一致性 Consistency | 事务执行前后都满足完整性约束和业务规则 | 总金额、余额约束仍成立 |
| 隔离性 Isolation | 并发事务的中间状态按隔离规则互相隔离 | 其他事务不应读到未提交扣款 |
| 持久性 Durability | 提交后的结果在故障恢复后仍保留 | 提交成功后重启数据库，转账记录仍在 |

`COMMIT` 提交事务，`ROLLBACK` 撤销尚未提交的修改，`SAVEPOINT` 建立事务内回滚点。不同数据库对 DDL、自动提交和事务边界的处理存在差异，做题按题干设定判断。

一致性是最终目标，原子性、隔离性和持久性为它提供机制支持。隔离性也不是所有中间修改在任意隔离级别下都绝对不可见；可见范围由数据库的隔离级别和并发控制实现决定。

## 六、并发异常：先画两个事务的时间线

### 1. 丢失更新

两个事务先后读到同一个旧值，各自计算后写回，后写入的值覆盖先写入的结果。

```text
初始余额 A = 100
T1 读 A = 100
T2 读 A = 100
T1 写 A = 90
T2 写 A = 120   ← T1 的扣款结果丢失
```

### 2. 脏读

一个事务读取了另一个事务尚未提交的数据，后者随后回滚。

```text
T1 写 A = 90，尚未提交
T2 读 A = 90
T1 回滚，A 恢复为 100
```

T2 读到的 90 从未成为有效提交数据，因此是脏数据。

### 3. 不可重复读

同一事务两次读取同一行，中间有其他事务提交了修改或删除，两次结果不同。

```text
T1 第一次读 A = 100
T2 把 A 改成 90 并提交
T1 第二次读 A = 90
```

### 4. 幻读

同一事务两次按相同范围条件查询，中间有其他事务插入或删除符合条件的行，第二次看到的行集合发生变化。例如第一次查到 10 个「分数大于 80」的学生，第二次变成 11 个。

不可重复读通常关注同一行内容被改动；幻读关注符合范围条件的行数或行集合改变。

## 七、S 锁、X 锁与锁兼容性

S 锁是共享锁或读锁。多个事务可以同时持有同一数据对象的 S 锁，因为它们都只读。

X 锁是排他锁或写锁。一个事务持有 X 锁时，其他事务不能再对该对象取得 S 锁或 X 锁。

| 已持有的锁 | 再申请 S 锁 | 再申请 X 锁 |
| --- | --- | --- |
| 无锁 | 允许 | 允许 |
| S 锁 | 允许 | 不允许 |
| X 锁 | 不允许 | 不允许 |

锁兼容矩阵要站在「不同事务访问同一对象」的角度判断。同一事务内部的锁升级由数据库规则处理，考试通常不展开。

## 八、三级封锁协议

三级封锁协议是软考教材中的并发控制规则，不要和 SQL 标准的四种事务隔离级别混成一套名称。

| 协议 | 写操作规则 | 读操作规则 | 可解决的问题 |
| --- | --- | --- | --- |
| 一级封锁协议 | 写前加 X 锁，事务结束才释放 | 未规定必须加 S 锁 | 丢失更新 |
| 二级封锁协议 | 继承一级协议 | 读前加 S 锁，读完立即释放 | 丢失更新、脏读 |
| 三级封锁协议 | 继承一级协议 | 读前加 S 锁，事务结束才释放 | 丢失更新、脏读、不可重复读 |

二级协议中，事务第一次读完就释放 S 锁。其他事务可以在它第二次读取前取得 X 锁并修改数据，因此仍可能不可重复读。

三级协议将 S 锁保持至事务结束。其他事务无法在两次读取之间改写该数据，所以能避免不可重复读。教材中的三级协议未必自动阻止范围幻读；要稳定范围结果，还需要范围锁、谓词锁或可串行化机制。

### 1. 为什么不把所有事务都锁到最后

锁持有时间越长，其他事务等待越久，并发度和吞吐量会下降。多个事务以不同顺序申请锁，还可能死锁：T1 持有 A 等 B，T2 持有 B 等 A。

数据库会在正确性和性能之间选择隔离级别，也会使用 MVCC（多版本并发控制）让读操作读取合适的数据版本，减少读写互相阻塞。

### 2. 常见事务隔离级别

| SQL 隔离级别 | 脏读 | 不可重复读 | 幻读 |
| --- | --- | --- | --- |
| READ UNCOMMITTED | 可能 | 可能 | 可能 |
| READ COMMITTED | 避免 | 可能 | 可能 |
| REPEATABLE READ | 避免 | 避免 | 标准定义下仍可能 |
| SERIALIZABLE | 避免 | 避免 | 避免 |

实际数据库可能通过 MVCC、间隙锁等机制提供比标准表更强的行为。软考题若没有指定产品，按标准含义作答。

## 九、NoSQL：按数据模型和访问方式选数据库

NoSQL 常解释为「Not Only SQL」。它涵盖多种非关系数据模型，常用于海量数据、灵活结构、低延迟或水平扩展场景。

| 类型 | 代表产品 | 数据模型 | 适合场景 |
| --- | --- | --- | --- |
| 键值型 | Redis | Key 对应 Value | 缓存、计数器、会话、排行榜辅助数据 |
| 文档型 | MongoDB | JSON/BSON 风格文档 | 字段变化频繁的内容、商品、Web 数据 |
| 宽列型 | HBase | 行键、列族、稀疏列 | 海量时序数据、日志、按行键范围扫描 |
| 图数据库 | Neo4j | 节点、边、属性 | 社交关系、知识图谱、路径查询、推荐 |

HBase 常被教材写成「列式数据库」，更准确的叫法是宽列存储。它按行键组织数据，列归入列族，适合分布式海量数据，并不等同于分析型数据库的纯列式文件存储。

「NoSQL 不保证 ACID」也不能理解成所有产品完全没有事务能力。现代 MongoDB 支持事务，Redis 单命令具有原子性，许多系统会在一定范围内提供一致性机制。区别在于它们常主动放宽关系模型、跨记录事务或强一致约束，以换取扩展能力和特定访问性能。

选型时先看访问模式：精确按键读取选键值型；一条业务记录含嵌套、可变字段可考虑文档型；按行键处理海量稀疏数据可考虑 HBase；频繁计算多跳关系和最短路径可考虑图数据库。

## 十、Redis 五类基础数据结构

Redis 把数据主要存放在内存中，读写延迟低。它常作为缓存、共享状态或实时数据结构服务，不应因为速度快就无条件替代关系数据库。

| 类型 | 结构 | 常见命令 | 典型用途 |
| --- | --- | --- | --- |
| String | 字符串、整数或二进制值 | `SET`、`GET`、`INCR` | 缓存对象、计数器、验证码、幂等标记 |
| Hash | 一个键下保存多个字段和值 | `HSET`、`HGET`、`HGETALL` | 用户资料、商品属性、对象字段 |
| List | 有序可重复列表 | `LPUSH`、`RPUSH`、`LPOP`、`RPOP` | 简单队列、时间线；可靠消息更适合 Stream 或消息队列 |
| Set | 无序且成员唯一的集合 | `SADD`、`SREM`、`SINTER` | 去重、标签、共同好友、集合运算 |
| ZSet | 成员唯一，按 score 排序 | `ZADD`、`ZRANGE`、`ZRANK` | 排行榜、按权重排序、延迟任务索引 |

### 1. Redis 缓存的基本读流程

常见 Cache-Aside 读流程：

1. 应用先读 Redis。
2. 命中则直接返回。
3. 未命中时查询数据库。
4. 将结果写入 Redis，并设置合理过期时间。

数据更新常采用「先更新数据库，再删除缓存」。删除失败时要通过重试、消息队列或订阅数据库变更日志补偿，避免数据库与缓存长期不一致。

### 2. Redis 持久化与分布式锁初识

RDB 按时间点生成数据快照，文件紧凑、恢复较快，但两次快照之间的数据可能丢失。AOF 追加记录写命令，可按策略刷盘，数据丢失窗口通常更小，日志体积和写入开销更高。两者可以配合使用。

使用 Redis 实现分布式锁时，常用带过期时间的原子写入：

```text
SET lock_key unique_token NX EX 30
```

释放锁时要先核对 token，再原子删除，防止误删其他客户端后来取得的锁。仅调用 `SETNX` 而不设置过期时间，客户端崩溃后可能留下永久锁。

## 十一、十分钟自测

1. WHERE 和 HAVING 分别在分组前还是分组后过滤？
2. `COUNT(*)` 与 `COUNT(phone)` 在 phone 含 NULL 时有何区别？
3. 查询全部学生并保留没有成绩的学生，应使用 INNER JOIN 还是 LEFT JOIN？
4. LEFT JOIN 后在 WHERE 中限制右表字段，为什么可能丢掉没有匹配的左表记录？
5. SQL 中判断空值应写 `= NULL` 还是 `IS NULL`？
6. ACID 中「提交后故障重启仍能恢复结果」属于哪项？
7. T1 读取 T2 未提交的数据，T2 随后回滚，这是什么异常？
8. 哪种锁允许多个事务同时持有？
9. 二级封锁协议能避免哪些并发问题？为什么仍可能不可重复读？
10. 三级封锁协议与 SERIALIZABLE 是同一套分级名称吗？
11. 社交关系的多跳路径查询适合哪类数据库？
12. Redis 中适合排行榜的数据类型是什么？
13. Redis Set 和 List 的主要区别是什么？
14. 使用 Redis 锁时，为什么要设置唯一 token 和过期时间？

答案：

1. WHERE 在分组前过滤行，HAVING 在分组后过滤组。
2. `COUNT(*)` 统计所有行；`COUNT(phone)` 只统计 phone 非 NULL 的行。
3. LEFT JOIN。
4. 无匹配时右表字段为 NULL，WHERE 条件判断不成立，这些记录会被过滤。
5. `IS NULL`。
6. 持久性。
7. 脏读。
8. S 锁；多个事务可以同时读同一对象。
9. 避免丢失更新和脏读。S 锁在读完后立即释放，其他事务可在再次读取前修改数据。
10. 不是。前者是教材中的封锁规则，后者属于 SQL 事务隔离级别。
11. 图数据库，如 Neo4j。
12. ZSet。
13. Set 无序且成员唯一；List 有顺序，允许重复成员。
14. token 防止误删他人的锁，过期时间防止客户端故障后锁永远不释放。

## 考前速记

**WHERE 先筛行，GROUP BY 再分组，HAVING 后筛组；内连接只留匹配，左连接保留左边；原子性管全做或全不做，隔离性管并发，持久性管提交结果；S 锁可共享，X 锁排斥读写；一级防丢失更新，二级再防脏读，三级再防不可重复读；Redis 是键值型，MongoDB 是文档型，HBase 是宽列型，Neo4j 是图数据库。**