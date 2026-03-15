/**
 * GameIntel Agent - 游戏情报收集专用Agent
 * 整合雷达扫描、深度分析、战略定级、输出格式化四大模块
 * 支持多数据源扩展
 */

const SourceManager = require('./sources/source-manager');
const DeepAnalyzer = require('./analyzer');
const StrategyRater = require('./rater');
const OutputFormatter = require('./formatter');
const WebFormatter = require('./web-formatter');
const fs = require('fs');
const path = require('path');

class GameIntelAgent {
  constructor(config = {}) {
    // 加载配置
    this.config = this.loadConfig(config);
    
    // 初始化模块
    this.sourceManager = new SourceManager({
      tavilyApiKey: this.config.tavilyApiKey
    });
    this.analyzer = new DeepAnalyzer({
      tavilyApiKey: this.config.tavilyApiKey
    });
    this.rater = new StrategyRater();
    this.formatter = new OutputFormatter();
    this.webFormatter = new WebFormatter();
  }

  /**
   * 加载配置
   */
  loadConfig(config) {
    const defaultConfig = {
      tavilyApiKey: null
    };
    
    // 尝试从配置文件加载
    try {
      const configPath = path.join(__dirname, '../config/api-keys.json');
      if (fs.existsSync(configPath)) {
        const fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        defaultConfig.tavilyApiKey = fileConfig.tavily?.apiKey;
      }
    } catch (error) {
      console.warn('[GameIntelAgent] 配置文件加载失败:', error.message);
    }
    
    // 合并传入的配置
    return { ...defaultConfig, ...config };
  }

  /**
   * 执行每日扫描 - 支持多数据源
   * @param {string} outputFormat - 输出格式
   * @param {boolean} skipAnalysis - 跳过分析，仅返回扫描结果
   */
  async executeDailyScan(outputFormat = 'markdown', skipAnalysis = false) {
    console.log('🔍 开始每日游戏情报扫描（多数据源）...');
    
    // Step 1: 扫描所有数据源
    const scanResult = await this.sourceManager.scanAll();
    
    if (!scanResult.success) {
      return {
        output: '扫描失败：所有数据源均不可用',
        summary: { total: 0, byRating: {}, errors: scanResult.errors },
        games: [],
        stats: scanResult.stats
      };
    }

    // 如果跳过分析，直接返回扫描结果
    if (skipAnalysis) {
      const quickSummary = this.formatter.generateSummary(scanResult.games);
      quickSummary.dataSourceStats = scanResult.stats;
      
      // 快速评级（基于基本信息）
      scanResult.games.forEach(game => {
        game.rating = this.rater.rateGame(game);
      });
      
      const output = this.formatMultiSourceOutput(scanResult.games, quickSummary);
      
      return {
        output,
        summary: quickSummary,
        games: scanResult.games,
        format: outputFormat,
        stats: scanResult.stats
      };
    }

    // Step 2: 异步深度分析（不等待完成）
    const analyzedGames = [];
    const analysisPromises = [];
    
    for (const game of scanResult.games) {
      // 启动分析，但不等待
      const analysisPromise = this.analyzer.analyzeGameDetail(game)
        .then(detail => {
          // 合并数据源信息
          detail.sources = [game.source];
          if (game.otherSources) {
            detail.sources.push(...game.otherSources);
          }
          
          // Step 3: 战略定级
          detail.rating = this.rater.rateGame(detail);
          
          analyzedGames.push(detail);
          return detail;
        })
        .catch(err => {
          console.error(`[分析失败] ${game.name}: ${err.message}`);
          // 返回原始数据
          game.rating = this.rater.rateGame(game);
          analyzedGames.push(game);
          return game;
        });
      
      analysisPromises.push(analysisPromise);
    }

    // Step 4: 先返回扫描结果（不等待分析）
    const quickSummary = this.formatter.generateSummary(scanResult.games);
    quickSummary.dataSourceStats = scanResult.stats;
    quickSummary.analyzing = true;
    quickSummary.totalGames = scanResult.games.length;
    
    // 快速评级
    scanResult.games.forEach(game => {
      game.rating = this.rater.rateGame(game);
    });
    
    const quickOutput = this.formatQuickOutput(scanResult.games, quickSummary);
    
    // 返回结果
    return {
      output: quickOutput,
      summary: quickSummary,
      games: scanResult.games, // 原始扫描结果
      analyzedGames: analyzedGames, // 分析结果（填充中）
      analysisPromises: analysisPromises, // 分析Promise列表
      format: outputFormat,
      stats: scanResult.stats,
      
      // 等待分析完成的方法
      waitForAnalysis: async () => {
        await Promise.all(analysisPromises);
        const summary = this.formatter.generateSummary(analyzedGames);
        summary.dataSourceStats = scanResult.stats;
        
        let output;
        if (outputFormat === 'web') {
          output = this.webFormatter.generateWebPage(analyzedGames, summary);
        } else if (outputFormat === 'detailed') {
          output = this.formatter.formatDetailedReport(analyzedGames);
        } else {
          output = this.formatMultiSourceOutput(analyzedGames, summary);
        }
        
        return {
          output,
          summary,
          games: analyzedGames,
          stats: scanResult.stats
        };
      }
    };
  }

