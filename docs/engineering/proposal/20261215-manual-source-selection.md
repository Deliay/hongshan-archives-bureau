---
description: 手动选择数据源站与直连源站接入技术方案
type: Fleeting
---

# 手动选择数据源站 - 技术提案

**功能名称**: 手动选择数据源站 + 直连源站接入
**关联技术方案**: [[20260908-cdn-auto-selection|数据 CDN 自动优选技术提案]]
**技术提案版本**: v1.0
**创建日期**: 2026-12-15
**作者**: 前端工程
**feat-branch**: `feat/manual-source-selection`

## 1. 概述

### 1.1 背景

`20260908-cdn-auto-selection` 上线后，站点会在四个镜像节点之间自动测速选路：

- `https://cn.endfield.fffdan.com`
- `https://cn2.endfield.fffdan.com`
- `https://cn3.endfield.fffdan.com`
- `https://endfield-assets.fffdan.com`

选路对用户完全不可见，也没有任何手动干预入口。现在新增一个直连源站 `https://ef-direct.edge.fffdan.com`，它提供除 `/vfs/JsonData`（即 `/json` 数据）以外的全部内容：

| 能力 | 直连源站是否支持 |
|------|------------------|
| `/table/**` 数据表 | 支持 |
| `/i18n/**` 多语言 | 支持 |
| `/audios/**` 音频 | 支持 |
| `/vfs/Bundle/**` 游戏资源（图片等） | 支持 |
| `/version` 版本探针 | 支持 |
| `/vfs/JsonData/**` 任务 / 地图 JSON | **不支持（404）** |

因此需要：默认保持「自动」选路，同时提供手动指定源站的能力；手动选中直连源站时，只有 `/json` 数据继续走原来的自动选路。

### 1.2 目标

- 侧边栏提供源站选择器，默认「自动（最快节点）」，可手动固定到任一源站。
- 源站选择持久化，刷新后保持。
- 数据按用途分两条基地址：**资源基地址**（table / i18n / audio / bundle / version）与 **JSON 基地址**（`/vfs/JsonData`）。
- 「自动」模式下资源基地址在全部源站（含直连）中取最快，JSON 基地址在镜像节点中取最快，两者复用同一轮测速结果。
- 手动选中直连源站时：资源走直连，JSON 仍在镜像节点中自动取最快。
- 手动选中某个镜像节点时：资源与 JSON 都走该节点，且不发起测速。
- 故障切换与原有语义保持一致：连续失败 3 次触发对应池的重新测速；手动固定的源站不因失败被自动改选。

### 1.3 范围

**做**:

- `src/lib/cdn.ts`：源站清单、双池选路、源站偏好持久化、`setSource`、`sourceLabel`。
- `src/lib/api.ts`：新增 `getJsonApiBase()`，JSON 请求走 JSON 基地址；失败计数按池分离。
- `src/lib/adapter.ts`：图片基地址订阅新的源站状态结构。
- `src/components/Layout/Sidebar.tsx`：源站选择器（与语言选择器并列）。
- `scripts/i18n-custom.json`：新增 `source.label`、`source.auto` 两个 key 及 14 语言翻译。
- 单元测试、组件测试、E2E 用例覆盖。

**不做**:

- 不提供自定义源站地址输入。
- 不修改缓存策略、适配数据与页面渲染逻辑。
- 不在切换源站后强制刷新页面（见 5.3）。
- 不为图片请求做失败重试换源站。

## 2. 技术架构

### 2.1 源站与路由矩阵

源站分为两类：**镜像**（提供全部接口）与**直连**（不提供 `/vfs/JsonData`）。

| 源站选择 | 资源基地址（table / i18n / audio / bundle / version） | JSON 基地址（`/vfs/JsonData`） |
|----------|----------------------------------------|------------------------------|
| 自动（默认） | 全部源站中测速最快者 | 镜像中测速最快者 |
| 直连源站 | 直连源站 | 镜像中测速最快者 |
| 某个镜像 | 该镜像 | 该镜像（不测速） |

```mermaid
flowchart TD
    A[main.tsx resolveCdnBase] --> B{localStorage cdn:source}
    B -- 自动 --> C[全部源站并发测速 /version]
    C --> D[资源基地址 = 最快源站]
    C --> E[JSON 基地址 = 最快镜像]
    B -- 直连 --> F[镜像并发测速 /version]
    F --> G[资源基地址 = 直连]
    F --> E
    B -- 镜像 --> H[资源基地址 = JSON 基地址 = 该镜像, 不测速]
    D --> I[onCdnChange 通知下游]
    E --> I
    G --> I
    H --> I
    I --> J[api.ts getApiBase / getJsonApiBase]
    I --> K[adapter.ts ASSET_BASE]
    I --> L[cache.ts 版本重校验]
    J -- 资源连续失败 3 次 --> M[invalidateCdn edge 池重测速]
    J -- JSON 连续失败 3 次 --> N[invalidateCdn json 池重测速]
```

