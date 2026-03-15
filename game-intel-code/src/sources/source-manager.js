/**
 * 数据源管理器 - 整合多个数据源
 */

const P16Source = require('./p16-source');
const Ali213Source = require('./ali213-source');
const SteamSource = require('./steam-source');
const Source17173 = require('./17173-source');
const VGTimesSource = require('./vgtimes-source');
const YystvSource = require('./yystv-source');
const TapTapSource = require('./taptap-source');

class SourceManager {
  constructor(config = {}) {
    this.sources = [
      new P16Source(config.p16),
      new TapTapSource(config.taptap),
      new Source17173(config['17173']),
      new Ali213Source(config.ali213),
      new VGTimesSource(config.vgtimes),
      new SteamSource(config.steam),
      new YystvSource(config.yystv)
    ];
    
    // 按优先级排序
    this.sources.sort((a, b) => a.priority - b.priority);
  }

  /**
   * 扫描所有数据源
   * @param {Object} options - 可选参数
   * @param {Object} options.snapshots - 预获取的快照数据 { sourceName: snapshot }
   */
  async scanAll(options = {}) {
    console.log('📡 开始扫描所有数据源...');
    
    const results = await Promise.allSettled(
      this.sources
        .filter(s => s.enabled)
        .map(source => {
          // 检查是否有预获取的快照
          const snapshot = options.snapshots?.[source.name];
          const scanOptions = snapshot ? { snapshot } : {};
          return source.scan(scanOptions);
        })
    );

    const allGames = [];
    const errors = [];
    const stats = {
      totalSources: this.sources.length,
      successCount: 0,
      failedCount: 0,
      totalGames: 0,
      bySource: {}
    };

    results.forEach((result, index) => {
      const source = this.sources[index];
      
      if (result.status === 'fulfilled' && result.value.success) {
        const games = result.value.games;
        allGames.push(...games);
        stats.successCount++;
        stats.totalGames += games.length;
        stats.bySource[source.name] = {
          success: true,
          count: games.length
        };
      } else {
        const error = result.status === 'rejected' 
          ? result.reason?.message 
          : result.value?.error;
        errors.push({
          source: source.name,
          error: error
        });
        stats.failedCount++;
        stats.bySource[source.name] = {
          success: false,
          error: error
        };
      }
    });

    // 去重（基于游戏名）
    const uniqueGames = this.deduplicateGames(allGames);

    console.log(`📡 扫描完成: ${stats.successCount}/${stats.totalSources} 数据源成功, ${uniqueGames.length} 款游戏`);

    return {
      success: stats.successCount > 0,
      games: uniqueGames,
      stats,
      errors,
      scannedAt: new Date().toISOString()
    };
  }

  /**
   * 游戏去重
   */
  deduplicateGames(games) {
    const seen = new Map();
    
    games.forEach(game => {
      const key = game.name.toLowerCase().trim();
      
      if (!seen.has(key)) {
        seen.set(key, game);
      } else {
        // 合并平台信息
        const existing = seen.get(key);
        if (existing.platform !== game.platform) {
          existing.platform = `${existing.platform}/${game.platform}`;
        }
        // 保留更多来源
        if (!existing.otherSources) {
          existing.otherSources = [];
        }
        existing.otherSources.push(game.source);
      }
    });

    return Array.from(seen.values());
  }

  /**
   * 获取数据源状态
   */
  getSourceStatus() {
    return this.sources.map(s => ({
      name: s.name,
      priority: s.priority,
      enabled: s.enabled
    }));
  }
}

module.exports = SourceManager;
