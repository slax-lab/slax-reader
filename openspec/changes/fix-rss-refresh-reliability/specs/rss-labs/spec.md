## MODIFIED Requirements

### Requirement: Bounded periodic refresh

系统 SHALL 对已启用用户的订阅定期更新，正常情况下按 30 分钟目标间隔安排抓取，调度允许至多 5 分钟扫描延迟但不承诺故障期间的时效。定时任务 SHALL 逐个领取并完成到期 Feed，同一次定时任务内不并发提交多个 Feed 的更新；单次定时任务的领取时长 SHALL 低于定时间隔，未处理完的到期 Feed 留给下一次定时任务。系统 SHALL 使用 ETag/Last-Modified 条件请求、处理 304、限制响应体解压后大小为 5 MiB、单次 Feed 获取总时长为 30 秒，并限制每次解析与写入数量。用户 SHALL 可手动请求刷新，刷新间隔至少 5 分钟，且不得绕过源站要求的重试等待时间。

#### Scenario: Unchanged feed
- **WHEN** 之前成功获取的 Feed 返回 304
- **THEN** 系统保留既有条目和排序，记录本次成功检查并安排下一次检查

#### Scenario: Source unavailable or throttled
- **WHEN** 源站超时、返回错误或要求延迟重试
- **THEN** 系统保留上次成功缓存、显示失败与上次成功时间，并退避重试；手动刷新不能绕过有效 Retry-After

#### Scenario: Repeated refresh request
- **WHEN** 多个客户端同时请求同一订阅刷新或后台重复投递任务
- **THEN** 系统不并发提交同一订阅的重复更新，并告知客户端正在刷新或允许再次刷新的时间

#### Scenario: More feeds due than one run can finish
- **WHEN** 定时任务的领取时长用尽时仍有到期 Feed
- **THEN** 系统停止领取，已领取的 Feed 正常完成，其余到期 Feed 由下一次定时任务按到期先后继续处理

### Requirement: Cloudflare Feed 商业回退
RSS 抓取 SHALL 优先直连；识别 Cloudflare 挑战、直连返回 2xx 与 304 以外的状态或直连连接失败后，SHALL 在已有 Zyte 配置可用时进行一次商业回退。回退 SHALL 请求原始 HTTP 字节和响应头、保留 XML 解析流程，不使用网页正文提取或 browserHtml。新订阅、定时更新与用户手动历史抓取 SHALL 共用此行为。

#### Scenario: 第一页或历史页被挑战
- **WHEN** 源返回 cf-mitigated: challenge、Cloudflare 的 403/503 或含 Cloudflare 挑战脚本的 HTML
- **THEN** 系统在剩余时限内请求 Zyte 原始响应；只在得到合法 Feed 时发布缓存，Zyte 仍返回挑战则失败且不循环重试

#### Scenario: 源拒绝直连请求
- **WHEN** 源对直连返回 2xx 与 304 以外、且不是 429 也没有有效 Retry-After 的状态（例如 419 或 403），或直连无法建立连接
- **THEN** 系统在剩余时限内请求一次 Zyte 原始响应；只在得到合法 Feed 时发布缓存，Zyte 仍失败则按原有失败处理且不循环重试

#### Scenario: 限流或普通错误
- **WHEN** 源返回 429、有效 Retry-After，或者直连成功但内容是没有挑战特征的无效 Feed
- **THEN** 系统不触发付费回退，遵守等待时间并保留旧缓存

#### Scenario: 供应商重定向与资源限制
- **WHEN** Zyte 返回重定向、超限响应或非法目标地址
- **THEN** 系统逐跳校验公共 URL、最多跟随五次跳转，跨源清除条件头，不向源发送商业凭据；超限或非法目标失败且不发布条目
