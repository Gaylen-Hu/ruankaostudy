// 23 章系统课程目录（与 2705 架构师培训课程大纲对齐）
// 每个课节 either 指向底层 52 主题之一，或指向新增的专题/案例独立讲义（extra: true）

export const EXTRA_TOPICS = [
  // 导学与综合补强专题
  { id: "intro-guide", chapterId: 0, chapterName: "第一章 · 导学课", name: "系统架构设计师备考导学", objective: "搞清考试科目、分值、机考规则与高效备考节奏", kind: "guide", extra: true },
  { id: "arch-evolution", chapterId: 3, chapterName: "第十八章 · 软件架构演化和维护", name: "软件架构演化与维护", objective: "掌握架构演化时期、演化分类、面向对象演化、评估度量与维护过程", kind: "specialty", extra: true },
  { id: "middleware-tech", chapterId: 3, chapterName: "第十六章 · 质量属性与评估", name: "中间件技术专题", objective: "掌握消息/交易/对象/数据访问/应用服务器等中间件选型与定位", kind: "specialty", extra: true },
  { id: "agent-llm", chapterId: 13, chapterName: "新考点强化", name: "大模型与 AI Agent 架构", objective: "掌握 LLM、RAG、Prompt、Function Calling、MCP 与多 Agent 协同架构", kind: "specialty", extra: true },
  { id: "redis-mastery", chapterId: 9, chapterName: "新考点强化", name: "Redis 原理与高并发实战场景", objective: "掌握 Redis 数据结构、持久化、高可用集群及缓存穿透/击穿/雪崩与分布式锁", kind: "specialty", extra: true },
  { id: "hadoop-eco", chapterId: 13, chapterName: "新考点强化", name: "Hadoop 与大数据生态组件", objective: "掌握 HDFS、MapReduce、YARN、Hive、HBase、Spark、Kafka、Flink 分工与选型", kind: "specialty", extra: true },
  // 第二十二章 · 传统架构案例分析专题
  { id: "case-quality", chapterId: 3, chapterName: "第二十二章 · 传统架构案例专题", name: "质量属性案例专题", objective: "掌握质量属性分类、效用树、敏感点/权衡点与战术映射的案例答题套路", kind: "case", caseKeywords: ["质量属性", "效用树", "敏感点", "权衡点", "ATAM", "可用性", "性能", "可修改性"], extra: true },
  { id: "case-style", chapterId: 3, chapterName: "第二十二章 · 传统架构案例专题", name: "架构风格与层次架构案例", objective: "掌握从题干线索判定架构风格、分析优缺点与混合风格选型的案例解法", kind: "case", caseKeywords: ["架构风格", "管道", "过滤器", "黑板", "事件驱动", "分层", "C/S", "B/S", "MVC"], extra: true },
  { id: "case-se", chapterId: 2, chapterName: "第二十二章 · 传统架构案例专题", name: "软件工程案例专题", objective: "掌握需求分析、UML 建模、开发模型选型、测试与遗留系统改造案例", kind: "case", caseKeywords: ["需求", "UML", "用例", "类图", "敏捷", "测试", "遗留系统", "逆向工程", "软件工程"], extra: true },
  { id: "case-db", chapterId: 9, chapterName: "第二十二章 · 传统架构案例专题", name: "数据库系统案例专题", objective: "掌握主从复制、读写分离、分库分表、缓存一致性、NoSQL 与分布式事务案例", kind: "case", caseKeywords: ["数据库", "MySQL", "Redis", "缓存", "分库", "分表", "主从", "读写分离", "NoSQL", "事务", "索引"], extra: true },
  { id: "case-embedded", chapterId: 8, chapterName: "第二十二章 · 传统架构案例专题", name: "嵌入式系统案例专题", objective: "掌握 RTOS、实时调度、软硬件划分、总线接口与低功耗容错的嵌入式案例", kind: "case", caseKeywords: ["嵌入式", "实时", "RTOS", "中断", "DMA", "总线", "传感器", "单片机", "硬件"], extra: true },
  { id: "case-web", chapterId: 3, chapterName: "第二十二章 · 传统架构案例专题", name: "Web 应用开发案例专题", objective: "掌握前后端分离、CDN、负载均衡、会话保持、动静分离与高并发 Web 架构", kind: "case", caseKeywords: ["Web", "HTTP", "CDN", "负载均衡", "Nginx", "会话", "Session", "前后端", "高并发", "电商"], extra: true },
  // 第二十三章 · 现代架构案例分析专题
  { id: "case-infosys", chapterId: 1, chapterName: "第二十三章 · 现代架构案例专题", name: "信息系统架构案例", objective: "掌握企业信息系统集成（EAI）、数据集成、业务中台与数字化平台案例", kind: "case", caseKeywords: ["信息系统", "ERP", "OA", "政务", "EAI", "集成", "中台", "企业", "信息孤岛"], strongKeywords: ["信息系统", "电子政务", "EAI", "企业应用集成", "信息孤岛", "业务中台", "ERP"], extra: true },
  { id: "case-layered", chapterId: 3, chapterName: "第二十三章 · 现代架构案例专题", name: "层次式架构设计案例", objective: "掌握表示/业务/持久/数据四层职责、DDD 分层、ORM 与跨层解耦设计", kind: "case", caseKeywords: ["层次", "表现层", "业务层", "持久层", "DDD", "领域驱动", "ORM", "三层"], extra: true },
  { id: "case-comm", chapterId: 10, chapterName: "第二十三章 · 现代架构案例专题", name: "通信系统架构设计案例", objective: "掌握网络规划、高可用双活、物联网接入、协议选型与通信安全案例", kind: "case", caseKeywords: ["通信", "网络", "物联网", "IoT", "MQTT", "边缘", "协议", "网关", "5G"], extra: true },
  { id: "case-soa", chapterId: 3, chapterName: "第二十三章 · 现代架构案例专题", name: "面向服务与微服务架构案例", objective: "掌握 SOA/ESB、微服务拆分、服务注册发现、熔断限流降级与 API 网关案例", kind: "case", caseKeywords: ["SOA", "ESB", "微服务", "服务治理", "熔断", "限流", "网关", "RPC", "REST"], extra: true },
  { id: "case-cloudnative", chapterId: 13, chapterName: "第二十三章 · 现代架构案例专题", name: "云原生架构设计案例", objective: "掌握容器编排、K8s、Service Mesh、弹性伸缩、可观测性与 Serverless 案例", kind: "case", caseKeywords: ["云原生", "Kubernetes", "K8s", "容器", "Docker", "Sidecar", "Serverless", "Service Mesh", "Istio", "可观测性", "Prometheus", "弹性伸缩", "CI/CD", "DevOps"], strongKeywords: ["云原生", "Kubernetes", "K8s", "Serverless", "Service Mesh", "Istio", "Sidecar", "可观测性", "容器化"], extra: true },
  { id: "case-bigdata", chapterId: 13, chapterName: "第二十三章 · 现代架构案例专题", name: "大数据与 AI 架构设计案例", objective: "掌握 Lambda/Kappa 架构、Kafka 实时流处理、湖仓一体与 RAG 大模型案例", kind: "case", caseKeywords: ["大数据", "Kafka", "Spark", "Flink", "Lambda", "Kappa", "数据湖", "数仓", "RAG", "大模型", "AI"], extra: true },
  { id: "case-security", chapterId: 4, chapterName: "第二十三章 · 现代架构案例专题", name: "安全架构设计案例", objective: "掌握零信任、身份认证授权、数据加解密脱敏、纵深防御与等保合规案例", kind: "case", caseKeywords: ["安全", "零信任", "加密", "脱敏", "认证", "授权", "RBAC", "防火墙", "WAF", "审计", "等保"], extra: true },
];