### 2.2 模块划分

| 模块 | 职责 | 关键技术点 |
|------|------|-----------|
| `src/lib/cdn.ts` | 源站清单、双池测速选路、偏好持久化、故障重测速、变更订阅 | `Promise.allSettled` 并发测速、`AbortController` 超时、测速结果双池复用、localStorage TTL |
| `src/lib/api.ts` | 全部数据请求入口 | `getApiBase()` / `getJsonApiBase()` 双基地址；按池统计连续失败 |
| `src/lib/adapter.ts` | 图片基地址 | 订阅 `edgeBase`，`ASSET_BASE` live binding |
| `src/lib/cache.ts` | 版本校验与缓存初始化 | 版本走资源基地址，源站变更后重置版本状态 |
| `src/components/Layout/Sidebar.tsx` | 源站选择器 UI | 与语言选择器同款下拉，选中即生效 |

## 3. 数据结构

### 3.1 运行时状态

```ts
type SourceKind = 'edge' | 'json'

interface SourceState {
  source: string   // 'auto' 或某个源站基地址
  edgeBase: string // table / i18n / audio / bundle / version
  jsonBase: string // /vfs/JsonData
}
```

`onCdnChange(listener)` 以 `SourceState` 通知下游，`api.ts`、`adapter.ts`、`cache.ts` 各自订阅。

### 3.2 localStorage

| key | 内容 | 说明 |
|-----|------|------|
| `cdn:source` | `'auto'` 或源站基地址 | 用户手动选择的源站，长期有效 |
| `cdn:selected` | `{ source, edgeBase, jsonBase, expiresAt }` | 选路结果缓存，TTL 24h，用于回访免测速 |

读取 `cdn:selected` 时校验 `source` 与当前偏好一致、`edgeBase ∈ CDN_LIST`、`jsonBase ∈ MIRROR_LIST`、未过期，任一不满足即重新选路。旧版本只含 `{ base, expiresAt }` 的记录会被判为无效并触发一次重新测速。

## 4. 技术实现方案

### 4.1 cdn.ts

```ts
export const DIRECT_BASE = 'https://ef-direct.edge.fffdan.com'

export const MIRROR_LIST = [
  'https://cn.endfield.fffdan.com',
  'https://cn2.endfield.fffdan.com',
  'https://cn3.endfield.fffdan.com',
  'https://endfield-assets.fffdan.com',
]

export const CDN_LIST = [...MIRROR_LIST, DIRECT_BASE]
export const SOURCE_AUTO = 'auto'
export const SOURCE_LIST = [SOURCE_AUTO, ...CDN_LIST]
```

**测速**：`probeAll(bases)` 对给定基地址并发请求 `${base}/version?t=...`（`cache: 'no-store'` + 3s `AbortController` 超时），返回 `Map<base, ms>`。自动模式下只测一轮 `CDN_LIST`，`edgeBase` 从全部结果中取最快、`jsonBase` 只在镜像结果中取最快，避免重复请求。

**选路**：

- `resolveCdnBase()`：读偏好 → 命中 `cdn:selected` 直接套用，否则 `computeBases()` 后写入。
- `setSource(source)`：写 `cdn:source`、清 `cdn:selected`、按新偏好重算并通知。手动选镜像时 `computeBases` 直接返回、零网络请求。
- `invalidateCdn(excludeBase, kind)`：按池重测速，排除故障基地址；仅 JSON 池重测速时保留当前资源基地址，避免整站图片因 JSON 抖动集体换源。手动固定的源站不参与自动切换（直连固定时 JSON 池仍可自动切换）。

### 4.2 api.ts

- 新增 `currentJsonApiBase` 与 `getJsonApiBase()`。
- `fetchMissionList` / `fetchMissionBrief` / `fetchJsonDataRaw`（含任务详情、地图数据）改走 `getJsonApiBase()`。
- `trackFetch` 新增 `kind: SourceKind = 'edge'` 参数，失败计数拆成 `{ edge, json }` 两个计数器，分别调用 `invalidateCdn(base, kind)`。

### 4.3 adapter.ts

```ts
onCdnChange(({ edgeBase }) => setAssetBase(edgeBase))
```

`ASSET_BASE` 仍是 `export let` live binding，约 40 处调用点零改动。

### 4.4 cache.ts

版本请求继续走 `getApiBase()`（资源基地址），源站变更时 `onCdnChange` 重置 `currentVersion` / `versionPromise`，下一次取数重新校验版本并按需清缓存。

### 4.5 侧边栏选择器

在语言选择器上方新增同级按钮：左侧 `t('source.label')`，右侧当前源站（`t('source.auto')` 或 `sourceLabel(source)`）。下拉列出 `SOURCE_LIST`，选中即调用 `setSource`。两个下拉互斥展开。

