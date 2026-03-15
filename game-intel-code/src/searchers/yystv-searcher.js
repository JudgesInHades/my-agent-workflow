/**
 * 游研社 搜索器
 * 搜索URL：https://www.yystv.cn/search?keyword={gameName}
 * 
 * 可获取数据：
 * - 评分
 * - 中文支持
 * - 平台信息
 * - 发售日期
 */

const BaseSearcher = require('./base-searcher');

class YystvSearcher extends BaseSearcher {
  constructor(config = {}) {
    super({
      name: 'yystv',
      displayName: '游研社',
      searchUrl: 'https://www.yystv.cn/search',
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
    let englishName = null;
    let gameUrl = null;
    let rating = null;
    let hasChinese = false;
    let platform = '';
    let releaseDate = null;
    let genre = null;
    
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      
      if (this.isBestMatch(searchName, text, 0.7)) {
        gameName = text;
        
        // 查找游戏链接
        for (const url of urls) {
          if (url.includes('/g/')) {
            gameUrl = url.startsWith('http') ? url : `https://www.yystv.cn${url}`;
            break;
          }
        }
        
        // 向后查找数据
        for (let j = i + 1; j < Math.min(i + 20, texts.length); j++) {
          const nextText = texts[j];
          
          // 评分（格式：数字.数字）
          const ratingMatch = nextText.match(/^(\d+\.?\d*)$/);
          if (ratingMatch && parseFloat(nextText) <= 10 && !rating) {
            rating = parseFloat(nextText);
            continue;
          }
          
          // 中文标识
          if (nextText === '中文') {
            hasChinese = true;
            continue;
          }
          
          // 平台
          const platforms = ['PC', 'PS5', 'PS4', 'Xbox', 'NS', 'Switch'];
          for (const p of platforms) {
            if (nextText.includes(p) && !platform.includes(p)) {
              platform = platform ? `${platform} ${p}` : p;
            }
          }
          
          // 日期
          const dateMatch = nextText.match(/^(\d{4}-\d{2}-\d{2})$/);
          if (dateMatch) {
            releaseDate = dateMatch[1];
            continue;
          }
          
          // 英文名（包含英文字母）
          if (nextText.match(/^[A-Za-z][A-Za-z\s:]+$/) && nextText.length > 3 && !englishName) {
            englishName = nextText;
            continue;
          }
          
          // 类型
          const genres = ['视觉小说', '国产', '独立', '冒险', '射击', '动作', '模拟', '策略', '角色扮演', 'RPG'];
          for (const g of genres) {
            if (nextText.includes(g) && !genre) {
              genre = g;
              break;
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
      englishName: englishName,
      rating: rating,
      hasChinese: hasChinese,
      platform: platform || '未知',
      releaseDate: releaseDate,
      genre: genre,
      sourceUrl: gameUrl
    };
  }

  /**
   * 标准化结果（扩展：添加中文支持标识）
   */
  normalizeResult(data) {
    const result = super.normalizeResult(data);
    result.hasChinese = data.hasChinese || false;
    return result;
  }

  /**
   * 生成搜索URL
   */
  getSearchUrl(gameName) {
    return `${this.searchUrl}?keyword=${encodeURIComponent(gameName)}`;
  }
}

module.exports = YystvSearcher;
