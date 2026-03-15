/**
 * TapTap即将上线数据源
 * 来源：https://www.taptap.cn/upcoming
 * 
 * 使用Tavily API绕过WAF
 * 
 * 可获取数据：
 * - 游戏名称
 * - 上线日期
 * - 游戏类型
 * - 评分
 * - 预约数
 */

const BaseSource = require('./base-source');
const TavilyHelper = require('../utils/tavily-helper');

class TapTapSource extends BaseSource {
  constructor(config = {}) {
    super(config);
    
    this.name = 'taptap';
    this.displayName = 'TapTap';
    this.sourceUrl = 'https://www.taptap.cn/upcoming';
    this.priority = config.priority || 5;
    this.enabled = config.enabled !== false;
    this.targetWindow = config.targetWindow || 7;
    
    this.tavilyHelper = new TavilyHelper({
      apiKey: config.tavilyApiKey
    });
  }

  /**
   * 扫描即将上线游戏
   */
  async scan() {
    console.log(`[${this.displayName}] 开始扫描...`);
    
    try {
      // 使用Tavily获取页面内容
      const extractResult = await this.tavilyHelper.extract(this.sourceUrl, {
        depth: 'advanced'
      });
      
      if (!extractResult || !extractResult.raw_content) {
        throw new Error('无法获取页面内容');
      }
      
      // 解析游戏列表
      const games = this.parseContent(extractResult.raw_content);
      
      // 过滤未来7天
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const filteredGames = games.filter(game => {
        const gameDate = new Date(game.date);
        gameDate.setHours(0, 0, 0, 0);
        const diffTime = gameDate - today;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= this.targetWindow;
      });
      
      // 标准化数据
      const normalizedGames = filteredGames.map(game => this.normalizeGame(game));
      
      console.log(`[${this.displayName}] 找到 ${normalizedGames.length} 款游戏`);
      
      return {
        success: true,
        games: normalizedGames,
        source: this.name,
        scannedAt: new Date().toISOString()
      };
      
    } catch (error) {
      console.error(`[${this.displayName}] 扫描失败:`, error.message);
      return {
        success: false,
        error: error.message,
        games: [],
        source: this.name
      };
    }
  }

  /**
   * 解析页面内容
   */
  parseContent(content) {
    const games = [];
    const currentYear = new Date().getFullYear();
    
    // TapTap即将上线页面结构：
    // 日期标题（如"03/16 周一"）
    // 游戏卡片：[![Image...](...) ... 游戏名 评分 类型 查看](URL)
    
    const lines = content.split('\n');
    let currentDate = null;
    
    for (const line of lines) {
      // 匹配日期（格式：MM/DD 周X）
      const dateMatch = line.match(/^(\d{2})\/(\d{2})\s+周[一二三四五六日]/);
      if (dateMatch) {
        const month = parseInt(dateMatch[1]);
        const day = parseInt(dateMatch[2]);
        currentDate = `${currentYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        continue;
      }
      
      // 匹配游戏链接（排除/topic链接，只保留/app/ID格式）
      const linkMatch = line.match(/\[.*?\]\((https:\/\/www\.taptap\.cn\/app\/(\d+))\)/);
      if (linkMatch && currentDate && !line.includes('/topic')) {
        const gameUrl = linkMatch[1];
        const gameId = linkMatch[2];
        
        // 提取链接文本（中括号内的内容）
        // 使用非贪婪匹配，避免被内部的中括号干扰
        const textMatch = line.match(/\[(.+?)\]\(https:\/\/www\.taptap\.cn\/app\/\d+\)/);
        if (textMatch) {
          const linkText = textMatch[1];
          
          // 从链接文本中提取信息
          // 格式：... 游戏名 评分 类型1 类型2 查看
          
          // 移除所有图片标记
          let cleanText = linkText
            .replace(/!\[Image[^\]]*\]\([^)]+\)/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          
          // 移除"限量测试"、"首发"等状态词
          cleanText = cleanText
            .replace(/限量测试\s*\d{2}:\d{2}\s*开始/g, '')
            .replace(/首发/g, '')
            .replace(/查看/g, '')
            .trim();
          
          // 提取评分（格式：X.X）
          const ratingMatch = cleanText.match(/\s(\d+\.\d)\s/);
          const rating = ratingMatch ? parseFloat(ratingMatch[1]) : null;
          
          // 移除评分
          cleanText = cleanText.replace(/\s\d+\.\d\s/, ' ').trim();
          
          // 提取类型关键词
          const typeKeywords = ['竞技', '策略', '卡牌', '回合制', '养成', '抓宠', 
            '动作', '冒险', 'RPG', '射击', '模拟', '休闲', '角色扮演', 'MMO', 
            '独立', '开放世界', '都市', '二次元', '国风'];
          const types = [];
          
          for (const keyword of typeKeywords) {
            if (cleanText.includes(keyword)) {
              types.push(keyword);
              cleanText = cleanText.replace(keyword, '').trim();
            }
          }
          
          // 剩余部分是游戏名
          const gameName = cleanText.trim();
          
          if (gameName && gameName.length > 0 && gameName.length < 50) {
            games.push({
              name: gameName,
              date: currentDate,
              rating: rating,
              type: types.join('/'),
              sourceUrl: gameUrl,
              gameId: gameId
            });
          }
        }
      }
    }
    
    // 去重
    const seen = new Set();
    const uniqueGames = games.filter(game => {
      const key = `${game.name}-${game.date}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    
    console.log(`[${this.displayName}] 解析出 ${uniqueGames.length} 款游戏`);
    return uniqueGames;
  }

  /**
   * 标准化游戏数据
   */
  normalizeGame(game) {
    return {
      name: game.name,
      date: game.date,
      releaseDate: game.date,
      platform: '手游',
      publisher: null,
      type: game.type || null,
      genre: game.type || null,
      source: this.name,
      sourceUrl: game.sourceUrl,
      gameId: game.gameId,
      rating: game.rating
    };
  }
}

module.exports = TapTapSource;
