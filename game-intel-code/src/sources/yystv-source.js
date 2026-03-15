/**
 * 游研社游戏发售表数据源
 * 来源：https://www.yystv.cn/games/game_calendar
 * 
 * 使用方式：
 * 1. 通过OpenClaw browser工具获取页面快照
 * 2. 将快照传给parseSnapshot方法解析
 * 3. 或调用scan方法自动处理
 */

class YystvSource {
  constructor(config = {}) {
    this.name = 'yystv';
    this.displayName = '游研社';
    this.url = 'https://www.yystv.cn/games/game_calendar';
    this.priority = config.priority || 35; // 低于Steam(30)，作为补充数据源
    this.enabled = config.enabled !== false;
    this.targetWindow = config.targetWindow || 7;
    this.lastSnapshot = null; // 缓存最近的快照
  }

  /**
   * 扫描数据源
   * @param {Object} options - 可选参数
   * @param {Object} options.snapshot - 预获取的browser快照
   */
  async scan(options = {}) {
    console.log(`[${this.displayName}] 开始扫描...`);
    
    try {
      let games;
      
      // 如果提供了快照，解析快照数据
      if (options.snapshot) {
        console.log(`[${this.displayName}] 使用提供的快照数据`);
        games = this.parseSnapshot(options.snapshot);
        this.lastSnapshot = options.snapshot;
      } else if (this.lastSnapshot) {
        // 使用缓存的快照
        console.log(`[${this.displayName}] 使用缓存的快照数据`);
        games = this.parseSnapshot(this.lastSnapshot);
      } else {
        // 使用默认数据（需要手动更新）
        console.log(`[${this.displayName}] 使用默认数据（建议提供browser快照）`);
        games = this.getDefaultData();
      }
      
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
      
      // 转换为统一格式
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
   * 解析browser快照数据
   * @param {Object} snapshot - browser工具返回的快照
   * @returns {Array} 游戏列表
   */
  parseSnapshot(snapshot) {
    const games = [];
    const currentYear = new Date().getFullYear();
    
    if (!snapshot) {
      console.warn(`[${this.displayName}] 快照为空`);
      return games;
    }
    
    // 快照可能是字符串或对象
    let content = snapshot;
    if (typeof snapshot === 'string') {
      try {
        content = JSON.parse(snapshot);
      } catch (e) {
        console.warn(`[${this.displayName}] 快照解析失败`);
        return games;
      }
    }
    
    // 将快照转换为可遍历的格式
    const snapshotStr = JSON.stringify(content);
    
    // 提取所有链接
    const urls = [];
    const urlPattern = /"url":\s*"([^"]+)"/g;
    let urlMatch;
    while ((urlMatch = urlPattern.exec(snapshotStr)) !== null) {
      urls.push(urlMatch[1]);
    }
    
    // 提取所有文本
    const texts = [];
    const textPattern = /"text":\s*"([^"]+)"/g;
    let textMatch;
    while ((textMatch = textPattern.exec(snapshotStr)) !== null) {
      texts.push(textMatch[1]);
    }
    
    // 解析游戏数据
    // 游研社结构：月份分组 -> 游戏列表
    // 每个游戏包含：评分(可选)、中文标识、游戏名、英文名、平台、日期、类型标签
    
    let currentMonth = null;
    let i = 0;
    
    while (i < texts.length) {
      const text = texts[i];
      
      // 检查是否是月份标题（如"2026年03月"）
      const monthMatch = text.match(/(\d{4})年(\d{2})月/);
      if (monthMatch) {
        currentMonth = `${monthMatch[1]}-${monthMatch[2]}`;
        i++;
        continue;
      }
      
      // 检查是否是简写月份（如"2026.03"）
      const shortMonthMatch = text.match(/^(\d{4})\.(\d{2})$/);
      if (shortMonthMatch) {
        // 跳过简写月份
        i++;
        continue;
      }
      
      // 检查是否是评分（如"8.2", "9.6", "10.0"）
      const ratingMatch = text.match(/^(\d+\.?\d*)$/);
      const isRating = ratingMatch && parseFloat(text) <= 10;
      
      // 检查是否是"中文"标识
      const isChinese = text === '中文';
      
      // 检查是否是日期（如"2026-03-26"）
      const dateMatch = text.match(/^(\d{4}-\d{2}-\d{2})$/);
      
      // 检查是否是模糊日期（如"2026-03", "2026夏", "2026"）
      const fuzzyDateMatch = text.match(/^(\d{4})(?:-(\d{2}))?$/);
      
      // 检查是否是平台信息
      const platforms = ['PC', 'PS5', 'PS4', 'Xbox Series X/S', 'Xbox One', 'NS', 'NS2', 'PS', 'Xbox'];
      const isPlatform = platforms.some(p => text.includes(p));
      
      // 检查是否是游戏类型
      const gameTypes = [
        '视觉小说', '国产', '独立', '冒险', '射击', '动作', '模拟', '策略', 
        '角色扮演', '推理', '恐怖', '多人', '竞速', '休闲', 'RPG', 'MMO'
      ];
      const isGameType = gameTypes.some(t => text.includes(t));
      
      // 如果是评分或中文标识，下一个可能是游戏名
      if (isRating || isChinese) {
        // 跳过评分和中文标识
        i++;
        continue;
      }
      
      // 如果是日期、平台或类型，跳过
      if (dateMatch || fuzzyDateMatch || isPlatform || isGameType) {
        i++;
        continue;
      }
      
      // 跳过"近期发售"、"已发售"等导航文本
      if (text.includes('发售') || text.includes('全部') || text.includes('筛选')) {
        i++;
        continue;
      }
      
      // 跳过短文本和特殊文本
      if (text.length < 2 || text.includes('想看些什么') || text.includes('登录')) {
        i++;
        continue;
      }
      
      // 剩余的可能是游戏名
      // 尝试从当前位置提取游戏信息
      if (text.length >= 2 && text.length <= 50) {
        const gameName = text;
        
        // 向后查找相关信息
        let j = i + 1;
        let englishName = '';
        let platform = '';
        let date = '';
        let types = [];
        let hasChinese = false;
        let rating = null;
        
        // 检查前一个文本是否是评分
        if (i > 0) {
          const prevText = texts[i - 1];
          const prevRatingMatch = prevText.match(/^(\d+\.?\d*)$/);
          if (prevRatingMatch && parseFloat(prevText) <= 10) {
            rating = parseFloat(prevText);
          }
          // 检查前一个文本是否是"中文"
          if (prevText === '中文') {
            hasChinese = true;
          }
        }
        
        // 向后查找游戏信息
        while (j < texts.length && j < i + 10) {
          const nextText = texts[j];
          
          // 如果遇到月份标题，停止
          if (nextText.match(/\d{4}年\d{2}月/)) {
            break;
          }
          
          // 如果遇到另一个游戏名（长度适中且不是特殊文本），停止
          if (nextText.length >= 2 && nextText.length <= 30 && 
              !nextText.match(/^\d/) && 
              !platforms.some(p => nextText.includes(p)) &&
              !gameTypes.some(t => nextText.includes(t)) &&
              !nextText.includes('发售') &&
              nextText !== '中文') {
            // 可能是下一个游戏
            break;
          }
          
          // 提取英文名（包含字母的文本）
          if (nextText.match(/[a-zA-Z]/) && nextText.length > 3 && !englishName) {
            englishName = nextText;
          }
          
          // 提取平台
          platforms.forEach(p => {
            if (nextText.includes(p) && !platform.includes(p)) {
              platform = platform ? `${platform} ${p}` : p;
            }
          });
          
          // 提取日期
          const nextDateMatch = nextText.match(/^(\d{4}-\d{2}-\d{2})$/);
          if (nextDateMatch) {
            date = nextDateMatch[1];
          }
          
          // 提取模糊日期
          const nextFuzzyMatch = nextText.match(/^(\d{4})(?:-(\d{2}))?$/);
          if (nextFuzzyMatch && !date) {
            if (nextFuzzyMatch[2]) {
              date = `${nextFuzzyMatch[1]}-${nextFuzzyMatch[2]}-01`;
            } else {
              date = `${nextFuzzyMatch[1]}-12-31`;
            }
          }
          
          // 提取类型
          gameTypes.forEach(t => {
            if (nextText.includes(t) && !types.includes(t)) {
              types.push(t);
            }
          });
          
          // 检查中文标识
          if (nextText === '中文') {
            hasChinese = true;
          }
          
          j++;
        }
        
        // 如果找到了日期，创建游戏记录
        if (date && gameName) {
          games.push({
            name: gameName,
            englishName: englishName,
            date: date,
            platform: platform || 'PC',
            types: types,
            hasChinese: hasChinese,
            rating: rating,
            sourceUrl: `https://www.yystv.cn/g/${this.extractGameId(snapshotStr, gameName)}`
          });
          
          // 跳过已处理的文本
          i = j;
          continue;
        }
      }
      
      i++;
    }
    
    // 去重
    const seen = new Set();
    const uniqueGames = games.filter(game => {
      const key = `${game.name}-${game.date}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    
    console.log(`[${this.displayName}] 从快照解析出 ${uniqueGames.length} 款游戏`);
    return uniqueGames;
  }

  /**
   * 从快照中提取游戏ID
   */
  extractGameId(snapshotStr, gameName) {
    // 查找游戏名附近的链接
    const gameNameIndex = snapshotStr.indexOf(gameName);
    if (gameNameIndex === -1) return '';
    
    // 向前查找最近的链接
    const beforeText = snapshotStr.substring(Math.max(0, gameNameIndex - 200), gameNameIndex);
    const urlMatch = beforeText.match(/"url":\s*"\/g\/(\d+)"/);
    if (urlMatch) {
      return urlMatch[1];
    }
    
    // 向后查找最近的链接
    const afterText = snapshotStr.substring(gameNameIndex, gameNameIndex + 200);
    const afterUrlMatch = afterText.match(/"url":\s*"\/g\/(\d+)"/);
    if (afterUrlMatch) {
      return afterUrlMatch[1];
    }
    
    return '';
  }

  /**
   * 标准化游戏数据格式
   */
  normalizeGame(game) {
    return {
      name: game.name,
      englishName: game.englishName || null,
      date: game.date,
      releaseDate: game.date,
      platform: game.platform,
      publisher: game.publisher || null,
      genre: game.types.join('/'),
      type: game.types.join('/'),
      source: this.name,
      sourceUrl: game.sourceUrl,
      // 游研社特有字段
      hasChinese: game.hasChinese,
      rating: game.rating,
      types: game.types
    };
  }

  /**
   * 获取默认数据
   * 实际运行时通过browser工具更新
   */
  getDefaultData() {
    const currentYear = new Date().getFullYear();
    
    return [
      {
        name: 'OPUS：心相吾山',
        englishName: 'OPUS：心相吾山',
        date: `${currentYear}-03-26`,
        platform: 'PC',
        types: ['视觉小说', '国产', '独立', '冒险'],
        hasChinese: true,
        rating: 8.2,
        sourceUrl: 'https://www.yystv.cn/g/7853'
      },
      {
        name: '哀鸿：城破十日记',
        englishName: "The Weeping Swan: Ten Days of the City's Fall",
        date: `${currentYear}-03-01`,
        platform: 'PC',
        types: ['视觉小说', '国产', '独立', '冒险'],
        hasChinese: true,
        rating: null,
        sourceUrl: 'https://www.yystv.cn/g/9926'
      },
      {
        name: '神探杰克鼠',
        englishName: 'MOUSE: P.I. For Hire',
        date: `${currentYear}-04-16`,
        platform: 'PC',
        types: ['独立', '射击', '动作'],
        hasChinese: true,
        rating: null,
        sourceUrl: 'https://www.yystv.cn/g/8367'
      },
      {
        name: '识质存在',
        englishName: 'Pragmata',
        date: `${currentYear}-04-17`,
        platform: 'PC PS5 Xbox Series X/S NS2',
        types: ['动作'],
        hasChinese: true,
        rating: null,
        sourceUrl: 'https://www.yystv.cn/g/5750'
      },
      {
        name: '影之刃零',
        englishName: 'Phantom Blade Zero',
        date: `${currentYear}-09-09`,
        platform: 'PC PS5',
        types: ['国产', '动作', '角色扮演'],
        hasChinese: true,
        rating: null,
        sourceUrl: 'https://www.yystv.cn/g/8446'
      }
    ];
  }
}

module.exports = YystvSource;
