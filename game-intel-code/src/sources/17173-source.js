/**
 * 17173新游测试表数据源
 * 来源：https://www.17173.com/d/ceshibiao/index.html
 * 
 * 数据特点：
 * - 全平台覆盖（PC/手游/主机）
 * - 有发行商信息
 * - 有评分数据
 * - 有测试类型（公测/内测/新版本/资料片）
 * - 需要通过日历选择器获取不同日期的游戏
 */

class Source17173 {
  constructor(config = {}) {
    this.name = '17173';
    this.displayName = '17173测试表';
    this.url = 'https://www.17173.com/d/ceshibiao/index.html';
    this.priority = config.priority || 15; // 高优先级，仅次于16p.com
    this.enabled = config.enabled !== false;
    this.targetWindow = config.targetWindow || 7;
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
      
      if (options.snapshot) {
        games = this.parseSnapshot(options.snapshot);
      } else {
        // 使用默认数据
        games = this.getDefaultData();
      }
      
      // 过滤未来7天
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const currentYear = today.getFullYear();
      
      const filteredGames = games.filter(game => {
        if (!game.date) return true;
        
        // 解析日期格式：3/15 或 2026-03-15
        let gameDate;
        if (game.date.includes('-')) {
          gameDate = new Date(game.date);
        } else {
          const parts = game.date.split('/');
          gameDate = new Date(currentYear, parseInt(parts[0]) - 1, parseInt(parts[1]));
        }
        
        const diffTime = gameDate - today;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= this.targetWindow;
      });
      
      console.log(`[${this.displayName}] 扫描完成，找到 ${filteredGames.length} 款游戏`);
      
      return {
        success: true,
        games: filteredGames,
        scannedAt: new Date().toISOString(),
        source: this.name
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
    
    // 将快照转换为字符串进行正则匹配
    const snapshotStr = JSON.stringify(snapshot);
    
    // 提取表格行数据
    // 格式：row "日期 游戏名 平台 测试类型 发行商 类型 评分"
    const rowPattern = /row "([^"]+)"/g;
    const rows = [];
    let match;
    while ((match = rowPattern.exec(snapshotStr)) !== null) {
      rows.push(match[1]);
    }
    
    // 解析每行数据
    for (const row of rows) {
      // 跳过表头
      if (row.includes('测试时间') || row.includes('今日推荐')) continue;
      
      // 解析格式：3/15 伏魔传 PC 资料片 心游科技 玄幻 仙侠 6
      const parts = row.split(/\s+/);
      if (parts.length < 5) continue;
      
      const date = parts[0];
      const name = parts[1];
      
      // 查找测试类型（公测/内测/新版本/资料片/封测）
      const testTypes = ['公测', '内测', '新版本', '资料片', '封测'];
      let testType = '';
      let testTypeIndex = -1;
      
      for (let i = 2; i < parts.length; i++) {
        if (testTypes.includes(parts[i])) {
          testType = parts[i];
          testTypeIndex = i;
          break;
        }
      }
      
      if (testTypeIndex === -1) continue;
      
      // 平台：在游戏名和测试类型之间
      const platforms = parts.slice(2, testTypeIndex).join(' ');
      
      // 发行商：在测试类型之后
      const publisher = parts[testTypeIndex + 1] || '';
      
      // 类型标签和评分：在发行商之后
      const remaining = parts.slice(testTypeIndex + 2);
      const genres = [];
      let score = null;
      
      for (const part of remaining) {
        if (/^\d+(\.\d)?$/.test(part)) {
          score = parseFloat(part);
        } else if (part.length > 0) {
          genres.push(part);
        }
      }
      
      if (name && date) {
        games.push({
          name: name,
          date: date.includes('-') ? date : `${currentYear}-${date.split('/')[0].padStart(2, '0')}-${date.split('/')[1].padStart(2, '0')}`,
          platform: platforms,
          testType: testType,
          status: testType,
          publisher: publisher,
          genres: genres,
          score: score,
          source: this.name,
          sourceUrl: `https://newgame.17173.com/game-info-search-${encodeURIComponent(name)}.html`
        });
      }
    }
    
