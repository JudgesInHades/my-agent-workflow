# 模块二：深度分析模块 (DeepAnalyzer) v3.0

## 模块概述

**文件位置**: `src/analyzer.js`

**功能定位**: 多渠道交叉验证器，在多个渠道搜索游戏，交叉验证并补充信息。

**当前状态**: ✅ v3.0 重构完成

---

## 核心功能

### 1. 多渠道搜索

在以下渠道搜索游戏信息：

| 渠道 | 搜索器 | 可获取数据 |
|------|--------|-----------|
| **TapTap** | TapTapSearcher | 评分、预约数、开发商 |
| **好游快爆** | HaoyouKuaibaoSearcher | 期待值、预约数、下载量、攻略数 |
| **哔哩哔哩游戏** | BilibiliSearcher | 评分、预约数、视频数、播放量 |
| **哔哩哔哩PV** | BilibiliPVSearcher | PV播放量、官方账号、粉丝数 |
| **Steam** | SteamSearcher | 关注者、评测数、开发商、价格 |
| **游研社** | YystvSearcher | 评分、中文支持、平台信息 |

### 2. 交叉验证

```
游戏名称（来自Scanner）
        ↓
在所有渠道搜索同名游戏
        ↓
验证名称匹配
        ↓
合并数据、处理冲突
        ↓
完整游戏信息
```

### 3. 关键数据捕捉

**预约数**（所有渠道都尝试捕捉）：
- TapTap：预约数/关注数
- 好游快爆：预约数
- 哔哩哔哩游戏：预约数/想要数
- Steam：关注者数（作为预约数参考）
- 游研社：无预约数

**PV播放量**（B站PV搜索器）：
- 最高PV播放量
- PV播放量列表（前5）
- 官方账号名称
- 官方账号粉丝数

**Roblox PCU**（Roblox数据源）：
- Top Playing Now前十产品
- 同时在线人数（CCU）
- 产品名称

---

## 架构设计

```
DeepAnalyzer (交叉验证器)
    └── SearcherManager (管理器)
            ├── TapTapSearcher
            ├── HaoyouKuaibaoSearcher
            ├── BilibiliSearcher
            ├── SteamSearcher
            └── YystvSearcher
```

---

## 数据结构

### 输入格式

```javascript
{
  name: '三国志异闻录',
  date: '2026-03-17',
  publisher: '腾讯',
  type: '回合MMO',
  sourceUrl: 'https://www.16p.com/1945998.html',
  source: '16p.com'
}
```

### 输出格式

```javascript
{
  // 基础信息
  name: '三国志异闻录',
  publisher: '腾讯',
  developer: '石器时代原班研发团队',
  releaseDate: '2026-03-17',
  platform: '手游',
  genre: '回合MMO',
  description: '三国Q版回合制RPG...',
  
  // 英文名
  englishName: null,
  
  // 预约数（关键数据）
  reserveCount: 50000,
  reserveCountBySource: {
    taptap: 30000,
    haoyoukuaibao: 20000
  },
  
  // 评分
  rating: 8.5,
  ratingBySource: {
    taptap: 8.5,
    yystv: 8.2
  },
  
  // 其他数据
  followCount: null,      // Steam关注者
  downloadCount: 100000,  // 下载量
  videoCount: 500,        // 视频数
  hasChinese: true,       // 中文支持
  
  // 来源信息
  sources: ['16p.com', 'taptap', 'haoyoukuaibao', 'yystv'],
  sourceUrls: [...],
  
  // 验证状态
  validated: true,
  validatedAt: '2026-03-15T05:00:00.000Z'
}
```

---

## 使用方式

### 基本使用

```javascript
const DeepAnalyzer = require('./src/analyzer');
const analyzer = new DeepAnalyzer();

// 分析单个游戏
const result = await analyzer.analyzeGameDetail({
  name: '三国志异闻录',
  publisher: '腾讯',
  type: '回合MMO',
  source: '16p.com'
});
```

### 使用browser快照

```javascript
// 需要外部调用browser工具获取快照
const taptapSnapshot = await browser.snapshot(...);
const steamSnapshot = await browser.snapshot(...);

const result = await analyzer.analyzeGameDetail(game, {
  snapshots: {
    taptap: taptapSnapshot,
    steam: steamSnapshot
  }
});
```

### 批量分析

```javascript
const results = await analyzer.analyzeBatch(games);
```

---

## 搜索器说明

### TapTapSearcher

**搜索URL**: `https://www.taptap.cn/search/{gameName}`

**详情页URL**: `https://www.taptap.cn/app/{gameId}`

**可获取数据**:
- **关注数**（关键数据，作为预约数参考）
- 评价数
- 开发商/发行商
- 标签
- 游戏简介

**WAF绕过方案**: 使用Tavily API自动获取数据

**实现方式**:
1. DeepAnalyzer自动调用Tavily搜索游戏
2. 从搜索结果提取游戏ID
3. 使用Tavily提取详情页数据
4. TapTap搜索器解析数据

