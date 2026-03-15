/**
 * 搜索器管理器 - 统一管理所有渠道搜索器，实现交叉验证
 */

const TapTapSearcher = require('./taptap-searcher');
const HaoyouKuaibaoSearcher = require('./haoyoukuaibao-searcher');
const BilibiliSearcher = require('./bilibili-searcher');
const BilibiliPVSearcher = require('./bilibili-pv-searcher');
const SteamSearcher = require('./steam-searcher');
const YystvSearcher = require('./yystv-searcher');

class SearcherManager {
  constructor(config = {}) {
    // 初始化所有搜索器
    this.searchers = {
      taptap: new TapTapSearcher(config.taptap),
      haoyoukuaibao: new HaoyouKuaibaoSearcher(config.haoyoukuaibao),
      bilibili: new BilibiliSearcher(config.bilibili),
      'bilibili-pv': new BilibiliPVSearcher(config['bilibili-pv']),
      steam: new SteamSearcher(config.steam),
      yystv: new YystvSearcher(config.yystv)
    };
    
    // 搜索优先级（按数据质量排序）
    this.priority = ['steam', 'taptap', 'yystv', 'bilibili', 'bilibili-pv', 'haoyoukuaibao'];
  }

  /**
   * 在所有渠道搜索游戏
   * @param {string} gameName - 游戏名称
   * @param {Object} options - 可选参数
   * @param {Object} options.snapshots - 预获取的快照 { searcherName: snapshot }
   */
  async searchAll(gameName, options = {}) {
    console.log(`[SearcherManager] 开始搜索: ${gameName}`);
    
    const results = {};
    const promises = [];
    
    for (const [name, searcher] of Object.entries(this.searchers)) {
      if (!searcher.enabled) continue;
      
      // 构造搜索器特定的参数
      const searcherOptions = {
        snapshot: options.snapshots?.[name],
        steamData: options.steamData,
        // TapTap专用参数
        taptap: options.taptap,
        // 其他搜索器专用参数可以在这里添加
        ...options[name] // 支持任意搜索器专用参数
      };
      
      promises.push(
        searcher.search(gameName, searcherOptions).then(result => {
          if (result) {
            results[name] = result;
          }
        }).catch(error => {
          console.error(`[${name}] 搜索失败:`, error.message);
        })
      );
    }
    
    // 并行搜索所有渠道
    await Promise.all(promises);
    
    console.log(`[SearcherManager] 找到 ${Object.keys(results).length} 个渠道数据`);
    
    return results;
  }

  /**
   * 交叉验证并合并数据
   * @param {Object} baseData - 基础数据（来自Scanner）
   * @param {Object} searchResults - 搜索结果（来自各渠道）
   */
  mergeAndValidate(baseData, searchResults) {
    const merged = {
      // 基础信息
      name: baseData.name,
      publisher: baseData.publisher || '',
      developer: baseData.developer || '',
      releaseDate: baseData.date || baseData.releaseDate || '',
      platform: baseData.platform || '',
      genre: baseData.type || baseData.genre || '',
      description: baseData.description || '',
      
      // 英文名
      englishName: null,
      
      // 预约数（关键数据，从所有渠道收集）
      reserveCount: null,
      reserveCountBySource: {},
      
      // 评分
      rating: null,
      ratingBySource: {},
      
      // 其他数据
      followCount: null,
      downloadCount: null,
      videoCount: null,
      hasChinese: false,
      tags: [],
      
      // PV播放量（B站）
      pvViews: null,
      pvList: [],
      officialAccount: null,
      bilibiliFans: null,
      
      // 来源信息
      sources: [baseData.source],
      sourceUrls: baseData.sourceUrl ? [baseData.sourceUrl] : [],
      
      // 验证状态
      validated: false,
      validatedAt: new Date().toISOString()
    };
    
    // 合并各渠道数据
    for (const [source, data] of Object.entries(searchResults)) {
      // 验证名称
      if (data.name && this.validateName(merged.name, data.name)) {
        merged.validated = true;
      }
      
      // 英文名（优先Steam）
      if (!merged.englishName && data.englishName) {
        merged.englishName = data.englishName;
      }
      
      // 开发商（优先Steam）
      if (!merged.developer && data.developer) {
        merged.developer = data.developer;
      }
      
      // 发行商
      if (!merged.publisher && data.publisher) {
        merged.publisher = data.publisher;
      }
      
      // 平台（合并所有平台）
      if (data.platform && !merged.platform.includes(data.platform)) {
        merged.platform = merged.platform ? `${merged.platform} ${data.platform}` : data.platform;
      }
      
      // 类型
      if (!merged.genre && data.genre) {
        merged.genre = data.genre;
      }
      
      // 标签（合并所有标签）
      if (data.tags && data.tags.length > 0) {
        if (!merged.tags) merged.tags = [];
        for (const tag of data.tags) {
          // 过滤掉游戏名
          if (tag !== merged.name && !merged.tags.includes(tag)) {
            merged.tags.push(tag);
          }
        }
      }
      
      // 简介
      if (!merged.description && data.description) {
        merged.description = data.description;
      }
      
      // 预约数（关键数据）
      if (data.reserveCount) {
        merged.reserveCountBySource[source] = data.reserveCount;
        if (!merged.reserveCount) {
          merged.reserveCount = data.reserveCount;
        }
      }
      
      // 评分
      if (data.rating) {
        merged.ratingBySource[source] = data.rating;
        if (!merged.rating) {
          merged.rating = data.rating;
        }
      }
      
      // Steam关注数
      if (data.followCount && source === 'steam') {
        merged.followCount = data.followCount;
      }
      
      // 下载量
      if (data.downloadCount) {
        merged.downloadCount = data.downloadCount;
      }
      
      // 视频数
      if (data.videoCount) {
        merged.videoCount = data.videoCount;
      }
      
      // PV播放量（B站PV搜索器）
      if (data.pvViews && source === 'bilibili-pv') {
        merged.pvViews = data.pvViews;
        merged.pvList = data.pvList || [];
        merged.officialAccount = data.officialAccount;
        merged.bilibiliFans = data.fans;
      }
      
      // 中文支持
      if (data.hasChinese) {
        merged.hasChinese = true;
      }
      
      // 来源
      if (!merged.sources.includes(source)) {
        merged.sources.push(source);
      }
      
      if (data.sourceUrl && !merged.sourceUrls.includes(data.sourceUrl)) {
        merged.sourceUrls.push(data.sourceUrl);
      }
    }
    
    return merged;
  }

  /**
   * 验证名称匹配
   */
  validateName(name1, name2) {
    const normalize = (name) => {
      return String(name || '')
        .toLowerCase()
        .replace(/[：:·\-_\s]/g, '')
        .replace(/[（(].*[）)]/g, '')
        .trim();
    };
    
    const n1 = normalize(name1);
    const n2 = normalize(name2);
    
    return n1 === n2 || n1.includes(n2) || n2.includes(n1);
  }

  /**
   * 获取指定数据源的解析器
   */
  getAnalyzer(source) {
    return this.searchers[source];
  }

  /**
   * 获取支持的搜索器列表
   */
  getSupportedSearchers() {
    return Object.keys(this.searchers);
  }

  /**
   * 注册自定义搜索器
   */
  registerSearcher(name, searcher) {
    this.searchers[name] = searcher;
    console.log(`[SearcherManager] 注册搜索器: ${name}`);
  }
}

module.exports = SearcherManager;
