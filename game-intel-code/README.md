# game-intel-code

## 用途
交给其他智能体执行的代码包

## 内容
- `src/` - 核心代码
- `config/` - 配置文件（含API密钥）
- `docs/` - 文档
- `package.json` - 依赖配置

## 使用方式
```javascript
const GameIntelAgent = require('./src/index');
const agent = new GameIntelAgent();
const result = await agent.executeDailyScan({ format: 'markdown' });
```

## 注意
- 包含实际API密钥，请勿公开分享
