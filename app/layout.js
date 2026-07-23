import "./styles.css";

export const metadata = {
  title: "软考学习站 · 目标通关",
  description: "软考知识总结、章节自测与每日复习计划"
};

export default function RootLayout({ children }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
