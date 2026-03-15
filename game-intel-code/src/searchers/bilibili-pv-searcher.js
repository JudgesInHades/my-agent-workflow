/**
 * B站搜索器 - 获取官方PV播放量
 * 搜索URL：https://search.bilibili.com/all?keyword={gameName}
 * 
 * 功能：
 * - 搜索游戏官方账号
 * - 获取官方账号主页
 * - 按播放量排序获取PV
 */

const BaseSearcher = require('./base-searcher');

class BilibiliPVSearcher extends BaseSearcher {
  constructor(config = {}) {
    super({
      name: 'bilibili-pv',
      displayName: 'B站PV',
      searchUrl: 'https://search.bilibili.com/all',
      ...config
    });
  }

  /**
   * 搜索游戏官方账号和PV播放量
   * @param {string} gameName - 游戏名称
   * @param {Object} options - 可选参数
   * @param {Object} options.snapshot - 预获取的browser快照
   */
  async search(gameName, options = {}) {
    try {
      // 如果有快照，直接解析
      if (options.snapshot) {
        return this.parseSnapshot(options.snapshot, gameName);
      }

      // 否则需要快照
      console.log(`[B站PV] 需要browser快照: https://search.bilibili.com/all?keyword=${encodeURIComponent(gameName)}`);
      return null;

    } catch (error) {
      console.error(`[B站PV] 搜索失败: ${error.message}`);
      return null;
    }
  }

  /**
   * 解析B站搜索快照
   */
  parseSnapshot(snapshot, gameName) {
    const result = {
      name: gameName,
      source: this.name,
      sourceUrl: `https://search.bilibili.com/all?keyword=${encodeURIComponent(gameName)}`,
      officialAccount: null,
      pvViews: null,
      pvList: [],
      fans: null,
      videoCount: null
    };

    try {
      const content = snapshot.content || snapshot;
      const text = typeof content === 'string' ? content : JSON.stringify(content);

      // 查找官方账号信息
      // 格式：粉丝：2048.0万 · 视频：677
      const fansMatch = text.match(/粉丝[：:]\s*([\d.]+)\s*([万亿])/);
      if (fansMatch) {
        const num = parseFloat(fansMatch[1]);
        const unit = fansMatch[2];
        result.fans = unit === '亿' ? num * 100000000 : 
                      unit === '万' ? num * 10000 : num;
      }

      const videoMatch = text.match(/视频[：:]\s*(\d+)/);
      if (videoMatch) {
        result.videoCount = parseInt(videoMatch[1]);
      }

      // 查找官方账号名称
      // 格式：原神官方账号 或 heading中包含游戏名
      const officialMatch = text.match(new RegExp(`${gameName}官方账号`, 'i'));
      if (officialMatch) {
        result.officialAccount = `${gameName}官方`;
      }

      // 提取PV播放量（查找播放量数字）
      // 格式：1713.6万 或 487.9万（排除粉丝数）
      const pvPattern = /(\d+\.?\d*)\s*万/g;
      const pvMatches = [];
      let match;
      
      while ((match = pvPattern.exec(text)) !== null) {
        const views = parseFloat(match[1]) * 10000;
        // 排除粉丝数（粉丝数通常在"粉丝："后面）
        const beforeText = text.substring(Math.max(0, match.index - 20), match.index);
        if (beforeText.includes('粉丝') || beforeText.includes('fans')) {
          continue;
        }
        if (views >= 100000) { // 只记录10万以上播放量
          pvMatches.push(views);
        }
      }

      // 排序并取最高播放量
      if (pvMatches.length > 0) {
        pvMatches.sort((a, b) => b - a);
        result.pvViews = pvMatches[0];
        result.pvList = pvMatches.slice(0, 5); // 取前5个
      }

      // 标记找到官方账号
      if (result.fans && result.videoCount) {
        result.officialAccount = gameName;
        console.log(`[B站PV] 找到官方账号: ${gameName}, 粉丝: ${result.fans}, 视频: ${result.videoCount}, 最高PV: ${result.pvViews}`);
      }

      return result;

    } catch (error) {
      console.error(`[B站PV] 解析失败: ${error.message}`);
      return result;
    }
  }

  /**
   * 从官方账号主页获取PV（需要访问空间页）
   */
  parseSpaceSnapshot(snapshot, gameName) {
    const result = {
      name: gameName,
      source: this.name,
      pvViews: null,
      pvList: []
    };

    try {
      const content = snapshot.content || snapshot;
      const text = typeof content === 'string' ? content : JSON.stringify(content);

      // 提取播放量
      const pvPattern = /播放[量数][：:]\s*([\d.]+)\s*([万亿])?/g;
      const pvMatches = [];
      let match;

      while ((match = pvPattern.exec(text)) !== null) {
        const num = parseFloat(match[1]);
        const unit = match[2] || '';
        const views = unit === '亿' ? num * 100000000 :
                      unit === '万' ? num * 10000 : num;
        if (views >= 100000) {
          pvMatches.push(views);
        }
      }

      if (pvMatches.length > 0) {
        pvMatches.sort((a, b) => b - a);
        result.pvViews = pvMatches[0];
        result.pvList = pvMatches.slice(0, 10);
      }

      return result;

    } catch (error) {
      console.error(`[B站PV] 解析空间页失败: ${error.message}`);
      return result;
    }
  }
}

module.exports = BilibiliPVSearcher;
