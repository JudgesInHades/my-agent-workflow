/**
 * Steam 搜索器
 * 搜索URL：https://store.steampowered.com/search/?term={gameName}
 * 
 * 可获取数据：
 * - 关注者数
 * - 评测数
 * - 开发商
 * - 发行商
 * - 价格
 */

const BaseSearcher = require('./base-searcher');

class SteamSearcher extends BaseSearcher {
  constructor(config = {}) {
    super({
      name: 'steam',
      displayName: 'Steam',
      searchUrl: 'https://store.steampowered.com/search',
      ...config
    });
  }

  /**
   * 搜索游戏
   */
  async search(gameName, options = {}) {
    try {
      // 优先使用Steam API数据
      if (options.steamData) {
        const result = this.parseSteamApiData(options.steamData, gameName);
        if (result) {
          console.log(`[${this.displayName}] 找到(API): ${result.name}`);
          return this.normalizeResult(result);
        }
      }
      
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
   * 解析Steam API数据
   */
  parseSteamApiData(steamData, searchName) {
    // Steam API返回格式：{ appid: { data: {...} } }
    for (const [appId, appData] of Object.entries(steamData)) {
      const data = appData.data;
      if (!data) continue;
      
      // 检查名称匹配
      if (this.isBestMatch(searchName, data.name, 0.7)) {
        return {
          name: data.name,
          englishName: data.name,
          developer: data.developers?.[0] || '',
          publisher: data.publishers?.[0] || '',
          releaseDate: data.release_date?.date || '',
          genre: Object.values(data.genres || {}).map(g => g.description).join(','),
          description: data.short_description || '',
          followCount: data.recommendations?.total || null,
          reserveCount: data.recommendations?.total || null, // Steam关注数作为预约数
          rating: data.metacritic?.score ? data.metacritic.score / 10 : null,
          price: data.is_free ? '免费' : (data.price_overview?.final_formatted || ''),
          sourceUrl: `https://store.steampowered.com/app/${appId}`,
          platform: 'PC',
          steamAppId: appId
        };
      }
    }
    
    return null;
  }

  /**
   * 解析browser快照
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
    
    let gameName = null;
    let gameUrl = null;
    let appId = null;
    let developer = null;
    let publisher = null;
    let price = null;
    
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      if (this.isBestMatch(searchName, text, 0.7)) {
        gameName = text;
        
        // 查找Steam应用链接
        for (const url of urls) {
          const appMatch = url.match(/\/app\/(\d+)/);
          if (appMatch) {
            appId = appMatch[1];
            gameUrl = `https://store.steampowered.com/app/${appId}`;
            break;
          }
        }
        
        // 向后查找数据
        for (let j = i + 1; j < Math.min(i + 15, texts.length); j++) {
          const nextText = texts[j];
          
          // 价格
          if (nextText.includes('¥') || nextText.includes('免费')) {
            price = nextText;
            continue;
          }
          
          // 开发商/发行商
          if (nextText.length > 3 && nextText.length < 50) {
            if (!developer && !nextText.match(/^[\d.]+$/)) {
              developer = nextText;
            }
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
      englishName: gameName,
      developer: developer,
      publisher: publisher || developer,
      price: price,
      sourceUrl: gameUrl,
      platform: 'PC',
      steamAppId: appId
    };
  }

  /**
   * 标准化结果（扩展：添加Steam特有数据）
   */
  normalizeResult(data) {
    const result = super.normalizeResult(data);
    result.steamAppId = data.steamAppId || null;
    result.price = data.price || null;
    return result;
  }

  /**
   * 生成搜索URL
   */
  getSearchUrl(gameName) {
    return `${this.searchUrl}/?term=${encodeURIComponent(gameName)}`;
  }
}

module.exports = SteamSearcher;
