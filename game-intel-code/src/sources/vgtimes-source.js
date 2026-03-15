/**
 * VGTimes游戏发售日历数据源
 * 来源：https://zh.vgtimes.com/games/release-dates/all/sort-date/
 * 
 * 数据特点：
 * - 全平台覆盖（PC/主机/手游）
 * - 有期待评分
 * - 有详细类型标签
 * - 通过Tavily API绕过Cloudflare
 */

const fs = require('fs');
const path = require('path');

class VGTimesSource {
  constructor(config = {}) {
    this.name = 'vgtimes';
    this.displayName = 'VGTimes';
    this.baseUrl = 'https://zh.vgtimes.com/games/release-dates/all/sort-date/';
    this.priority = config.priority || 25;
    this.enabled = config.enabled !== false;
    this.targetWindow = config.targetWindow || 7;
    
    // 优先使用传入的配置，其次从配置文件读取，最后从环境变量读取
    this.tavilyApiKey = config.tavilyApiKey || this.loadApiKeyFromConfig() || process.env.TAVILY_API_KEY;
  }

  /**
   * 从配置文件加载API Key
   */
  loadApiKeyFromConfig() {
    try {
      const configPath = path.join(__dirname, '../../config/api-keys.json');
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        return config.tavily?.apiKey;
      }
    } catch (error) {
      console.warn(`[${this.displayName}] 无法加载配置文件:`, error.message);
    }
    return null;
  }

  /**
   * 扫描数据源
   */
  async scan(options = {}) {
    console.log(`[${this.displayName}] 开始扫描...`);
    
    try {
      const timeRange = options.timeRange || 'nextweek';
      const url = `${this.baseUrl}${timeRange}/`;
      
      const content = await this.extractViaTavily(url);
      
      if (!content) {
        throw new Error('Tavily提取失败');
      }
      
      const games = this.parseContent(content);
      
      console.log(`[${this.displayName}] 扫描完成，找到 ${games.length} 款游戏`);
      
      return {
        success: true,
        games: games,
        scannedAt: new Date().toISOString(),
        source: this.name
      };
      
    } catch (error) {
      console.error(`[${this.displayName}] 扫描失败:`, error.message);
      return {
        success: false,
        error: error.message,
        games: [],
        source: this.name
      };
    }
  }

  /**
   * 通过Tavily提取页面内容
   */
  async extractViaTavily(url) {
    const { execSync } = require('child_process');
    
    const skillPath = '/root/.openclaw/workspace-game-intel-agent/skills/tavily-search-pro';
    const cmd = `cd ${skillPath} && TAVILY_API_KEY="${this.tavilyApiKey}" python3 lib/tavily_search.py extract "${url}" --depth advanced --format text`;
    
    try {
      const result = execSync(cmd, { 
        encoding: 'utf-8',
        timeout: 60000,
        maxBuffer: 1024 * 1024 * 10
      });
      return result;
    } catch (error) {
      console.error(`[${this.displayName}] Tavily提取失败:`, error.message);
      return null;
    }
  }

  /**
   * 解析页面内容
   */
  parseContent(content) {
    const games = [];
    
    if (!content) return games;
    
    // VGTimes页面结构：
    // 游戏名（独立一行）
    // 类型1, 类型2, ...
    // 日期 → 平台
    // 期待评分
    // 描述
    
    const lines = content.split('\n').map(l => l.trim()).filter(l => l);
    
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      
      // 检测日期行
      const dateMatch = line.match(/(\d{4})年(\d{1,2})月(\d{1,2})日\s*→\s*(.+)/);
      if (dateMatch) {
        const date = `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`;
        const platform = dateMatch[4].trim();
        
        // 向前查找游戏名（跳过类型行）
        let gameName = null;
        let score = null;
        
        // 向后查找评分
        for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
          const scoreMatch = lines[j].match(/期待评分[：:]\s*(\d+\.?\d*)\/10/);
          if (scoreMatch) {
            score = parseFloat(scoreMatch[1]);
            break;
          }
        }
        
        // 向前查找游戏名（在类型之前）
        for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
          const prevLine = lines[j];
          // 类型行包含多个逗号分隔的词
          if (prevLine.includes(',') && prevLine.split(',').length > 2) {
            continue; // 这是类型行
          }
          // 游戏名通常较短，不含逗号
          if (prevLine.length > 2 && prevLine.length < 80 && 
              !prevLine.startsWith('http') &&
              !prevLine.match(/\d{4}年/) &&
              !prevLine.includes('期待评分')) {
            gameName = prevLine;
            break;
          }
        }
        
        if (gameName) {
          games.push({
            name: gameName,
            date: date,
            platform: platform,
            score: score,
            source: this.name
          });
        }
      }
      
      i++;
    }
    
    // 去重
    const seen = new Set();
    return games.filter(g => {
      const key = `${g.name}-${g.date}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /**
   * 获取数据源信息
   */
  getSourceInfo() {
    return {
      name: this.displayName,
      url: this.baseUrl,
      priority: this.priority,
      platform: '全平台',
      fields: ['name', 'date', 'platform', 'score'],
      advantages: ['全平台覆盖', '有期待评分', '通过Tavily绕过Cloudflare'],
      limitations: ['依赖Tavily API配额']
    };
  }
}

module.exports = VGTimesSource;
