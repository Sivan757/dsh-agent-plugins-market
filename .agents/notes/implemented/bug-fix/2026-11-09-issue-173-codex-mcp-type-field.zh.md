# Agent Note: Codex MCP `type` 字段在校验推断传输方式后予以接受

Status: implemented

## Problem

Codex MCP 导入器（`packages/market-catalog/src/scanning/codex-mcp.ts`）对 `[mcp_servers.*]` 表维护了严格字段白名单。真实 `~/.codex/config.toml` 常携带 `type = "http"`（issue #173），导致有效服务被以 `unsupported fields: type` 丢弃。

## Decision

将 `type` 加入白名单，并校验其声明值必须与表内字段推断出的传输方式一致（`stdio` 仅用于 command 表；`http`/`sse`/`streamable-http`/`streamable_http` 仅用于 url 表）。不匹配或未知值只拒收该单个条目并报告诊断；未声明 `type` 的表行为不变。

## Alternatives considered

- **容忍任意 `type` 值**：否决，拼写错误会静默放行而实际运行传输与声明不符。
- **立即放开 Codex 全部 schema 字段**：否决，属于范围扩张，每个额外字段需要独立决策。
- **继续拒绝 `type`**：否决，会继续破坏真实可用的 Codex 配置。

## Consequences

现有 Codex 配置可无修改导入，声明冲突在导入阶段即可暴露为单条目诊断。
