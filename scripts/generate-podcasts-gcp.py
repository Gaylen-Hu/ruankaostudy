#!/usr/bin/env python3
"""
通过 Google Cloud Discovery Engine Podcast API (NotebookLM Enterprise / Gemini Enterprise)
批量自动生成软考《系统架构设计师》播客音频，并自动写入 public/audio/manifest.json。

前置条件：
1. 在 Google Cloud 项目中启用 Discovery Engine API：
   gcloud services enable discoveryengine.googleapis.com --project=YOUR_PROJECT_ID
2. 为当前账号或服务账号授予 IAM 角色：
   roles/discoveryengine.podcastApiUser
3. 认证方式（三选一）：
   - 方式 A（推荐，本地装了 gcloud CLI）：gcloud auth login
   - 方式 B（直接传入 token）：设置环境变量 GCP_ACCESS_TOKEN
   - 方式 C（服务账号 JSON）：设置 GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json
     （需安装 google-auth：pip install google-auth）

使用示例：
  # 1. 先试运行检查 6 期文稿与请求参数（不发网络请求）
  python scripts/generate-podcasts-gcp.py --dry-run

  # 2. 先生成第 1 期测试效果
  python scripts/generate-podcasts-gcp.py --project YOUR_PROJECT_ID --only ep01-quality-atam

  # 3. 批量生成全部 6 期（已生成的会自动跳过）
  python scripts/generate-podcasts-gcp.py --project YOUR_PROJECT_ID
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCES_DIR = ROOT / "podcast-sources"
AUDIO_DIR = ROOT / "public" / "audio"
MANIFEST_PATH = AUDIO_DIR / "manifest.json"
API_BASE = "https://discoveryengine.googleapis.com/v1"

# 与 app/lib/podcasts.js 保持一致的 6 期目录与中文提示词
EPISODES = [
    {
        "id": "ep01-quality-atam",
        "title": "质量属性与 ATAM 架构评估",
        "description": "综合+案例必考 · 6 类质量属性、质量场景、敏感点/权衡点与 SAAM/ATAM/CBAM",
        "focus": (
            "请用简体中文，以两位资深程序员轻松聊天的口吻讲解这些软考系统架构设计师的核心高频考点"
            "（质量属性、质量属性场景、ATAM敏感点与权衡点、SAAM/ATAM/CBAM区别），结合生活类比，"
            "重点讲清考场怎么考和容易混淆的坑，节奏紧凑适合上班挂耳机碎片听学。"
        ),
    },
    {
        "id": "ep02-arch-styles",
        "title": "架构风格、4+1 视图与微服务/SOA 选型",
        "description": "高频核心 · 管道过滤器/黑板/事件驱动、4+1 视图与 SOA vs 微服务边界",
        "focus": (
            "请用简体中文，以两位资深程序员聊天的口吻讲解4+1视图、七大经典架构风格选型线索，"
            "以及SOA与微服务的真实区别和熔断限流降级，适合上班挂耳机碎片听学。"
        ),
    },
    {
        "id": "ep03-db-redis",
        "title": "数据库范式、事务与 Redis 高并发实战",
        "description": "综合+案例常客 · 范式、ACID 隔离级别、主从读写分离、缓存三件套与分布式锁",
        "focus": (
            "请用简体中文，以两位资深程序员聊天的口吻讲解数据库范式与并发控制、主从延迟、"
            "分库分表以及Redis缓存穿透/击穿/雪崩与双写一致性，突出考场怎么出题。"
        ),
    },
    {
        "id": "ep04-security-reliability",
        "title": "信息安全、密码认证与系统可靠性",
        "description": "必考计算与概念 · 对称/非对称加密、数字签名/证书、RBAC 与串并联可靠度",
        "focus": (
            "请用简体中文，以两位资深程序员聊天的口吻讲清数字签名与加密的密钥方向、PKI证书、"
            "RBAC/ABAC，以及串联并联可靠度计算和N版本/恢复块容错，重点讲避坑。"
        ),
    },
    {
        "id": "ep05-cloud-ai",
        "title": "云原生、大数据与 AI Agent 新考点",
        "description": "2025–2026 新热点 · K8s、Service Mesh、Serverless、RAG 与多 Agent 协作",
        "focus": (
            "请用简体中文，以两位资深程序员聊天的口吻讲解云原生核心原则、Service Mesh/Serverless选型，"
            "以及大模型RAG、Function Calling、MCP与多Agent架构考点。"
        ),
    },
    {
        "id": "ep06-case-essay",
        "title": "下午案例分析与论文 45 分通关套路",
        "description": "下午两科拿分关键 · 案例第一题生命线、高并发 Web/SOA 案例与论文五段式",
        "focus": (
            "请用简体中文，以两位资深程序员聊天的口吻分享软考架构师下午案例分析和论文怎么拿45分："
            "三科同过策略、案例答题模板、论文摘要和三段式避坑。"
        ),
    },
]


def load_dotenv(path: Path) -> None:
    """轻量读取项目根目录 .env（不覆盖已设置的系统环境变量）。"""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


def get_access_token() -> str:
    # 1. 直接通过环境变量传入
    direct = os.environ.get("GCP_ACCESS_TOKEN", "").strip()
    if direct:
        return direct

    # 2. 通过 GOOGLE_APPLICATION_CREDENTIALS + google-auth 获取
    creds_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if creds_path:
        try:
            import google.auth
            from google.auth.transport.requests import Request

            creds, _ = google.auth.default(
                scopes=["https://www.googleapis.com/auth/cloud-platform"]
            )
            creds.refresh(Request())
            if creds.token:
                return creds.token
        except ImportError:
            raise RuntimeError(
                "检测到 GOOGLE_APPLICATION_CREDENTIALS，但未安装 google-auth。\n"
                "请先执行：pip install google-auth"
            )

    # 3. 回退调用 gcloud CLI
    try:
        out = subprocess.check_output(
            ["gcloud", "auth", "print-access-token"],
            stderr=subprocess.STDOUT,
            text=True,
            timeout=20,
        ).strip()
        if out:
            return out
    except FileNotFoundError:
        pass
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f"gcloud 获取 token 失败：\n{exc.output}") from exc

    raise RuntimeError(
        "无法获取 Google Cloud Access Token。请任选其一：\n"
        "  1) 设置环境变量 GCP_ACCESS_TOKEN（例如在 Cloud Shell 运行 gcloud auth print-access-token）\n"
        "  2) 设置 GOOGLE_APPLICATION_CREDENTIALS 指向服务账号 JSON（需 pip install google-auth）\n"
        "  3) 安装并登录 Google Cloud CLI：gcloud auth login"
    )


def api_json(method: str, url: str, token: str, payload: dict | None = None) -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=utf-8",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} {url}\n{body}") from exc


def download_binary(url: str, token: str, dest: Path) -> int:
    req = urllib.request.Request(
        url,
        method="GET",
        headers={"Authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            raw = resp.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"下载音频失败 HTTP {exc.code} {url}\n{body}") from exc

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    tmp.write_bytes(raw)
    tmp.replace(dest)
    return len(raw)


def submit_podcast(
    project_id: str,
    location: str,
    token: str,
    episode: dict,
    source_text: str,
    length: str,
    language_code: str,
) -> str:
    url = f"{API_BASE}/projects/{project_id}/locations/{location}/podcasts"
    payload = {
        "podcastConfig": {
            "focus": episode["focus"],
            "length": length,
            "languageCode": language_code,
        },
        "contexts": [{"text": source_text}],
        "title": episode["title"],
        "description": episode["description"],
    }
    resp = api_json("POST", url, token, payload)
    op_name = resp.get("name")
    if not op_name:
        raise RuntimeError(f"接口未返回 operation name：{json.dumps(resp, ensure_ascii=False)}")
    return op_name


def poll_operation(op_name: str, token: str, poll_interval: int, timeout_sec: int) -> dict:
    url = f"{API_BASE}/{op_name}"
    start = time.time()
    while True:
        status = api_json("GET", url, token)
        elapsed = int(time.time() - start)
        if status.get("done"):
            if "error" in status:
                raise RuntimeError(
                    f"播客生成失败：{json.dumps(status['error'], ensure_ascii=False)}"
                )
            print(f"  [完成] 耗时 {elapsed}s")
            return status
        if elapsed >= timeout_sec:
            raise TimeoutError(
                f"轮询超时（>{timeout_sec}s），可稍后用 --resume-op {op_name} 继续下载"
            )
        print(f"  [生成中] 已等待 {elapsed}s，{poll_interval}s 后重试...")
        time.sleep(poll_interval)


def update_manifest(ep_id: str, audio_rel_url: str) -> None:
    manifest = {"available": {}}
    if MANIFEST_PATH.exists():
        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            manifest = {"available": {}}
    manifest.setdefault("available", {})[ep_id] = audio_rel_url
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def main() -> int:
    load_dotenv(ROOT / ".env")

    parser = argparse.ArgumentParser(
        description="使用 Google Cloud Podcast API (NotebookLM Enterprise) 批量生成软考播客 MP3"
    )
    parser.add_argument(
        "--project",
        default=os.environ.get("GCP_PROJECT_ID", ""),
        help="Google Cloud Project ID（也可通过环境变量 GCP_PROJECT_ID 设置）",
    )
    parser.add_argument(
        "--location",
        default=os.environ.get("GCP_LOCATION", "global"),
        help="API location，默认 global",
    )
    parser.add_argument(
        "--only",
        default="",
        help="仅生成指定期数，逗号分隔，例如 ep01-quality-atam,ep02-arch-styles",
    )
    parser.add_argument(
        "--length",
        choices=["SHORT", "STANDARD"],
        default="STANDARD",
        help="播客时长：SHORT(约4-5分钟) 或 STANDARD(约10分钟，默认)",
    )
    parser.add_argument(
        "--language",
        default="zh-CN",
        help="BCP-47 语言代码，默认 zh-CN",
    )
    parser.add_argument(
        "--poll-interval",
        type=int,
        default=15,
        help="轮询间隔（秒），默认 15",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=900,
        help="单期最长等待时间（秒），默认 900",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="即使本地已存在对应 mp3 也重新生成",
    )
    parser.add_argument(
        "--resume-op",
        default="",
        help="恢复轮询并下载已提交的 operation name（需配合 --only 指定单个 episode id）",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="仅检查文稿与配置，不发起真实 API 请求",
    )
    args = parser.parse_args()

    selected_ids = {s.strip() for s in args.only.split(",") if s.strip()}
    targets = [ep for ep in EPISODES if not selected_ids or ep["id"] in selected_ids]
    if not targets:
        print(f"未匹配到任何期数：{args.only}", file=sys.stderr)
        return 1

    if args.resume_op and len(targets) != 1:
        print("使用 --resume-op 时必须通过 --only 指定唯一的期数 ID。", file=sys.stderr)
        return 1

    print(f"计划处理 {len(targets)} 期播客（length={args.length}, language={args.language}）：")
    for ep in targets:
        src_path = SOURCES_DIR / f"{ep['id']}.txt"
        out_path = AUDIO_DIR / f"{ep['id']}.mp3"
        if not src_path.exists():
            print(f"  [缺失文稿] {src_path}", file=sys.stderr)
            return 1
        chars = len(src_path.read_text(encoding="utf-8"))
        status = "已存在(将跳过)" if out_path.exists() and not args.force else "待生成"
        print(f"  - {ep['id']}: {ep['title']} | 文稿 {chars:,} 字 | {status}")

    if args.dry_run:
        print("\n[dry-run] 检查通过，未发起 API 请求。")
        return 0

    if not args.project and not args.resume_op:
        print(
            "\n错误：缺少 Google Cloud Project ID。请传 --project YOUR_PROJECT_ID 或设置环境变量 GCP_PROJECT_ID。",
            file=sys.stderr,
        )
        return 1

    token = get_access_token()

    for ep in targets:
        ep_id = ep["id"]
        src_path = SOURCES_DIR / f"{ep_id}.txt"
        out_path = AUDIO_DIR / f"{ep_id}.mp3"

        if out_path.exists() and not args.force and not args.resume_op:
            print(f"\n跳过 {ep_id}（已存在：{out_path}）")
            update_manifest(ep_id, f"/audio/{ep_id}.mp3")
            continue

        print(f"\n=== 开始生成 {ep_id}：{ep['title']} ===")
        if args.resume_op:
            op_name = args.resume_op
            print(f"  [恢复] operation = {op_name}")
        else:
            source_text = src_path.read_text(encoding="utf-8")
            op_name = submit_podcast(
                project_id=args.project,
                location=args.location,
                token=token,
                episode=ep,
                source_text=source_text,
                length=args.length,
                language_code=args.language,
            )
            print(f"  [已提交] operation = {op_name}")

        poll_operation(op_name, token, args.poll_interval, args.timeout)

        download_url = f"{API_BASE}/{op_name}:download?alt=media"
        size = download_binary(download_url, token, out_path)
        update_manifest(ep_id, f"/audio/{ep_id}.mp3")
        print(f"  [已保存] {out_path} ({size / 1024 / 1024:.2f} MB)，并已更新 manifest.json")

    print("\n全部处理完成！刷新页面进入「听播客」即可播放。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