`sourceLabel` 输出短名（`cn`、`cn2`、`cn3`、`endfield-assets`、`ef-direct`），未收录的基地址回退为去掉协议的字符串。

### 4.6 i18n

新增两个 key（14 语言全覆盖）：

| key | CN |
|-----|-----|
| `source.label` | 源站 |
| `source.auto` | 自动（最快节点） |

## 5. 技术决策

| 决策 | 选项 A | 选项 B | 最终选择 | 原因 |
|------|--------|--------|---------|------|
| 自动模式是否纳入直连源站 | 纳入，资源池取全部 5 个源站中最快 | 不纳入，自动保持原有 4 镜像 | A（资源池），JSON 池仍为 4 镜像 | 「自动」语义仍是谁快选谁，新源站作为候选才能发挥价值；JSON 池必须排除直连 |
| 源站偏好与选路结果是否同一 key | 合并在 `cdn:selected` | 拆成 `cdn:source` + `cdn:selected` | B | 偏好长期有效、选路结果 24h 过期，生命周期不同，混存会导致偏好被 TTL 误清 |
| 手动选镜像是否测速 | 测速 | 不测速 | B | 目标是确定性的，测速无意义且增加启动延迟 |
| JSON 失败时是否换资源源站 | 一并重测 | 保留资源源站只换 JSON | B | 避免 JSON 抖动导致整站图片换域名、缓存版本重置 |
| 切换源站后是否强制刷新页面 | 刷新 | 不刷新 | B | 镜像数据一致；已渲染图片仍指向旧源但可用，导航后全部生效；刷新会打断浏览 |

## 6. 测试策略

### 6.1 单元测试（vitest）

`src/lib/__tests__/cdn.test.ts`：

- 自动模式选最快源站、JSON 永不落到直连。
- 有效记忆免测速、过期/非法基地址/偏好不一致时重新测速。
- 全部源站失败回退默认、localStorage 异常降级。
- `setSource`：直连只测镜像、镜像零测速、未知源站回退自动、偏好与选路结果落盘。
- `invalidateCdn`：排除故障源站、手动固定不切换、JSON 池重测速时保留资源源站。

`src/lib/__tests__/api.test.ts`：

- table / i18n 走资源基地址，`/vfs/JsonData` 走 JSON 基地址。
- 资源连续失败 3 次只触发资源池重测速，JSON 失败只触发 JSON 池。
- 成功请求重置计数；`onCdnChange` 更新两个基地址。

### 6.2 组件测试

`src/components/Layout/Sidebar.test.tsx`：默认显示「自动（最快节点）」，展开后列出全部源站，点击直连调用 `setSource(DIRECT_BASE)` 并收起下拉。

### 6.3 E2E

`tests/e2e/src/source-selection.spec.ts`：默认展示自动、手动固定直连后按钮与 `localStorage` 同步；固定直连后表格请求发往直连源站，JSON 请求仍发往镜像。原有 `loading-indicator.spec.ts` 的请求拦截改为 `**/*.fffdan.com/**`，不再假定具体节点。

## 7. 验收标准

- [ ] 首次访问默认为「自动」，源站选择器可展开并列出 6 个选项。
- [ ] 选择直连后，`/table`、`/i18n`、`/audios`、`/vfs/Bundle` 请求发往直连源站，`/vfs/JsonData` 请求发往镜像。
- [ ] 选择某个镜像后，全部请求发往该镜像且启动无测速请求。
- [ ] 刷新后源站选择保持。
- [ ] 记忆有效期内回访不触发测速。
- [ ] 资源池连续失败 3 次后自动切换到其他源站。
- [ ] `npm run lint`、`npm run test`、`npm run build` 通过。

## 8. 风险与回滚

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| 直连源站被纳入自动资源池后不可用 | 默认访问可能选中它 | 连续失败 3 次触发重测速并排除该源站；也可将 `DIRECT_BASE` 从 `CDN_LIST` 移除，仅保留手动选择 |
| 直连源站不支持的路径被误用 | 请求 404 | 仅 `/vfs/JsonData` 走 JSON 池；新增接口时需确认直连源站是否支持 |
| 手动固定源站故障 | 无法自动恢复 | 保留加载失败提示与重试入口，用户可手动切回自动 |
| 源站切换后图片仍指向旧源 | 旧源故障时当前页图片仍不可用 | 导航或刷新后全部指向新源；数据内容一致，不影响正确性 |
| localStorage 不可用 | 每次会话重新选路 | 降级为内存状态，不阻塞功能 |

回滚策略：纯前端基础设施改动，回滚 `src/lib/cdn.ts`、`src/lib/api.ts`、`src/lib/adapter.ts` 与侧边栏选择器即可恢复仅自动选路。

## 9. 相关文档

- [[20260908-cdn-auto-selection|数据 CDN 自动优选技术提案]]
- [工程架构规范](../engineering-spec.md)
- [前端开发规范](../frontend-spec.md)
- [国际化规范](../references/i18n-spec.md)
