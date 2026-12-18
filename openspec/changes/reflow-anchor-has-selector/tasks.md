# Tasks

## 1. Web reflow and font-size anchoring

- [x] 1.1 在 `useReflowAnchor.ts` 提供无 `:has()` 的块选择 helper，替换 `captureProseAnchor` 的 BLOCKS 选择并让 `BookmarkArticle.vue` 的字号 watcher 复用该 helper；运行相关 unit test 验证原有非媒体/媒体选择语义及嵌套元素过滤。
- [x] 1.2 增加拒绝 selector 含 `:has()` 的 Web 回归测试，覆盖块选择与图片 block 锚点；文本锚点、调字号 watcher 与卸载清理由浏览器验证覆盖（见 3.1）；运行对应 Web 单测。

## 2. Mobile embedded host

- [x] 2.1 在 `apps/mobile/assets/embedded/js/react-native-host.js` 的 appearance 块选择使用等效 JS 过滤，不依赖 `:has()`；运行 generator 重新生成 `apps/mobile/src/reader/embedded.generated.ts` 并确认 `generate-assets.mjs --check` 通过。
- [x] 2.2 增加 Mobile 外观选择回归覆盖，验证无 `:has()` 环境下调整字号仍成功且段落选择语义与原来一致。

## 3. Verification and review

- [x] 3.1 用真实 Chromium 109 关闭 CSSPseudoHas 复现并回归：滚动纯文字/图片区域不报错、Web 调字号成功、Mobile 两种平台 setAppearance 成功；同时用现代 Chrome 对照。运行适用 Web/Mobile 自动化及 lint/typecheck；记录 `validation.md`。
- [x] 3.2 对最终 diff 做规范审查：独立 subagent 快速检查命名、架构/层级职责、调用顺序与最小改动；Claude Opus 5.5 边界复审；修复发现并重跑相关测试。Claude Opus 5.5 因配额 403 未能完成，按用户明确授权转用另一独立模型完成边界复审；遗留仅为文档修正并已处理。
