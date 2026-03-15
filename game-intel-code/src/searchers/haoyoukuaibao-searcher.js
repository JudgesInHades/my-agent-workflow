/**
 * 好游快爆 搜索器
 * 搜索URL：https://m.3839.com/search/
 * 详情页：https://m.3839.com/a/{id}.htm
 * 
 * 可获取数据：
 * - 评分
 * - 预约人数（关键数据）
 * - 开发商
 * - 发行商
 * - 标签
 * - 简介
 * - 上线时间
 */

const BaseSearcher = require('./base-searcher');

class HaoyouKuaibaoSearcher extends BaseSearcher {
  constructor(config = {}) {
    super({
      name: 'haoyoukuaibao',
      displayName: '好游快爆',
      searchUrl: 'https://m.3839.com/search/',
      ...config
    });
  }

  /**
   * 搜索游戏
   */
  async search(gameName, options = {}) {
    try {
      if (!options.snapshot) {
        console.log(`[${this.displayName}] 需要browser快照: ${this.getSearchUrl(gameName)}`);
        return null;
      }
      
      const result = this.parseSnapshot(options.snapshot, gameName);
      
      if (!result) {
        console.log(`[${this.displayName}] 未找到: ${gameName}`);
        return null;
      }
      
      console.log(`[${this.displayName}] 找到: ${result.name}`);
      return this.normalizeResult(result);
      
    } catch (error) {
      console.error(`[${this.displayName}] 搜索失败:`, error.message);
      return null;
    }
  }

  /**
   * 解析browser快照（支持搜索页和详情页）
   */
  parseSnapshot(snapshot, searchName) {
    let content = snapshot;
    if (typeof snapshot === 'string') {
      try {
        content = JSON.parse(snapshot);
      } catch (e) {
        content = snapshot;
      }
    }
    
    const snapshotStr = JSON.stringify(content);
    
    // 提取文本
    const texts = [];
    const textPattern = /"text":\s*"([^"]+)"/g;
    let match;
    while ((match = textPattern.exec(snapshotStr)) !== null) {
      texts.push(match[1]);
    }
    
    // 提取链接
    const urls = [];
    const urlPattern = /"url":\s*"([^"]+)"/g;
    let urlMatch;
    while ((urlMatch = urlPattern.exec(snapshotStr)) !== null) {
      urls.push(urlMatch[1]);
    }
    
    // 判断是详情页还是搜索页
    const isDetailPage = snapshotStr.includes('开发商') && snapshotStr.includes('发行商');
    
    if (isDetailPage) {
      return this.parseDetailPage(snapshotStr, texts, urls, searchName);
    } else {
      return this.parseSearchPage(texts, urls, searchName);
    }
  }

  /**
   * 解析详情页
   */
  parseDetailPage(snapshotStr, texts, urls, searchName) {
    const data = {
      name: searchName,
      platform: '手游'
    };
    
    // 提取评分
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      // 评分格式：数字.数字
      const ratingMatch = text.match(/^(\d+\.\d+)$/);
      if (ratingMatch && parseFloat(text) <= 10 && !data.rating) {
        data.rating = parseFloat(text);
      }
      
      // 预约人数
      if (text.match(/^\d+$/) && parseInt(text) > 1000) {
        if (!data.reserveCount) {
          // 检查附近是否有"预约人数"文本
          for (let j = Math.max(0, i - 3); j <= Math.min(texts.length - 1, i + 3); j++) {
            if (texts[j].includes('预约')) {
              data.reserveCount = parseInt(text);
              break;
            }
          }
        }
      }
    }
    
    // 提取开发商、发行商、标签等（从文本中提取）
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      if (text === '开发商' && i + 1 < texts.length) {
        data.developer = texts[i + 1];
      }
      
      if (text === '发行商' && i + 1 < texts.length) {
        data.publisher = texts[i + 1];
      }
      
      // 标签
      const tags = ['回合', 'MMO', '策略', '三国', '收集', '养成', 'RPG', '卡牌', '动作', '冒险'];
      if (tags.some(t => text.includes(t)) && text.length < 10) {
        if (!data.tags) data.tags = [];
        if (!data.tags.includes(text)) {
          data.tags.push(text);
        }
      }
    }
    
    // 提取简介（较长文本）
    for (const text of texts) {
      if (text.length > 50 && !text.includes('http') && !text.includes('点击')) {
        data.description = text;
        break;
      }
    }
    
    // 提取详情页链接
    for (const url of urls) {
      if (url.includes('/a/') && url.endsWith('.htm')) {
        data.sourceUrl = url.startsWith('http') ? url : `https://m.3839.com${url}`;
        break;
      }
    }
    
    return data;
  }

  /**
   * 解析搜索页
   */
  parseSearchPage(texts, urls, searchName) {
    let gameName = null;
    let gameUrl = null;
    
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      if (this.isBestMatch(searchName, text, 0.7)) {
        gameName = text;
        
        // 查找游戏链接
        for (const url of urls) {
          if (url.includes('/a/') && url.endsWith('.htm')) {
            gameUrl = url.startsWith('http') ? url : `https://m.3839.com${url}`;
            break;
          }
        }
        
        break;
      }
    }
    
    if (!gameName) {
      return null;
    }
    
    return {
      name: gameName,
      sourceUrl: gameUrl,
      platform: '手游'
    };
  }

  /**
   * 标准化结果
   */
  normalizeResult(data) {
    const result = super.normalizeResult(data);
    result.tags = data.tags || [];
    return result;
  }

  /**
   * 生成搜索URL
   */
  getSearchUrl(gameName) {
    return `${this.searchUrl}?keyword=${encodeURIComponent(gameName)}`;
  }
}

module.exports = HaoyouKuaibaoSearcher;