  /**
   * 快速输出格式（仅扫描结果）
   */
  formatQuickOutput(games, summary) {
    if (!games || games.length === 0) {
      return '# 游戏市场情报报告\n\n暂无新游戏上线信息';
    }

    let markdown = '# 游戏市场情报报告\n\n';
    markdown += `**扫描时间**: ${new Date().toISOString().split('T')[0]}\n`;
    markdown += `**未来7天游戏总数**: ${games.length}款\n`;
    markdown += `**状态**: 正在分析中...\n\n`;
    
    // 数据源统计
    if (summary.dataSourceStats) {
      markdown += '## 📊 数据源状态\n\n';
      for (const [source, stat] of Object.entries(summary.dataSourceStats.bySource)) {
        const icon = stat.success ? '✅' : '❌';
        markdown += `- ${icon} **${source}**: ${stat.success ? stat.count + '款' : stat.error}\n`;
      }
      markdown += '\n';
    }

    // 按日期分组
    const byDate = {};
    games.forEach(game => {
      const date = game.releaseDate || game.date || '未知日期';
      if (!byDate[date]) byDate[date] = [];
      byDate[date].push(game);
    });

    // 输出表格
    for (const [date, dateGames] of Object.entries(byDate).sort()) {
      markdown += `## 📅 ${date}\n\n`;
      markdown += '| 游戏名 | 平台 | 厂商 | 类型 | 来源 |\n';
      markdown += '|--------|------|------|------|------|\n';
      
      dateGames.forEach(game => {
        const sources = game.source || '-';
        markdown += `| ${game.name} | ${game.platform || '手游'} | ${game.publisher || '-'} | ${game.genre || game.type || '-'} | ${sources} |\n`;
      });
      markdown += '\n';
    }

    markdown += '---\n*数据来源: 16p.com + TapTap + Steam + 游研社 + 好游快爆 + B站*\n\n';
    markdown += '> 💡 分析完成后将显示评级、预约数、PV播放量等信息';
    return markdown;
  }

  /**
   * 多数据源输出格式
   */
  formatMultiSourceOutput(games, summary) {
    if (!games || games.length === 0) {
      return '# 游戏市场情报报告\n\n暂无新游戏上线信息';
    }

    let markdown = '# 游戏市场情报报告\n\n';
    markdown += `**扫描时间**: ${new Date().toISOString().split('T')[0]}\n`;
    markdown += `**未来7天游戏总数**: ${games.length}款\n\n`;
    
    // 数据源统计
    if (summary.dataSourceStats) {
      markdown += '## 📊 数据源状态\n\n';
      for (const [source, stat] of Object.entries(summary.dataSourceStats.bySource)) {
        const icon = stat.success ? '✅' : '❌';
        markdown += `- ${icon} **${source}**: ${stat.success ? stat.count + '款' : stat.error}\n`;
      }
      markdown += '\n';
    }

    // 评级统计
    markdown += '## 📈 评级分布\n\n';
    for (const [rating, count] of Object.entries(summary.byRating)) {
      markdown += `- **${rating}**: ${count}款\n`;
    }
    markdown += '\n';

    // 按日期分组
    const byDate = {};
    games.forEach(game => {
      const date = game.releaseDate || game.date || '未知日期';
      if (!byDate[date]) byDate[date] = [];
      byDate[date].push(game);
    });

    // 输出表格
    for (const [date, dateGames] of Object.entries(byDate).sort()) {
      markdown += `## 📅 ${date}\n\n`;
      markdown += '| 游戏名 | 平台 | 厂商 | 类型 | 评级 | 预约数 | PV播放 | 来源 |\n';
      markdown += '|--------|------|------|------|------|--------|--------|------|\n';
      
      dateGames.forEach(game => {
        const sources = game.sources?.join(', ') || game.source || '-';
        const reserveCount = this.formatter.formatReserveCount(game);
        const pvViews = this.formatter.formatPvViews(game);
        markdown += `| ${game.name} | ${game.platform || '手游'} | ${game.publisher || '-'} | ${game.genre || game.type || '-'} | ${game.rating || '-'} | ${reserveCount} | ${pvViews} | ${sources} |\n`;
      });
      markdown += '\n';
    }

    markdown += '---\n*数据来源: 16p.com + TapTap + Steam + 游研社 + 好游快爆 + B站*';
    return markdown;
  }

  /**
   * 获取数据源状态
   */
  getSourceStatus() {
    return this.sourceManager.getSourceStatus();
  }
}

// 导出单例实例
module.exports = new GameIntelAgent();