    console.log(`[${this.displayName}] 从快照解析出 ${games.length} 款游戏`);
    return games;
  }

  /**
   * 获取默认数据（基于最新快照）
   */
  getDefaultData() {
    const currentYear = new Date().getFullYear();
    
    // 2026-03-15 快照数据
    return [
      {
        name: '异环',
        date: `${currentYear}-04-23`,
        platform: 'PC Android iOS PS5',
        testType: '公测',
        status: '公测',
        publisher: 'Hotta Studio',
        genres: ['开放世界', '都市', '角色扮演', '剧情', '动作', '怪谈'],
        score: null,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1036689.html'
      },
      {
        name: '洛克王国：世界',
        date: `${currentYear}-03-26`,
        platform: 'PC Android iOS',
        testType: '公测',
        status: '公测',
        publisher: '腾讯游戏',
        genres: ['抓宠', '回合制', '养成', '角色扮演', '开放世界', '休闲'],
        score: 7.4,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1036717.html'
      },
      {
        name: '虚环',
        date: `${currentYear}-03-24`,
        platform: 'PC Android iOS',
        testType: '内测',
        status: '内测',
        publisher: '腾讯',
        genres: ['策略', '养成', '动作'],
        score: null,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1037092.html'
      },
      {
        name: '红色沙漠',
        date: `${currentYear}-03-20`,
        platform: 'PC',
        testType: '公测',
        status: '公测',
        publisher: 'PearlAbyss',
        genres: ['奇幻', '冒险', '动作', '开放世界', '次世代游戏'],
        score: null,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1034251.html'
      },
      {
        name: '蓝色星原：旅谣',
        date: `${currentYear}-03-18`,
        platform: 'PC Android iOS PS5',
        testType: '内测',
        status: '内测',
        publisher: '蛮啾网络',
        genres: ['开放世界', '萌宠', '多平台', '养成', '模拟经营', '角色扮演'],
        score: null,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1036113.html'
      },
      {
        name: '明日方舟：终末地',
        date: `${currentYear}-03-12`,
        platform: 'PC Android iOS',
        testType: '新版本',
        status: '新版本',
        publisher: '鹰角开拓者',
        genres: ['二次元', '角色扮演', '模拟经营', '冒险', '科幻'],
        score: 9.2,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1035049.html'
      },
      {
        name: '暗黑破坏神4',
        date: `${currentYear}-03-12`,
        platform: 'PC PS4 XBOX NS',
        testType: '新版本',
        status: '新版本',
        publisher: '网易',
        genres: ['2.5D', '动作角色扮演', '奇幻', '暗黑系列', '次世代游戏'],
        score: 9,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1034238.html'
      },
      {
        name: '王者荣耀世界',
        date: `${currentYear}-03-05`,
        platform: 'PC Android iOS',
        testType: '内测',
        status: '内测',
        publisher: '腾讯游戏',
        genres: ['动作角色扮演', '开放世界', '动作', '角色扮演'],
        score: null,
        source: '17173',
        sourceUrl: 'https://newgame.17173.com/game-info-1034888.html'
      }
    ];
  }

  /**
   * 标准化游戏数据格式
   */
  normalizeGame(game) {
    return {
      name: game.name,
      date: game.date,
      releaseDate: game.date,
      status: game.testType || game.status,
      platform: game.platform,
      publisher: game.publisher,
      developer: game.publisher, // 17173只有发行商
      genre: game.genres?.[0] || '未知',
      genres: game.genres || [],
      score: game.score,
      source: this.name,
      sourceUrl: game.sourceUrl
    };
  }

  /**
   * 获取数据源信息
   */
  getSourceInfo() {
    return {
      name: this.displayName,
      url: this.url,
      priority: this.priority,
      platform: '全平台',
      fields: ['name', 'date', 'platform', 'testType', 'publisher', 'genres', 'score'],
      advantages: ['全平台覆盖', '有发行商信息', '有评分数据', '无反爬'],
      limitations: ['需要通过日历选择器获取不同日期的游戏']
    };
  }
}

module.exports = Source17173;
