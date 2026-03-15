/**
 * 哔哩哔哩游戏 搜索器
 * 搜索URL：https://www.biligame.com/search/?keyword={gameName}
 * 
 * 可获取数据：
 * - 评分
 * - 预约数
 * - 标签
 * - 游戏类型
 */

const BaseSearcher = require('./base-searcher');

class BilibiliSearcher extends BaseSearcher {
  constructor(config = {}) {
    super({
      name: 'bilibili',
      displayName: '哔哩哔哩游戏',
      searchUrl: 'https://www.biligame.com/search/',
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
    const isDetailPage = snapshotStr.includes('人已预约') || snapshotStr.includes('开发商');
    
    if (isDetailPage) {
      return this.parseDetailPage(snapshotStr, texts, urls, searchName);
    } else {
      return this.parseSearchPage(snapshotStr, texts, urls, searchName);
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
    
    // 提取预约数（格式：XXX人已预约）
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      // 预约数
      const reserveMatch = text.match(/(\d+)人已预约/);
      if (reserveMatch) {
        data.reserveCount = parseInt(reserveMatch[1]);
      }
      
      // 纯数字预约数（前面可能是"XXX人已预约"被拆分）
      if (text.match(/^\d+$/) && parseInt(text) > 10 && parseInt(text) < 10000000) {
        // 检查附近是否有"人已预约"
        for (let j = Math.max(0, i - 2); j <= Math.min(texts.length - 1, i + 2); j++) {
          if (texts[j].includes('预约')) {
            data.reserveCount = parseInt(text);
            break;
          }
        }
      }
    }
    
    // 提取开发商
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      if (text === '开发商' && i + 1 < texts.length) {
        data.developer = texts[i + 1];
      }
      
      if (text.includes('开发商：')) {
        const devMatch = text.match(/开发商[：:]\s*(.+)/);
        if (devMatch) {
          data.developer = devMatch[1];
        }
      }
    }
    
    // 提取标签（角色扮演、策略、回合制等）
    const tags = [];
    const tagKeywords = ['角色扮演', '策略', '回合制', '三国', '武将', 'MMO', '卡牌', '动作', '冒险', 'RPG', '二次元', '放置'];
    for (const text of texts) {
      for (const keyword of tagKeywords) {
        if (text.includes(keyword) && !tags.includes(keyword)) {
          tags.push(keyword);
        }
      }
    }
    if (tags.length > 0) {
      data.tags = tags;
    }
    
    // 提取简介（较短文本，通常在游戏名后面）
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      // 跳过预约数文本
      if (text.includes('人已预约') || text.match(/^\d+人已预约$/)) {
        continue;
      }
      
      if (text.length > 5 && text.length < 50 && !text.includes('http') && !text.includes('评价') && !text.match(/^\d+$/)) {
        // 检查前面是否是游戏名
        for (let j = Math.max(0, i - 3); j < i; j++) {
          if (this.isBestMatch(searchName, texts[j], 0.7)) {
            data.description = text;
            break;
          }
        }
        if (data.description) break;
      }
    }
    
    // 提取详情页链接
    for (const url of urls) {
      if (url.includes('/detail/')) {
        data.sourceUrl = url.startsWith('http') ? url : `https://www.biligame.com${url}`;
        break;
      }
    }
    
    return data;
  }

  /**
   * 解析搜索页
   */
  parseSearchPage(snapshotStr, texts, urls, searchName) {
    let gameName = null;
    let gameUrl = null;
    let rating = null;
    let tags = [];
    
    // B站游戏中心格式：
    // 游戏名 -> 评分 -> 标签（用·分隔）
    
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      // 匹配游戏名
      if (this.isBestMatch(searchName, text, 0.7)) {
        gameName = text;
        
        // 查找游戏详情链接
        for (const url of urls) {
          if (url.includes('/detail/') || url.includes('biligame.com')) {
            gameUrl = url.startsWith('http') ? url : `https://www.biligame.com${url}`;
            break;
          }
        }
        
        // 向后查找数据
        for (let j = i + 1; j < Math.min(i + 15, texts.length); j++) {
          const nextText = texts[j];
          
          // 评分格式：数字.数字
          const ratingMatch = nextText.match(/^(\d+\.\d+)$/);
          if (ratingMatch && parseFloat(nextText) <= 10 && !rating) {
            rating = parseFloat(nextText);
            continue;
          }
          
          // 标签（包含·分隔符）
          if (nextText.includes('·')) {
            const tagList = nextText.split('·').map(t => t.trim()).filter(t => t);
            tags.push(...tagList);
            continue;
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
      rating: rating,
      tags: [...new Set(tags)], // 去重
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

module.exports = BilibiliSearcher;
