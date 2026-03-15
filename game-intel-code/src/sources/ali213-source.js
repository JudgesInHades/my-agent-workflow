/**
 * 游侠手游数据源
 * 来源：https://m.ali213.net/kaice/
 * 
 * 使用方式：
 * 1. 通过OpenClaw browser工具获取页面快照
 * 2. 将快照传给parseSnapshot方法解析
 * 3. 或调用scanWithSnapshot方法自动处理
 */

class Ali213Source {
  constructor(config = {}) {
    this.name = 'ali213';
    this.displayName = '游侠手游';
    this.url = 'https://m.ali213.net/kaice/';
    this.priority = config.priority || 20; // 低于16p(10)，高于Steam(30)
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
    
    // 使用正则表达式提取游戏信息
    // 从快照字符串中提取日期、时间、游戏名、状态、类型、链接
    const datePattern = /"(\d{2})\.(\d{2})"/g;
    const timePattern = /"(\d{2}:\d{2})"/g;
    const linkPattern = /"url":\s*"([^"]+)"/g;
    const textPattern = /"text":\s*"([^"]+)"/g;
    
    // 提取所有文本
    const texts = [];
    let textMatch;
    while ((textMatch = textPattern.exec(snapshotStr)) !== null) {
      texts.push(textMatch[1]);
    }
    
    // 提取所有链接
    const urls = [];
    let urlMatch;
    while ((urlMatch = linkPattern.exec(snapshotStr)) !== null) {
      urls.push(urlMatch[1]);
    }
    
    // 解析游戏数据
    // 结构：日期(03.14) -> 时间(10:00) -> 游戏名 -> 状态 -> 类型 -> 查看详情链接 -> 进入专区链接
    
    const statusTypes = ['删档内测', '公测', '删档测试', '限量测试', '不删档测试', '限量删档测试', '限量不删档测试'];
    const gameTypes = ['角色扮演', '策略塔防', '益智休闲', '卡牌对战', '模拟经营', '动作射击', '冒险解谜', '策略', 'RPG', 'MMO', '休闲'];
    
    let currentDate = null;
    let i = 0;
    
    while (i < texts.length) {
      const text = texts[i];
      
      // 检查是否是日期
      const dateMatch = text.match(/^(\d{2})\.(\d{2})$/);
      if (dateMatch) {
        currentDate = `${currentYear}-${dateMatch[1]}-${dateMatch[2]}`;
        i++;
        continue;
      }
      
      // 检查是否是时间
      if (text.match(/^\d{2}:\d{2}$/)) {
        const time = text;
        
        // 下一个应该是游戏名
        if (i + 1 < texts.length) {
          const nextText = texts[i + 1];
          
          // 检查是否是游戏名（不是状态、不是类型、不是链接文本）
          if (!statusTypes.includes(nextText) && 
              !gameTypes.some(t => nextText.includes(t)) &&
              !nextText.includes('查看') && 
              !nextText.includes('专区') &&
              nextText.length > 1 && nextText.length < 20) {
            
            const gameName = nextText;
            let status = '';
            let gameType = '';
            
            // 继续查找状态和类型
            let j = i + 2;
            while (j < texts.length && j < i + 5) {
              const checkText = texts[j];
              if (statusTypes.includes(checkText)) {
                status = checkText;
              } else if (gameTypes.some(t => checkText.includes(t))) {
                gameType = checkText;
              } else if (checkText.includes('查看') || checkText.includes('专区')) {
                break;
              }
              j++;
            }
            
            // 查找对应的链接
            let detailUrl = '';
            let zoneUrl = '';
            
            // 从当前位置往后找链接
            for (const url of urls) {
              if (url.includes('/android/') || url.includes('/aznew/')) {
                if (!detailUrl) {
                  detailUrl = url.startsWith('http') ? url : 'https://m.ali213.net' + url;
                } else if (!zoneUrl && !url.includes(detailUrl.split('/').pop())) {
                  zoneUrl = url.startsWith('http') ? url : 'https://m.ali213.net' + url;
                }
              }
            }
            
            if (gameName && currentDate) {
              games.push({
                name: gameName,
                date: currentDate,
                time: time,
                status: status || '测试',
                type: gameType || '未知',
                detailUrl: detailUrl,
                zoneUrl: zoneUrl
              });
            }
            
            i = j;
            continue;
          }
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
   * 标准化游戏数据格式
   */
  normalizeGame(game) {
    return {
      name: game.name,
      date: game.date,
      releaseDate: game.date,
      time: game.time || null,
      status: game.status,
      platform: '手游',
      publisher: game.publisher || null,
      genre: game.type,
      type: game.type,
      source: this.name,
      sourceUrl: game.detailUrl,
      zoneUrl: game.zoneUrl,
      // 游侠特有字段
      testType: game.status, // 测试类型：删档内测/公测
      detailUrl: game.detailUrl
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
        name: '天灵诀',
        date: `${currentYear}-03-14`,
        time: '10:00',
        status: '删档内测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/android/188771.html',
        zoneUrl: 'https://m.ali213.net/tlj/'
      },
      {
        name: '星光小队',
        date: `${currentYear}-03-14`,
        time: '11:00',
        status: '删档内测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/android/665459.html',
        zoneUrl: 'https://m.ali213.net/xgxd/'
      },
      {
        name: '三国志异闻录',
        date: `${currentYear}-03-17`,
        time: '07:00',
        status: '公测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/android/632163.html',
        zoneUrl: 'https://m.ali213.net/sgzywl/'
      },
      {
        name: '三国天下归心',
        date: `${currentYear}-03-17`,
        time: '10:00',
        status: '删档内测',
        type: '策略塔防',
        detailUrl: 'https://m.ali213.net/android/632683.html',
        zoneUrl: 'https://m.ali213.net/sgtxgx/'
      },
      {
        name: '地牢猎手6',
        date: `${currentYear}-03-17`,
        time: '10:00',
        status: '删档内测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/android/583729.html',
        zoneUrl: 'https://m.ali213.net/dlls6/'
      },
      {
        name: '火焰审判',
        date: `${currentYear}-03-18`,
        time: '10:00',
        status: '删档内测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/android/290783.html',
        zoneUrl: 'https://m.ali213.net/hyspan/'
      },
      {
        name: '梦境护卫队',
        date: `${currentYear}-03-18`,
        time: '10:00',
        status: '公测',
        type: '益智休闲',
        detailUrl: 'https://m.ali213.net/android/627143.html',
        zoneUrl: 'https://m.ali213.net/mjhwd/'
      },
      {
        name: '三国百将牌',
        date: `${currentYear}-03-18`,
        time: '10:00',
        status: '删档内测',
        type: '卡牌对战',
        detailUrl: 'https://m.ali213.net/android/703975.html',
        zoneUrl: 'https://m.ali213.net/sgbjp/'
      },
      {
        name: '粒粒的小人国',
        date: `${currentYear}-03-19`,
        time: '10:30',
        status: '删档内测',
        type: '模拟经营',
        detailUrl: 'https://m.ali213.net/aznew/703729.html',
        zoneUrl: 'https://m.ali213.net/lldxrg/'
      },
      {
        name: '领主契约',
        date: `${currentYear}-03-20`,
        time: '10:00',
        status: '公测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/aznew/722129.html',
        zoneUrl: 'https://m.ali213.net/lzqyue/'
      },
      {
        name: '虚环',
        date: `${currentYear}-03-24`,
        time: '10:00',
        status: '删档内测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/android/630069.html',
        zoneUrl: 'https://m.ali213.net/xuhuan/'
      },
      {
        name: '三国大冒险',
        date: `${currentYear}-03-26`,
        time: '10:00',
        status: '删档内测',
        type: '卡牌对战',
        detailUrl: 'https://m.ali213.net/aznew/722065.html',
        zoneUrl: 'https://m.ali213.net/sgdmxian/'
      },
      {
        name: '洛克王国世界',
        date: `${currentYear}-03-26`,
        time: '10:00',
        status: '公测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/aznew/624937.html',
        zoneUrl: 'https://m.ali213.net/lkwgsj/'
      },
      {
        name: '小花仙拉贝尔之约',
        date: `${currentYear}-04-03`,
        time: '10:00',
        status: '公测',
        type: '模拟经营',
        detailUrl: 'https://m.ali213.net/android/712399.html',
        zoneUrl: 'https://m.ali213.net/xhxlbezy/'
      },
      {
        name: '异环',
        date: `${currentYear}-04-23`,
        time: '10:00',
        status: '公测',
        type: '角色扮演',
        detailUrl: 'https://m.ali213.net/aznew/627941.html',
        zoneUrl: 'https://m.ali213.net/yih/'
      }
    ];
  }
}

module.exports = Ali213Source;
