# 数据来源与接口约定

## 页面直接使用的来源

| 来源 | 接口 / 数据 | 用途 |
|---|---|---|
| 腾讯实时行情 | `https://qt.gtimg.cn/q=...` | 价格、涨跌、成交量额、总市值与流通市值 |
| 腾讯日 K | `web.ifzq.gtimg.cn`、`ifzq.gtimg.cn`，以及腾讯财经代理备用域名 | 前复权日 K、新高计算、缠论结构、上证 / 深成道氏环境、准确基准日核对 |
| 腾讯十大流通股东 | 腾讯财经代理下的 `appstock/hs/ltgd/get` | 5% 股东、真实流通市值 |
| 东方财富 | `ulist.np/get`、`clist/get`、`slist/get` | 全市场粗筛、备用报价、行业 / 概念 / 地域与个股所属板块 |

无同花顺 API 直连、API Key 配置或付费凭据读取。

## 可选本地数据服务

数据源面板可以设置服务地址；默认尝试本机 `http://127.0.0.1:8878`。公开扫描不要求部署桥接服务；下面的功能按需使用兼容实现：

| 路径 | 用途 / 返回约定 |
|---|---|
| `/api/console/_status` | 连通性检测 |
| `/api/console/trading-calendar` | `{dates:["YYYY-MM-DD",...]}`；交易日历 |
| `/api/console/limit-up-pool` | 含 `tradeDate`、`readyAt`、`items` 的涨停池，供环境加分和封板信息使用 |
| `/api/console/hot-stock-list-day` | 含 `items` 的热股日榜，供环境加分使用 |
| `/api/console/heat-concepts` | 含 `generatedAt`、`byCode` 的行业 / 概念缓存 |
| `/api/console/market-cross` | 全市场名录与横截面；页面初始即内嵌同结构快照 |
| `/api/console/em-proxy?host=...&path=...` | 可选东方财富请求代理 |
| `/api/finchx/stock?code=...` | `{ok:true,data:{bars,quote,concepts,...}}`；个股详情，失败回退公开源 |
| `/api/finchx/intraday?code=...` | `{ok:true,data:{dates,date,points,source}}`；最近五日分时；每个点含 `date,time,price,avg,volume` |
| `/api/finchx/crowding` | `{ok:true,data:{generatedAt,tradeDate,scores}}`；个股拥挤度分数 |

此处是当前前端所需的兼容约定，不代表本仓库提供完整后端。跨设备服务地址、跨域响应和 HTTPS 设置由部署者配置。页面不会自动公开本机浏览器缓存。

## 必要初始快照

保留 `ds-market`、`ds-below-baseline`、`ds-chanpool`、`ds-holders`、`ds-heatconcept`、`ds-pool`、`ds-heat`、`ds-crowding`、`ds-facepool` 九个 JSON 数据块。

- `ds-heat` 仅保留热股日榜；原始来源标记作为历史溯源保留。
- `ds-crowding` 仅保留日期与个股分数。
- 涨停池、热股日榜、拥挤度、大面股虽无独立页面，但会影响缠论环境分，不能直接删除。
- 9·23 基准严格对应 2024-09-23，不用相邻交易日替代；无有效记录时排除并计数。
- 快照不等于实时行情，也不构成历史时点可得性 / PIT 数据集。

新闻、美股、宏观监控、期权、独立赚钱效应 / 连板回测、私人交易复盘和云同步均不在此独立版中。
