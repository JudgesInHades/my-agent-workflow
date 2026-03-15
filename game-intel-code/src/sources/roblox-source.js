/**
 * Roblox数据源 - 获取Top Playing Now前十产品PCU
 * 数据源：https://romonitorstats.com/chart/top-playing-now/
 * 
 * 功能：
 * - 获取Top Playing Now前十产品
 * - 提取产品名和CCU（同时在线人数）
 */

const BaseSource = require('./base-source');
const TavilyHelper = require('../utils/tavily-helper');

class RobloxSource extends BaseSource {
  constructor(config = {}) {
    super({
      name: 'roblox',
      displayName: 'Roblox',
      priority: 40,
      targetWindow: 7,
      ...config
    });
    
    // 设置URL（BaseSource不保存url）
    this.url = config.url || 'https://romonitorstats.com/chart/top-playing-now/';
    
    this.tavilyHelper = new TavilyHelper({
      apiKey: config.tavilyApiKey
    });
  }

  /**
   * 扫描Roblox Top Playing Now
   */
  async scan(options = {}) {
    try {
      console.log(`[Roblox] 开始扫描...`);
      
      // 检查TavilyHelper是否配置
      if (!this.tavilyHelper || !this.tavilyHelper.apiKey) {
        console.log(`[Roblox] TavilyHelper未配置`);
        return { success: false, games: [], error: 'TavilyHelper未配置' };
      }
      
      // 使用Tavily获取页面内容
      const extractResult = await this.tavilyHelper.extract(this.url, {
        depth: 'advanced'
      });
      
      if (!extractResult || !extractResult.raw_content) {
        console.log(`[Roblox] 无法获取页面内容`);
        return { success: false, games: [], error: '无法获取页面内容' };
      }
      
      // 解析游戏列表
      const games = this.parseContent(extractResult.raw_content);
      
      console.log(`[Roblox] 找到 ${games.length} 款产品`);
      
      return {
        success: true,
        games: games,
        source: this.name,
        scannedAt: new Date().toISOString()
      };
      
    } catch (error) {
      console.error(`[Roblox] 扫描失败: ${error.message}`);
      return { success: false, games: [], error: error.message };
    }
  }

  /**
   * 解析页面内容
   */
  parseContent(content) {
    const games = [];
    
    try {
      // 提取产品名和CCU
      // 格式示例：
      // ##### [[💎UPD] Fish It! 🐟](https://romonitorstats.com/experience/121864768012064/)
      // 82.79%940,099
      
      const lines = content.split('\n');
      
      let currentName = null;
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // 查找产品名行（包含#####和链接）
        // 格式：##### [[💎UPD] Fish It! 🐟](url)
        const nameMatch = line.match(/#####\s*\[(\[[^\]]+\][^\]]*)\]/);
        if (nameMatch) {
          currentName = nameMatch[1].trim();
          continue;
        }
        
        // 备用格式：##### [产品名](url)
        const nameMatch2 = line.match(/#####\s*\[([^\]]+)\]\(/);
        if (nameMatch2 && !currentName) {
          currentName = nameMatch2[1].trim();
          continue;
        }
        
        // 查找CCU行（百分比+数字）
        const ccuMatch = line.match(/(\d[\d,]+)\s*$/);
        if (ccuMatch && currentName) {
          const ccu = parseInt(ccuMatch[1].replace(/,/g, ''));
          
          if (ccu > 10000) {
            games.push({
              name: currentName,
              ccu: ccu,
              date: new Date().toISOString().split('T')[0],
              type: 'Roblox',
              status: '在线',
              platform: 'Roblox',
              source: this.name,
              sourceUrl: this.url
            });
          }
          
          currentName = null; // 重置名称
        }
      }
      
      // 按CCU排序，取前十
      games.sort((a, b) => b.ccu - a.ccu);
      return games.slice(0, 10);
      
    } catch (error) {
      console.error(`[Roblox] 解析失败: ${error.message}`);
      return games;
    }
  }

  /**
   * 标准化游戏数据
   */
  normalizeGame(game) {
    return {
      name: game.name,
      date: game.date,
      type: game.type,
      status: game.status,
      platform: game.platform,
      ccu: game.ccu,
      source: game.source,
      sourceUrl: game.sourceUrl
    };
  }
}

module.exports = RobloxSource;
