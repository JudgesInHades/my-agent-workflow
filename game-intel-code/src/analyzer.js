/**
 * 深度分析模块 - 多渠道交叉验证
 * 功能：在多个渠道搜索游戏，交叉验证并补充信息
 * 
 * v3.0 重构版本：
 * - 多渠道搜索（TapTap、好游快爆、B站、Steam、游研社）
 * - 交叉验证游戏信息
 * - 补充预约数等关键数据
 * - 数据合并与冲突处理
 */

const SearcherManager = require('./searchers/searcher-manager');
const TavilyHelper = require('./utils/tavily-helper');

class DeepAnalyzer {
  constructor(config = {}) {
    this.searcherManager = new SearcherManager(config);
    this.cache = new Map();
    this.cacheEnabled = config.cacheEnabled !== false;
    
    // 初始化TavilyHelper（用于TapTap WAF绕过）
    this.tavilyHelper = new TavilyHelper({
      apiKey: config.tavilyApiKey
    });
  }

  /**
   * 分析游戏详情（多渠道交叉验证）
   * @param {Object} gameInfo - 游戏基础信息
   * @param {Object} options - 可选参数
   * @param {Object} options.snapshots - 预获取的快照
   * @param {Object} options.steamData - Steam API数据
   * @param {boolean} options.useCache - 是否使用缓存
   * @param {boolean} options.autoFetchTavily - 是否自动使用Tavily获取TapTap数据
   */
  async analyzeGameDetail(gameInfo, options = {}) {
    const cacheKey = `${gameInfo.name}-${gameInfo.source}`;
    
    // 检查缓存
    if (this.cacheEnabled && options.useCache !== false && this.cache.has(cacheKey)) {
      console.log(`[DeepAnalyzer] 使用缓存: ${gameInfo.name}`);
      return this.cache.get(cacheKey);
    }
    
    console.log(`[DeepAnalyzer] 开始分析: ${gameInfo.name}`);
    
    // 如果启用自动获取TapTap数据，使用Tavily
    if (options.autoFetchTavily !== false && this.tavilyHelper.apiKey) {
      const taptapData = await this.fetchTapTapViaTavily(gameInfo.name);
      if (taptapData) {
        // TapTap搜索器期望options.taptap参数
        if (!options.taptap) {
          options.taptap = taptapData;
        }
      }
    }
    
    // 在所有渠道搜索
    const searchResults = await this.searcherManager.searchAll(gameInfo.name, options);
    
    // 合并并验证数据
    const mergedData = this.searcherManager.mergeAndValidate(gameInfo, searchResults);
    
    // 存入缓存
    if (this.cacheEnabled) {
      this.cache.set(cacheKey, mergedData);
    }
    
    return mergedData;
  }

  /**
   * 通过Tavily获取TapTap数据
   */
  async fetchTapTapViaTavily(gameName) {
    try {
      if (!this.tavilyHelper || !this.tavilyHelper.apiKey) {
        console.log(`[DeepAnalyzer] TavilyHelper未配置或API Key缺失`);
        return null;
      }
      
      console.log(`[DeepAnalyzer] 使用Tavily获取TapTap数据: ${gameName}`);
      
      // 搜索游戏
      const searchResult = await this.tavilyHelper.search(
        `${gameName} TapTap`,
        {
          includeDomains: 'taptap.cn',
          maxResults: 5
        }
      );
      
      if (!searchResult.results || searchResult.results.length === 0) {
        console.log(`[DeepAnalyzer] TapTap未找到: ${gameName}`);
        return null;
      }
      
      // 从所有结果中提取游戏ID
      let gameId = null;
      for (const result of searchResult.results) {
        const idMatch = result.url.match(/taptap\.cn\/app\/(\d+)/);
        if (idMatch) {
          gameId = idMatch[1];
          break;
        }
      }
      
      if (!gameId) {
        console.log(`[DeepAnalyzer] TapTap未找到游戏ID: ${gameName}`);
        return null;
      }
      
      // 构造游戏详情页URL
      const gameUrl = `https://www.taptap.cn/app/${gameId}`;
      console.log(`[DeepAnalyzer] TapTap游戏详情页: ${gameUrl}`);
      
      // 提取详情页
      const extractResult = await this.tavilyHelper.extract(gameUrl);
      
      // 返回组合数据
      return {
        searchResult: searchResult,
        extractResult: extractResult
      };
      
    } catch (error) {
      console.error(`[DeepAnalyzer] Tavily获取失败:`, error.message);
      return null;
    }
  }

  /**
   * 批量分析游戏
   * @param {Array} games - 游戏列表
   * @param {Object} options - 可选参数
   */
  async analyzeBatch(games, options = {}) {
    console.log(`[DeepAnalyzer] 开始批量分析 ${games.length} 款游戏`);
    
    const results = [];
    
    for (const game of games) {
      try {
        const analyzed = await this.analyzeGameDetail(game, options);
        results.push(analyzed);
      } catch (error) {
        console.error(`[DeepAnalyzer] 分析失败: ${game.name}`, error.message);
        results.push(this.getDefaultResult(game));
      }
    }
    
    console.log(`[DeepAnalyzer] 批量分析完成: ${results.length} 款`);
    return results;
  }

  /**
   * 获取默认结果（分析失败时）
   */
  getDefaultResult(game) {
    return {
      name: game.name,
      publisher: game.publisher || '',
      developer: game.publisher || '',
      releaseDate: game.date || game.releaseDate || '',
      platform: game.platform || '未知',
      genre: game.type || game.genre || '',
      description: '',
      englishName: null,
      reserveCount: null,
      reserveCountBySource: {},
      rating: null,
      ratingBySource: {},
      followCount: null,
      downloadCount: null,
      videoCount: null,
      hasChinese: false,
      sources: [game.source],
      sourceUrls: game.sourceUrl ? [game.sourceUrl] : [],
      validated: false,
      validatedAt: new Date().toISOString(),
      error: true
    };
  }

  /**
   * 清除缓存
   */
  clearCache() {
    this.cache.clear();
    console.log('[DeepAnalyzer] 缓存已清除');
  }

  /**
   * 获取支持的搜索器列表
   */
  getSupportedSearchers() {
    return this.searcherManager.getSupportedSearchers();
  }

  /**
   * 注册自定义搜索器
   */
  registerSearcher(name, searcher) {
    this.searcherManager.registerSearcher(name, searcher);
  }
}

module.exports = DeepAnalyzer;