export const COURSE_CATALOG = [
  {
    stage: "阶段一 · 导学与计算机基础（第 1–8 章）",
    desc: "零基础先打通硬件、操作系统、网络、嵌入式与信息系统地基",
    chapters: [
      { no: "第一章", title: "导学课", lessons: [{ id: "intro-guide", label: "系统架构设计师备考导学" }] },
      { no: "第二章", title: "计算机基础（选学）", lessons: [{ id: "computer-organization", label: "CPU、流水线、Cache、总线与校验码" }] },
      { no: "第三章", title: "操作系统基础", lessons: [{ id: "operating-system", label: "进程状态、前趋图、PV 同步互斥、死锁与线程" }, { id: "storage-io", label: "页式存储、快表、磁盘与文件系统" }] },
      { no: "第四章", title: "计算机网络基础", lessons: [{ id: "network-protocols", label: "网络互联模型与协议" }, { id: "address-routing", label: "IP 地址、子网划分与路由" }, { id: "network-design", label: "网络规划与设计" }, { id: "cloud-network", label: "5G、虚拟化、SDN 与云网络" }] },
      { no: "第五–六章", title: "嵌入式技术应用", lessons: [{ id: "embedded-basics", label: "微处理器体系结构、分类与多核" }, { id: "real-time-system", label: "实时系统与调度" }, { id: "embedded-interface", label: "接口与软硬件协同" }, { id: "embedded-development", label: "嵌入式操作系统与开发架构" }] },
      { no: "第七章", title: "系统配置与性能评价", lessons: [{ id: "system-performance", label: "性能指标、阿姆达尔定律与基准测试" }] },
      { no: "第八章", title: "信息系统基础知识", lessons: [{ id: "system-methods", label: "系统工程与生命周期" }, { id: "information-systems", label: "TPS、MIS、DSS、ES 与战略规划" }, { id: "enterprise-information", label: "OA、ERP、CRM、SCM 与企业集成" }, { id: "digital-transformation", label: "数字化转型与智能制造" }] },
    ],
  },
  {
    stage: "阶段二 · 数据库、安全与软件工程（第 9–14 章）",
    desc: "综合知识高频得分板块，也是下午案例题的常客",
    chapters: [
      { no: "第九章", title: "数据库设计", lessons: [{ id: "database-design", label: "三级模式两级映像、E-R 图与索引优化" }, { id: "relational-database", label: "关系代数、函数依赖、范式与事务并发" }, { id: "warehouse-analytics", label: "数仓、数据湖与 OLAP/OLTP" }, { id: "nosql-distributed-data", label: "NoSQL、分库分表与分布式事务" }, { id: "redis-mastery", label: "【强化】Redis 原理与高并发场景" }] },
      { no: "第十章", title: "信息安全技术", lessons: [{ id: "cryptography", label: "加密、摘要、数字签名与 PKI 证书" }, { id: "access-control", label: "访问控制模型（DAC/MAC/RBAC/ABAC）" }, { id: "security-defense", label: "网络抗攻击、防火墙与安全协议" }, { id: "security-governance", label: "安全保证体系、等保与应急响应" }] },
      { no: "第十一–十二章", title: "软件工程与扩展", lessons: [{ id: "software-process", label: "CMMI、开发模型、敏捷、净室与 CBSE" }, { id: "requirements", label: "需求获取、分析、验证与变更管理" }, { id: "testing-maintenance", label: "软件测试、维护、逆向工程与遗留系统" }] },
      { no: "第十三章", title: "面向对象设计", lessons: [{ id: "modeling-design", label: "面向对象概念、UML 图与 GoF 设计模式" }] },
      { no: "第十四章", title: "项目管理", lessons: [{ id: "scope-schedule", label: "WBS、关键路径与进度管理" }, { id: "cost-quality", label: "成本估算、挣值分析与质量管理" }, { id: "risk-communication", label: "风险、团队与沟通管理" }, { id: "configuration-change", label: "配置管理、基线与变更控制" }] },
    ],
  },
  {
    stage: "阶段三 · 系统架构核心与新技术（第 15–21 章）",
    desc: "架构师考试真正的主干：架构设计、质量评估、可靠性、演化与前沿技术",
    chapters: [
      { no: "第十五章", title: "系统架构设计", lessons: [{ id: "architecture-concepts", label: "架构概述、构件与 4+1 视图" }, { id: "styles-patterns", label: "系统架构风格与选型" }, { id: "service-distributed", label: "软件复用、SOA、微服务与分布式" }] },
      { no: "第十六章", title: "质量属性与架构评估", lessons: [{ id: "architecture-evaluation", label: "质量属性、场景、ABSD 与 SAAM/ATAM/CBAM" }, { id: "middleware-tech", label: "中间件技术专题" }] },
      { no: "第十七章", title: "软件可靠性", lessons: [{ id: "reliability-metrics", label: "可靠度、可用度、MTBF/MTTR 计算" }, { id: "fault-tolerance", label: "冗余、N 版本与容错设计" }, { id: "recovery-availability", label: "备份恢复、主备切换与灾备" }, { id: "reliability-analysis", label: "故障树与可靠性设计原则" }] },
      { no: "第十八章", title: "软件架构演化和维护", lessons: [{ id: "arch-evolution", label: "软件架构演化分类、度量与维护" }] },
      { no: "第十九章", title: "未来信息综合技术", lessons: [{ id: "ai-bigdata", label: "人工智能、大数据与机器人概述" }, { id: "cloud-native", label: "云计算、容器与云原生" }, { id: "iot-edge", label: "信息物理系统、物联网与边缘计算" }, { id: "blockchain-twin", label: "数字孪生与区块链技术" }, { id: "agent-llm", label: "【强化】大模型与 AI Agent 架构" }, { id: "hadoop-eco", label: "【强化】Hadoop 与大数据生态组件" }] },
      { no: "第二十章", title: "数学与经济管理", lessons: [{ id: "probability-statistics", label: "概率与统计" }, { id: "operations-research", label: "运筹、图论与排队" }, { id: "economic-analysis", label: "经济评价（NPV/回收期）" }, { id: "quantitative-decision", label: "定量决策与资源优化" }] },
      { no: "第二十一章", title: "知识产权与标准化", lessons: [{ id: "copyright", label: "著作权与软件保护" }, { id: "patent-trademark", label: "专利、商标与商业秘密" }, { id: "standards", label: "标准体系与代号" }, { id: "laws-compliance", label: "法规与合规" }] },
    ],
  },
  {
    stage: "阶段四 · 案例分析专题（第 22–23 章）",
    desc: "专门攻克下午案例分析：每课讲清高频题型、答题模板与真题拆解",
    chapters: [
      {
        no: "第二十二章", title: "传统架构案例分析专题",
        lessons: [
          { id: "case-quality", label: "质量属性案例考点讲解" },
          { id: "case-style", label: "架构风格和层次架构案例" },
          { id: "case-se", label: "软件工程案例考点讲解" },
          { id: "case-db", label: "数据库系统案例考点讲解" },
          { id: "case-embedded", label: "嵌入式案例考点讲解" },
          { id: "case-web", label: "Web 应用开发案例考点讲解" },
        ],
      },
      {
        no: "第二十三章", title: "现代架构案例分析专题",
        lessons: [
          { id: "case-infosys", label: "信息系统架构案例" },
          { id: "case-layered", label: "层次式架构设计案例" },
          { id: "case-comm", label: "通信系统架构设计案例" },
          { id: "case-soa", label: "面向服务与微服务架构案例" },
          { id: "case-cloudnative", label: "云原生架构设计案例" },
          { id: "case-bigdata", label: "大数据与 AI 架构设计案例" },
          { id: "case-security", label: "安全架构设计案例" },
        ],
      },
    ],
  },
];

export const CASE_TOPICS = EXTRA_TOPICS.filter((t) => t.kind === "case");

/** 根据题干关键词把案例真题归类到最匹配的案例专题。 */
export function classifyCase(item) {
  const text = `${item.title || ""} ${item.description || ""} ${(item.subQuestions || []).map((q) => `${q.prompt || ""} ${q.reference_answer || ""}`).join(" ")}`.toLowerCase();
  let best = CASE_TOPICS[0];
  let bestScore = -1;
  for (const topic of CASE_TOPICS) {
    let score = 0;
    for (const kw of topic.strongKeywords || []) {
      if (text.includes(kw.toLowerCase())) score += 5;
    }
    for (const kw of topic.caseKeywords || []) {
      if (text.includes(kw.toLowerCase())) score += kw.length >= 3 ? 2 : 1;
    }
    if (score > bestScore) { bestScore = score; best = topic; }
  }
  return best.id;
}