**测试结果（三国志异闻录）**:
- 关注数：106万
- 评价数：5.4万
- 标签：策略、三国

---

### HaoyouKuaibaoSearcher

**搜索URL**: `https://m.3839.com/search/?keyword={gameName}`

**详情页URL**: `https://m.3839.com/a/{id}.htm`

**可获取数据**:
- 评分（10分制）
- **预约人数**（关键数据）
- 开发商
- 发行商
- 标签
- 简介
- 上线时间

**推荐**: 详情页数据最丰富，优先使用

---

### BilibiliSearcher

**搜索URL**: `https://www.biligame.com/search/?keyword={gameName}`

**详情页URL**: `https://www.biligame.com/detail/?id={gameId}`

**可获取数据**:
- **预约数**（关键数据）
- 标签
- 游戏类型
- 开发商
- 简介

**推荐**: 详情页数据更丰富

---

### SteamSearcher

**搜索URL**: `https://store.steampowered.com/search/?term={gameName}`

**可获取数据**:
- 关注者数（作为预约数参考）
- 评测数
- 开发商
- 发行商
- 价格

**支持Steam API**: 可直接传入 `steamData` 参数

**注意**: 仅适用于PC游戏

---

### YystvSearcher

**搜索URL**: `https://www.yystv.cn/search?keyword={gameName}`

**可获取数据**:
- 评分（10分制）
- 中文支持
- 平台信息
- 发售日期

---

## 数据合并规则

### 优先级规则

| 字段 | 优先级 |
|------|--------|
| englishName | Steam > 其他 |
| developer | Steam > TapTap > 其他 |
| publisher | 原始数据 > Steam > 其他 |
| platform | 合并所有平台 |
| rating | 取第一个找到的评分 |

### 预约数处理

```javascript
// 收集所有渠道的预约数
reserveCountBySource: {
  taptap: 30000,
  haoyoukuaibao: 20000,
  steam: 15000  // Steam关注者作为参考
}

// 主预约数取第一个找到的
reserveCount: 30000
```

---

## 文件结构

```
src/
├── analyzer.js                    # 主入口
└── searchers/
    ├── base-searcher.js           # 搜索器基类
    ├── taptap-searcher.js         # TapTap搜索器
    ├── haoyoukuaibao-searcher.js  # 好游快爆搜索器
    ├── bilibili-searcher.js       # 哔哩哔哩游戏搜索器
    ├── steam-searcher.js          # Steam搜索器
    ├── yystv-searcher.js          # 游研社搜索器
    └── searcher-manager.js        # 搜索器管理器
```

---

## 渠道数据对比

| 渠道 | URL | 预约数 | 评分 | 开发商 | 标签 | 简介 | 状态 |
|------|-----|--------|------|--------|------|------|------|
| **TapTap** | taptap.cn | ✅ 关注数 | - | ✅ | ✅ | ✅ | **已解决WAF** |
| **好游快爆** | m.3839.com | ✅ | ✅ | ✅ | ✅ | ✅ | **推荐** |
| **B站游戏中心** | biligame.com | ✅ | - | ✅ | ✅ | ✅ | **推荐** |
| Steam | steam.com | ✅ 关注者 | ✅ | ✅ | ✅ | ✅ | 仅PC游戏 |
| 游研社 | yystv.cn | - | ✅ | - | ✅ | - | 主机游戏 |

---

## 测试案例：三国志异闻录

### 预约数对比

| 渠道 | 预约数 |
|------|--------|
| **TapTap** | **1,060,000** (106万关注) |
| **好游快爆** | **22,931** |
| **B站游戏中心** | **319** |

### 完整数据

```json
{
  "name": "三国志异闻录",
  "publisher": "腾讯",
  "developer": "深圳市腾讯计算机系统有限公司",
  "releaseDate": "2026-03-17",
  "platform": "手游",
  "genre": "回合MMO",
  "description": "梦回三国，抓个武将当宠物",
  "reserveCount": 1060000,
  "reserveCountBySource": {
    "taptap": 1060000,
    "haoyoukuaibao": 22931,
    "bilibili": 319
  },
  "rating": 7.3,
  "tags": ["三国", "武将", "角色扮演", "策略", "回合制", "MMO"],
  "sources": ["16p.com", "taptap", "haoyoukuaibao", "bilibili"],
  "validated": true
}
```

---

## 更新日志

### v3.0 (当前版本 ✅)
- ✅ 多渠道搜索架构
- ✅ 5个搜索器实现
- ✅ 交叉验证功能
- ✅ 预约数捕捉
- ✅ 数据合并与冲突处理
- ✅ 缓存机制

### v2.0 (已废弃)
- 单一数据源详情页解析

### v1.0 (已废弃)
- 硬编码数据

---

**维护者**: GameIntelAgent  
**最后更新**: 2026-03-15
