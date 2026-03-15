# 游研社数据源使用指南

## 概述

游研社（yystv.cn）游戏发售表数据源，提供主机/PC游戏的发售信息，包含评分、中文标识、平台等详细信息。

## 数据源特点

- **优先级**: 35（作为补充数据源）
- **数据类型**: 主机/PC游戏发售表
- **更新频率**: 需手动触发browser快照
- **数据字段**: 
  - 游戏名称（中英文）
  - 发售日期
  - 平台（PC/PS5/Xbox/NS等）
  - 游戏类型
  - 是否中文
  - 评分（如有）
  - 详情链接

## 使用方式

### 方式1：通过browser工具获取快照

```javascript
const YystvSource = require('./src/sources/yystv-source');
const source = new YystvSource();

// 1. 使用browser工具打开页面并获取快照
// 2. 将快照传给scan方法
const result = await source.scan({ snapshot: browserSnapshot });
```

### 方式2：通过SourceManager统一管理

```javascript
const SourceManager = require('./src/sources/source-manager');
const manager = new SourceManager();

// 传入快照数据
const result = await manager.scanAll({
  snapshots: {
    yystv: yystvSnapshot
  }
});
```

### 方式3：使用默认数据

```javascript
// 如果没有提供快照，会使用内置的默认数据
const result = await source.scan();
```

## 数据示例

```json
{
  "name": "影之刃零",
  "englishName": "Phantom Blade Zero",
  "date": "2026-09-09",
  "platform": "PC PS5",
  "types": ["国产", "动作", "角色扮演"],
  "hasChinese": true,
  "rating": null,
  "sourceUrl": "https://www.yystv.cn/g/8446"
}
```

## 与其他数据源对比

| 数据源 | 优先级 | 平台覆盖 | 特点 |
|--------|--------|----------|------|
| 16p.com | 1 | 手游 | 测试/上线信息最全 |
| 17173 | 15 | 手游/网游 | 测试表数据 |
| 游侠手游 | 20 | 手游 | 测试信息 |
| VGTimes | 25 | 全平台 | 需Tavily API |
| Steam | 30 | PC | Steam官方数据 |
| **游研社** | **35** | **主机/PC** | **评分+中文标识** |

## 注意事项

1. **快照获取**: 需要通过browser工具获取页面快照
2. **日期过滤**: 默认只返回未来7天内的游戏
3. **评分信息**: 部分游戏有评分数据（0-10分）
4. **中文标识**: 明确标注游戏是否支持中文
5. **平台信息**: 包含PC、PS5、Xbox、Switch等主机平台

## 集成状态

- ✅ 数据源模块已创建
- ✅ SourceManager已集成
- ✅ 默认数据已配置
- ✅ 快照解析器已实现
- ⏳ 自动定时抓取（需配置heartbeat）
