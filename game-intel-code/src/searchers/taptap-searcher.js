/**
 * TapTap 搜索器
 * 使用Tavily API绕过WAF
 * 
 * 搜索URL：https://www.taptap.cn/search/{gameName}
 * 详情页：https://www.taptap.cn/app/{id}
 * 
 * 可获取数据：
 * - 关注数（作为预约数参考）
 * - 评分
 * - 评价数
 * - 开发商/发行商
 * - 游戏类型
 * - 游戏简介
 */

const BaseSearcher = require('./base-searcher');
const fs = require('fs');
const path = require('path');

class TapTapSearcher extends BaseSearcher {
  constructor(config = {}) {
    super({
      name: 'taptap',
      displayName: 'TapTap',
      searchUrl: 'https://www.taptap.cn/search',
      ...config
    });
    
    // 加载Tavily API Key
    this.tavilyApiKey = config.tavilyApiKey || this.loadApiKeyFromConfig();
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
   * 搜索游戏
   * @param {string} gameName - 游戏名称
   * @param {Object} options - 可选参数
   * @param {Object} options.taptap - 预获取的Tavily数据 { searchResult, extractResult }
   */
  async search(gameName, options = {}) {
    try {
      // 如果提供了Tavily数据，解析它
      if (options.taptap && options.taptap.searchResult) {
        // 先解析搜索结果获取游戏ID
        let result = this.parseTavilyResult(options.taptap.searchResult, gameName);
        
        // 如果有提取结果，解析详情页数据
        if (result && options.taptap.extractResult) {
          const extractData = this.parseTavilyExtract(options.taptap.extractResult, gameName);
          if (extractData) {
            result = { ...result, ...extractData };
          }
        }
        
        if (result) {
          console.log(`[${this.displayName}] 找到: ${result.name}`);
          console.log(`[${this.displayName}] 关注数: ${result.reserveCount || '未获取'}`);
          return this.normalizeResult(result);
        }
      }
      
      // 如果没有数据，提示需要配置
      if (!this.tavilyApiKey) {
        console.log(`[${this.displayName}] 需要Tavily API Key配置`);
      } else {
        console.log(`[${this.displayName}] 需要Tavily数据: ${gameName}`);
      }
      return null;
      
    } catch (error) {
      console.error(`[${this.displayName}] 搜索失败:`, error.message);
      return null;
    }
  }

  /**
   * 解析Tavily搜索结果
   */
  parseTavilyResult(tavilyResult, searchName) {
    if (!tavilyResult || !tavilyResult.results || tavilyResult.results.length === 0) {
      return null;
    }
    
    // 查找游戏详情页链接
    let gameUrl = null;
    let gameId = null;
    
    for (const result of tavilyResult.results) {
      // 匹配 /app/{id} 格式的链接
      const appMatch = result.url.match(/taptap\.cn\/app\/(\d+)/);
      if (appMatch) {
        gameId = appMatch[1];
        gameUrl = result.url;
        break;
      }
    }
    
    if (!gameId) {
      return null;
    }
    
    // 从第一个结果中提取基础信息
    const firstResult = tavilyResult.results[0];
    
    return {
      name: searchName,
      sourceUrl: gameUrl,
      gameId: gameId,
      platform: '手游'
    };
  }

  /**
   * 解析Tavily提取的详情页数据
   */
  parseTavilyExtract(extractResult, searchName) {
    if (!extractResult || !extractResult.raw_content) {
      return null;
    }
    
    const content = extractResult.raw_content;
    const data = {
      name: searchName,
      platform: '手游'
    };
    
    // 提取关注数（格式：X万关注 或 X万评价 Y万关注）
    const followMatch = content.match(/(\d+\.?\d*)\s*万\s*关注/);
    if (followMatch) {
      data.reserveCount = this.parseNumber(followMatch[1] + '万');
    }
    
    // 提取评价数
    const reviewMatch = content.match(/(\d+\.?\d*)\s*万?\s*评价/);
    if (reviewMatch) {
      data.reviewCount = this.parseNumber(reviewMatch[1] + (reviewMatch[0].includes('万') ? '万' : ''));
    }
    
    // 提取评分
    const ratingMatch = content.match(/(\d+\.\d)\s*分/);
    if (ratingMatch) {
      data.rating = parseFloat(ratingMatch[1]);
    }
    
    // 提取发行商
    const publisherMatch = content.match(/发行[·•]\s*([^\s]+)/);
    if (publisherMatch) {
      data.publisher = publisherMatch[1];
    }
    
    // 提取标签
    const tags = [];
    const tagKeywords = ['策略', '回合制', '三国', 'RPG', '卡牌', '动作', '冒险', 'MMO', '角色扮演'];
    for (const keyword of tagKeywords) {
      if (content.includes(keyword)) {
        tags.push(keyword);
      }
    }
    if (tags.length > 0) {
      data.tags = tags;
    }
    
    // 提取简介
    const descMatch = content.match(/开发者的话\s*([^【\]]+)/);
    if (descMatch) {
      data.description = descMatch[1].trim().substring(0, 200);
    }
    
    // 提取游戏ID
    const idMatch = extractResult.url?.match(/\/app\/(\d+)/);
    if (idMatch) {
      data.gameId = idMatch[1];
      data.sourceUrl = `https://www.taptap.cn/app/${idMatch[1]}`;
    }
    
    return data;
  }

  /**
   * 标准化结果
   */
  normalizeResult(data) {
    const result = super.normalizeResult(data);
    result.gameId = data.gameId || null;
    result.reviewCount = data.reviewCount || null;
    return result;
  }

  /**
   * 生成搜索URL
   */
  getSearchUrl(gameName) {
    return `${this.searchUrl}/${encodeURIComponent(gameName)}`;
  }
  
  /**
   * 生成Tavily搜索查询
   */
  getTavilySearchQuery(gameName) {
    return `${gameName} TapTap`;
  }
  
  /**
   * 生成Tavily搜索域名限制
   */
  getTavilyIncludeDomains() {
    return 'taptap.cn';
  }
}

module.exports = TapTapSearcher;
