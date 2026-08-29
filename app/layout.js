import "./styles.css";

export const metadata = {
  title: "架构师研习所 · 系统架构设计师备考工作台",
  description: "系统架构设计师知识地图、主动默写、真题、案例与论文训练工作台"
};

export default function RootLayout({ children }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
