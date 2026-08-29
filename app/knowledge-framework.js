export const knowledgeFramework = [
  {
    id: 1, name: "系统工程与信息系统基础", focus: "先理解系统，再理解信息化如何落地", priority: "基础",
    topics: [
      { id: "system-methods", name: "系统工程方法", objective: "掌握生命周期、系统方法与系统建模", keywords: ["系统工程", "生命周期", "系统方法", "霍尔", "切克兰", "系统建模"] },
      { id: "information-systems", name: "信息系统与规划", objective: "区分信息系统类型与战略规划方法", keywords: ["信息系统", "战略规划", "DSS", "专家系统", "信息资源规划", "业务流程"] },
      { id: "enterprise-information", name: "企业信息化", objective: "串联 ERP、CRM、SCM、BI 与企业集成", keywords: ["企业信息化", "ERP", "CRM", "SCM", "商业智能", "企业应用集成", "电子商务", "电子政务"] },
      { id: "digital-transformation", name: "数字化转型", objective: "理解数字化、智能制造与业务创新", keywords: ["数字化转型", "智能制造", "数字政府", "数字经济", "产业互联网"] },
    ],
  },
  {
    id: 2, name: "软件工程", focus: "把需求、设计、开发、测试和维护连成一条线", priority: "重点",
    topics: [
      { id: "software-process", name: "过程与开发方法", objective: "识别过程模型、敏捷与构件化方法", keywords: ["软件过程", "瀑布", "原型", "螺旋", "RUP", "敏捷", "Scrum", "构件", "CBSE", "净室"] },
      { id: "requirements", name: "需求工程", objective: "掌握获取、分析、验证、跟踪和变更", keywords: ["需求工程", "需求获取", "需求分析", "需求验证", "需求跟踪", "需求变更", "需求管理"] },
      { id: "modeling-design", name: "建模与软件设计", objective: "掌握 UML、设计原则和设计模式", keywords: ["UML", "用例图", "类图", "状态图", "活动图", "顺序图", "设计模式", "面向对象", "系统设计"] },
      { id: "testing-maintenance", name: "测试、维护与演化", objective: "区分测试方法、维护类型与遗留系统策略", keywords: ["软件测试", "白盒", "黑盒", "测试覆盖", "软件维护", "逆向工程", "重构", "遗留系统", "软件演化"] },
    ],
  },
  {
    id: 3, name: "软件架构设计", focus: "考试主干：从描述、设计到评估与演化", priority: "核心",
    topics: [
      { id: "architecture-concepts", name: "架构概念与视图", objective: "理解架构定义、构件、连接件与 4+1 视图", keywords: ["软件架构", "体系结构", "构件", "连接件", "4+1", "逻辑视图", "开发视图", "进程视图", "物理视图"] },
      { id: "styles-patterns", name: "架构风格与模式", objective: "建立风格特征、适用场景和质量属性映射", keywords: ["架构风格", "管道", "过滤器", "仓库", "黑板", "解释器", "事件驱动", "隐式调用", "分层架构", "MVC"] },
      { id: "service-distributed", name: "服务化与分布式架构", objective: "掌握 SOA、微服务、消息与分布式设计", keywords: ["SOA", "面向服务", "微服务", "ESB", "Web Service", "分布式系统", "消息队列", "服务治理", "领域驱动"] },
      { id: "architecture-evaluation", name: "架构开发与评估", objective: "掌握 ABSD、质量场景、SAAM 和 ATAM", keywords: ["ABSD", "架构评估", "质量属性", "质量场景", "SAAM", "ATAM", "敏感点", "权衡点", "效用树", "架构复审"] },
    ],
  },
  {
    id: 4, name: "信息安全技术", focus: "从密码机制到纵深防御与安全治理", priority: "重点",
    topics: [
      { id: "cryptography", name: "密码与认证", objective: "掌握加密、摘要、签名、证书和身份认证", keywords: ["密码", "加密", "对称", "非对称", "哈希", "数字签名", "数字证书", "PKI", "认证"] },
      { id: "access-control", name: "访问控制", objective: "区分授权模型、权限原则与审计", keywords: ["访问控制", "授权", "权限", "RBAC", "ABAC", "最小权限", "安全审计", "身份管理"] },
      { id: "security-defense", name: "网络与应用防护", objective: "理解防火墙、入侵检测、攻击与防护", keywords: ["防火墙", "入侵检测", "IDS", "IPS", "WAF", "攻击", "漏洞", "恶意代码", "安全协议", "网闸"] },
      { id: "security-governance", name: "安全体系与治理", objective: "掌握安全架构、等级保护、风险和应急", keywords: ["安全架构", "纵深防御", "等级保护", "安全风险", "安全策略", "灾难恢复", "应急响应", "安全管理"] },
    ],
  },
  {
    id: 5, name: "系统可靠性", focus: "会计算，更要会设计故障后的系统行为", priority: "核心",
    topics: [
      { id: "reliability-metrics", name: "指标与模型", objective: "掌握可靠度、可用度、MTBF 和 MTTR", keywords: ["可靠度", "可靠性", "可用性", "MTBF", "MTTR", "失效率", "串联系统", "并联系统"] },
      { id: "fault-tolerance", name: "冗余与容错", objective: "理解冗余、表决、容错和故障隔离", keywords: ["冗余", "容错", "表决", "故障检测", "故障隔离", "N模", "双机", "热备"] },
      { id: "recovery-availability", name: "恢复与高可用", objective: "掌握备份、恢复、切换和灾备指标", keywords: ["故障恢复", "备份", "恢复", "高可用", "主备切换", "容灾", "RPO", "RTO"] },
      { id: "reliability-analysis", name: "可靠性分析与设计", objective: "掌握故障树、可靠性预测与设计原则", keywords: ["故障树", "可靠性分析", "可靠性设计", "失效模式", "FMEA", "可靠性预测"] },
    ],
  },
  {
    id: 6, name: "项目管理", focus: "用范围、时间、成本、质量和风险约束项目", priority: "基础",
    topics: [
      { id: "scope-schedule", name: "范围与进度", objective: "掌握 WBS、网络计划、关键路径与挣值基础", keywords: ["项目范围", "WBS", "进度", "关键路径", "网络计划", "活动", "工期"] },
      { id: "cost-quality", name: "成本与质量", objective: "掌握估算、预算、挣值和质量管理", keywords: ["项目成本", "成本估算", "挣值", "PV", "EV", "AC", "质量管理", "质量保证"] },
      { id: "risk-communication", name: "风险、团队与沟通", objective: "识别风险并选择响应策略", keywords: ["项目风险", "风险识别", "风险应对", "沟通管理", "团队管理", "干系人"] },
      { id: "configuration-change", name: "配置与变更", objective: "掌握配置项、基线、版本和变更控制", keywords: ["配置管理", "配置项", "基线", "版本控制", "变更控制", "变更管理"] },
    ],
  },
  {
    id: 7, name: "计算机系统基础", focus: "理解硬件和操作系统如何支撑软件运行", priority: "基础",
    topics: [
      { id: "computer-organization", name: "计算机组成", objective: "掌握 CPU、存储体系、总线和指令系统", keywords: ["CPU", "处理器", "指令", "流水线", "Cache", "存储器", "总线", "寄存器", "计算机组成"] },
      { id: "operating-system", name: "操作系统与并发", objective: "掌握进程、线程、同步、调度和死锁", keywords: ["操作系统", "进程", "线程", "信号量", "PV操作", "调度", "死锁", "并发"] },
      { id: "storage-io", name: "存储、文件与 I/O", objective: "理解分页、文件系统、磁盘和缓冲", keywords: ["分页", "虚拟存储", "页表", "文件系统", "索引节点", "磁盘", "I/O", "缓冲"] },
      { id: "system-performance", name: "性能与评价", objective: "掌握性能指标、计算方法与系统优化", keywords: ["性能评价", "性能指标", "MIPS", "响应时间", "吞吐量", "基准测试", "性能计算"] },
    ],
  },
  {
    id: 8, name: "嵌入式系统", focus: "围绕实时约束理解软硬件协同设计", priority: "专题",
    topics: [
      { id: "embedded-basics", name: "嵌入式基础", objective: "理解嵌入式系统特征、处理器与存储", keywords: ["嵌入式系统", "嵌入式处理器", "单片机", "DSP", "SoC"] },
      { id: "real-time-system", name: "实时系统", objective: "区分硬实时、软实时和实时调度", keywords: ["实时系统", "硬实时", "软实时", "实时调度", "截止期", "优先级反转"] },
      { id: "embedded-interface", name: "接口与软硬件协同", objective: "掌握常见接口、驱动与硬件抽象", keywords: ["设备驱动", "硬件抽象", "中断", "DMA", "UART", "SPI", "I2C", "嵌入式接口"] },
      { id: "embedded-development", name: "嵌入式开发与架构", objective: "理解开发流程、调试和嵌入式软件架构", keywords: ["嵌入式软件", "交叉编译", "嵌入式开发", "实时操作系统", "RTOS", "嵌入式架构"] },
    ],
  },
  {
    id: 9, name: "数据库系统", focus: "从关系模型延伸到大数据与分布式数据", priority: "重点",
    topics: [
      { id: "relational-database", name: "关系模型与事务", objective: "掌握关系代数、规范化、事务和并发控制", keywords: ["关系数据库", "关系代数", "范式", "函数依赖", "事务", "ACID", "并发控制", "锁"] },
      { id: "database-design", name: "数据库设计与查询", objective: "掌握 ER 建模、索引、SQL 和查询优化", keywords: ["数据库设计", "ER图", "E-R", "SQL", "索引", "查询优化", "执行计划", "分区", "分表"] },
      { id: "warehouse-analytics", name: "数仓、数据湖与分析", objective: "区分 OLTP、OLAP、数仓、数据湖和湖仓一体", keywords: ["数据仓库", "数据湖", "湖仓", "OLAP", "OLTP", "ETL", "数据集市", "商业智能"] },
      { id: "nosql-distributed-data", name: "NoSQL 与分布式数据", objective: "掌握 NoSQL、缓存、分片和分布式事务", keywords: ["NoSQL", "Redis", "Memcache", "分布式数据库", "数据分片", "分布式事务", "CAP", "BASE", "一致性"] },
    ],
  },
  {
    id: 10, name: "计算机网络", focus: "从协议与地址一路走到网络规划与云网络", priority: "重点",
    topics: [
      { id: "network-protocols", name: "体系结构与协议", objective: "掌握 OSI、TCP/IP 和常用应用协议", keywords: ["OSI", "TCP/IP", "网络协议", "TCP", "UDP", "HTTP", "DNS", "应用层", "传输层"] },
      { id: "address-routing", name: "地址、路由与交换", objective: "掌握 IP、子网、路由和交换技术", keywords: ["IP地址", "子网", "路由", "交换机", "VLAN", "IPv6", "CIDR", "NAT"] },
      { id: "network-design", name: "网络规划与性能", objective: "掌握网络拓扑、设备选型、负载与性能", keywords: ["网络规划", "网络设计", "网络拓扑", "负载均衡", "QoS", "带宽", "网络性能"] },
      { id: "cloud-network", name: "网络安全与云网络", objective: "理解 VPN、SDN、云网络和边缘接入", keywords: ["VPN", "SDN", "网络安全", "云网络", "虚拟网络", "CDN", "边缘网络", "零信任"] },
    ],
  },
  {
    id: 11, name: "数学与经济管理", focus: "掌握考试常用计算工具，不做无边界扩展", priority: "补充",
    topics: [
      { id: "probability-statistics", name: "概率与统计", objective: "掌握概率、期望、方差和常见统计概念", keywords: ["概率", "统计", "期望", "方差", "随机变量", "正态分布"] },
      { id: "operations-research", name: "运筹与图论", objective: "掌握最短路径、最大流、线性规划与排队", keywords: ["运筹", "图论", "最短路径", "最大流", "线性规划", "排队论", "决策树"] },
      { id: "economic-analysis", name: "经济评价", objective: "掌握资金时间价值、成本效益和投资评价", keywords: ["经济评价", "资金时间价值", "净现值", "投资回收期", "成本效益", "折现"] },
      { id: "quantitative-decision", name: "定量决策", objective: "用数学方法完成方案选择和资源优化", keywords: ["决策分析", "盈亏平衡", "资源优化", "预测", "决策方法"] },
    ],
  },
  {
    id: 12, name: "知识产权与标准化", focus: "用清晰边界记忆法律主体、权利和期限", priority: "记忆",
    topics: [
      { id: "copyright", name: "著作权与软件保护", objective: "掌握软件著作权主体、权利内容和保护期", keywords: ["著作权", "软件著作权", "署名权", "发表权", "保护期", "职务开发"] },
      { id: "patent-trademark", name: "专利、商标与商业秘密", objective: "区分专利、商标和商业秘密的保护方式", keywords: ["专利", "商标", "商业秘密", "专利权", "申请日", "侵权"] },
      { id: "standards", name: "标准体系", objective: "掌握标准层级、标准编号与标准化原则", keywords: ["标准化", "国家标准", "行业标准", "国际标准", "标准编号", "ISO", "GB"] },
      { id: "laws-compliance", name: "法规与合规", objective: "理解招投标、合同、网络与数据相关法规", keywords: ["法律法规", "合同法", "招标投标", "网络安全法", "数据安全法", "个人信息", "合规"] },
    ],
  },
  {
    id: 13, name: "未来信息综合技术", focus: "用架构视角理解新技术的能力、场景和代价", priority: "专题",
    topics: [
      { id: "ai-bigdata", name: "人工智能与大数据", objective: "理解 AI、大模型、数据处理和实时分析架构", keywords: ["人工智能", "机器学习", "深度学习", "大模型", "大数据", "Lambda", "Kappa", "流处理"] },
      { id: "cloud-native", name: "云计算与云原生", objective: "掌握云服务、容器、Serverless 和云原生原则", keywords: ["云计算", "云原生", "容器", "Kubernetes", "Serverless", "FaaS", "弹性", "可观测性"] },
      { id: "iot-edge", name: "物联网与边缘计算", objective: "理解感知、连接、边缘与云协同", keywords: ["物联网", "边缘计算", "边云协同", "传感器", "IoT", "雾计算", "边缘节点"] },
      { id: "blockchain-twin", name: "区块链与数字孪生", objective: "理解分布式账本、共识和数字孪生应用", keywords: ["区块链", "分布式账本", "共识算法", "智能合约", "数字孪生", "元宇宙"] },
    ],
  },
];

export function classifyKnowledge(text, preferredChapterId = null) {
  const normalized = String(text || "").toLocaleLowerCase("zh-CN");
  const chapters = preferredChapterId
    ? knowledgeFramework.filter((chapter) => chapter.id === Number(preferredChapterId))
    : knowledgeFramework;
  let best = null;

  for (const chapter of chapters) {
    for (const topic of chapter.topics) {
      const score = topic.keywords.reduce((total, keyword) => {
        const token = keyword.toLocaleLowerCase("zh-CN");
        let offset = 0;
        let matches = 0;
        while ((offset = normalized.indexOf(token, offset)) !== -1 && matches < 5) {
          matches += 1;
          offset += token.length;
        }
        return total + matches;
      }, 0);
      if (!best || score > best.score) best = { chapterId: chapter.id, topicId: topic.id, topicName: topic.name, score };
    }
  }

  return best?.score ? best : null;
}
