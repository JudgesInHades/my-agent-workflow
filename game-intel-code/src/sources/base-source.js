/**
 * 数据源基类 - 所有数据源必须继承此类
 */
class BaseSource {
  constructor(config = {}) {
    this.name = config.name || 'unknown';
    this.priority = config.priority || 1; // 1=最高
    this.enabled = config.enabled !== false;
  }

  /**
   * 扫描游戏列表 - 子类必须实现
   * @returns {Promise<{success: boolean, games: Array, error?: string}>}
   */
  async scan() {
    throw new Error('子类必须实现 scan() 方法');
  }

  /**
   * 标准化游戏数据格式
   */
  normalizeGame(rawGame) {
    return {
      name: rawGame.name || '',
      date: rawGame.date || rawGame.releaseDate || '',
      status: rawGame.status || '未知',
      publisher: rawGame.publisher || rawGame.developer || '',
      type: rawGame.type || rawGame.genre || '未知',
      platform: rawGame.platform || '未知',
      sourceUrl: rawGame.sourceUrl || rawGame.url || '',
      source: this.name,
      raw: rawGame // 保留原始数据
    };
  }
}

module.exports = BaseSource;
