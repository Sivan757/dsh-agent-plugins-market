# Agent Note: 套件文本里的路径变量与动态上下文

Status: implemented

## Problem

用户在会话里调用套件斜杠命令时，模型报 `CLAUDE_PLUGIN_ROOT` 是空的。详情与决策记录见同日英文原件 [the suite text paths note](2026-09-14-suite-text-paths-and-dynamic-context.md)。

## Decision

由 `packages/market-catalog/src/scanning/plugin-variables.ts` 统一在注入层展开 `${CLAUDE_PLUGIN_ROOT}`、`${CLAUDE_PLUGIN_DATA}`、`${CLAUDE_PROJECT_DIR}` 与 `${CLAUDE_SKILL_DIR}`，并由 `packages/market-runtime/src/runtime/surfaces/dynamic-context.ts` 在技能和斜杠命令注入前执行 `` !`command` `` 动态上下文。

## Alternatives considered

- **仅实现插件根变量**：否决，四个路径变量属于同一份契约。
- **在扫描期展开存储路径**：否决，扫描层不应依赖 profile 存储位置。

## Consequences

路径变量与动态上下文在技能、命令、子代理、启动指令、LSP、MCP 与 hooks 上行为一致，失败按失败结算，不会将半注入文本交给模型。
