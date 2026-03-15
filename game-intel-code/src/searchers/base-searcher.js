/**
 * 搜索器基类 - 所有渠道搜索器必须继承此类
 */

class BaseSearcher {
  constructor(config = {}) {
    this.name = config.name || 'base';
    this.displayName = config.displayName || '基础搜索器';
    this.searchUrl = config.searchUrl || '';
    this.timeout = config.timeout || 30000;
    this.enabled = config.enabled !== false;
  }

  /**
   * 搜索游戏 - 子类必须实现
   * @param {string} gameName - 游戏名称
   * @param {Object} options - 可选参数
   * @returns {Promise<Object|null>} 搜索结果
   */
  async search(gameName, options = {}) {
    throw new Error('子类必须实现 search() 方法');
  }

  /**
   * 标准化搜索结果
   */
  normalizeResult(data) {
    return {
      // 基础信息
      name: data.name || '',
      publisher: data.publisher || '',
      developer: data.developer || '',
      releaseDate: data.releaseDate || '',
      platform: data.platform || '',
      genre: data.genre || '',
      description: data.description || '',
      
      // 关键数据：预约数
      reserveCount: data.reserveCount || data.followCount || data.preorderCount || null,
      
      // 其他数据
      rating: data.rating || null,
      followCount: data.followCount || null,
      downloadCount: data.downloadCount || null,
      videoCount: data.videoCount || null,
      
      // 来源信息
      source: this.name,
      sourceUrl: data.sourceUrl || '',
      searchedAt: new Date().toISOString()
    };
  }

  /**
   * 清理文本
   */
  cleanText(text) {
    if (!text) return '';
    return text
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * 解析数字（支持万、亿单位）
   */
  parseNumber(text) {
    if (!text) return null;
    if (typeof text === 'number') return text;
    
    const str = String(text).replace(/[,\s]/g, '');
    
    // 匹配数字+单位
    const match = str.match(/([\d.]+)\s*([万亿])?/);
    if (!match) return null;
    
    let num = parseFloat(match[1]);
    const unit = match[2];
    
    if (unit === '万') num *= 10000;
    if (unit === '亿') num *= 100000000;
    
    return Math.floor(num);
  }

  /**
   * 解析评分（支持多种格式）
   */
  parseRating(text) {
    if (!text) return null;
    if (typeof text === 'number') return text;
    
    // 匹配 X.X 或 X分 格式
    const match = String(text).match(/([\d.]+)/);
    if (!match) return null;
    
    const rating = parseFloat(match[1]);
    
    // 判断是否是10分制还是100分制
    if (rating > 10) {
      return rating / 10; // 转换为10分制
    }
    
    return rating;
  }

  /**
   * 计算名称相似度（用于匹配）
   */
  calculateSimilarity(name1, name2) {
    const s1 = this.normalizeName(name1);
    const s2 = this.normalizeName(name2);
    
    if (s1 === s2) return 1.0;
    if (s1.includes(s2) || s2.includes(s1)) return 0.8;
    
    // 简单的字符重叠率
    const chars1 = new Set(s1.split(''));
    const chars2 = new Set(s2.split(''));
    const intersection = new Set([...chars1].filter(x => chars2.has(x)));
    const union = new Set([...chars1, ...chars2]);
    
    return intersection.size / union.size;
  }

  /**
   * 标准化名称（用于比较）
   */
  normalizeName(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[：:·\-_\s]/g, '')
      .replace(/[（(].*[）)]/g, '') // 移除括号内容
      .trim();
  }

  /**
   * 判断是否是最佳匹配
   */
  isBestMatch(searchName, resultName, threshold = 0.7) {
    return this.calculateSimilarity(searchName, resultName) >= threshold;
  }
}

module.exports = BaseSearcher;
