/**
 * 战略定级模块 - S/A/B/C/D自动评级 (严格按Excel标准)
 * 基于评级标准.xlsx实现完整评级逻辑
 */

class StrategyRater {
  constructor() {
    // 厂商保底评级映射
    this.vendorBaseRating = {
      // B级保底厂商
      '腾讯': 'B', '字节': 'B', '字节跳动': 'B', '米哈游': 'B', 'miHoYo': 'B',
      'Cygames': 'B', 'Supercell': 'B', 
      '卡普空': 'B', 'CAPCOM': 'B', 'CAPCOM CO., LTD.': 'B',
      '任天堂': 'B', 'Nintendo': 'B',
      '索尼': 'B', 'Sony': 'B',
      
      // C级保底厂商
      '莉莉丝': 'C', 'Lilith': 'C',
      '灵犀互娱': 'C', '灵犀': 'C',
      '37': 'C', '三七': 'C', '三七互娱': 'C',
      '雷霆': 'C', '雷霆游戏': 'C',
      '诗悦网络': 'C', '诗悦': 'C',
      '鹰角': 'C', '鹰角网络': 'C',
      '叠纸': 'C', '叠纸游戏': 'C',
      '蛮啾': 'C', '蛮啾网络': 'C',
      '库洛': 'C', '库洛游戏': 'C',
      'Funplus': 'C', '趣加': 'C',
      '紫龙': 'C', '紫龙游戏': 'C',
      'Garena': 'C',
      '游塔': 'C',
      '心动': 'C', '心动网络': 'C', '心动公司': 'C',
      '游族': 'C', '游族网络': 'C',
      '海彼': 'C', '海彼网络': 'C',
      '壳木': 'C', '壳木游戏': 'C',
      'Nexon': 'C',
      '万代': 'C', '万代南梦宫': 'C', 'Bandai': 'C',
      '西山居': 'C',
      'IGG': 'C',
      '柠檬微趣': 'C',
      '网石': 'C', 'Netmarble': 'C',
      '微软': 'C', 'Microsoft': 'C'
    };

    // 平台优先级：手游 > PC > 主机
    this.platformPriority = ['手游', 'PC', '主机'];

    // 手游测试期评级标准
    this.mobileTestStandards = {
      'MMO/SLG': {
        'S': { officialBooking: 5000000, platformBooking: 2000000 },
        'A': { officialBooking: [3000000, 5000000], platformBooking: [250000, 2000000] },
        'B': { officialBooking: [1000000, 3000000], platformBooking: [100000, 250000] },
        'C': { officialBooking: 1000000, platformBooking: 100000 }
      },
      '策略卡牌': {
        'S': { officialBooking: 1000000, pvViews: 2000000 },
        'A': { officialBooking: 1000000, pvViews: 2000000 },  // 与S级标准一致，返回A/S级
        'B': { officialBooking: [500000, 1000000], pvViews: [500000, 2000000] },
        'C': { officialBooking: 500000, pvViews: 500000 }
      },
      '二次元卡牌': {
        'S': { pvViews: 7000000, platformBooking: 7000000 },
        'A': { pvViews: [5000000, 7000000], platformBooking: [3000000, 7000000] },
        'B': { pvViews: [1000000, 5000000], platformBooking: [1000000, 3000000] },
        'C': { pvViews: 1000000, platformBooking: 1000000 }
      },
      '竞技/大DAU': {
        'S': { officialBooking: 15000000, platformBooking: 3500000 },
        'A': { officialBooking: [5000000, 15000000], platformBooking: [1000000, 3500000] },
        'B': { officialBooking: [5000000, 15000000], platformBooking: [1000000, 3500000] },
        'C': { officialBooking: 5000000, platformBooking: 1000000 }
      }
    };

    // PC/主机评级标准
    this.pcConsoleStandards = {
      'S': { steamPCU: 150000, weeklySales: 1000000, twitchPCV: 500000, steamFollowers: 300000 },
      'A': { steamPCU: 100000, weeklySales: 500000, twitchPCV: 200000, steamFollowers: 150000 },
      'B': { steamPCU: 50000, weeklySales: 200000, twitchPCV: 200000, steamFollowers: 100000 },
      'C': { steamPCU: 10000, weeklySales: 100000, twitchPCV: 100000, steamFollowers: 50000 }
    };

    // 品类关键词映射（注意顺序：先匹配更具体的品类）
    this.genreKeywords = {
      '二次元卡牌': ['二次元', '女性向', '乙女', '动漫', 'ACG'],  // 优先匹配
      '策略卡牌': ['策略卡牌', '数值卡牌', 'CCG', '战棋', '卡牌'],  // 策略卡牌优先于卡牌
      'MMO/SLG': ['MMO', 'SLG', 'mmorpg', '战略'],  // 移除"策略"，避免误匹配
      '竞技/大DAU': ['竞技', 'MOBA', '大逃杀', '吃鸡', '体育', '动作', '模拟经营', '休闲', '轻竞技']
    };
  }

  /**
   * 对游戏进行战略定级
   */
  rateGame(gameInfo) {
    try {
      const name = gameInfo.name || '';
      const publisher = gameInfo.publisher || '';
      const type = gameInfo.type || gameInfo.genre || '';
      const status = gameInfo.status || '';
      const platform = gameInfo.platform || '';

      // 1. 识别平台
      const platforms = this.detectPlatforms(platform, type);
      
      // 2. 选择评级标准
      const standardType = this.selectStandardType(platforms, status);
      
      // 3. 识别品类
      const genre = this.detectGenre(type);
      
      // 4. 执行评级
      let rating = this.executeRating(standardType, genre, gameInfo);
      
      // 5. 应用厂商保底
      rating = this.applyVendorProtection(rating, publisher);
      
      return rating;
      
    } catch (error) {
      console.error('评级过程出错:', error.message);
      return 'D级';
    }
  }

  /**
   * 识别平台
   */
  detectPlatforms(platform, type) {
    const platforms = [];
    const text = `${platform} ${type}`.toLowerCase();
    
    if (text.includes('手游') || text.includes('移动') || text.includes('android') || text.includes('ios')) {
      platforms.push('手游');
    }
    if (text.includes('pc') || text.includes('steam') || text.includes('windows')) {
      platforms.push('PC');
    }
    if (text.includes('ps') || text.includes('playstation') || text.includes('xbox') || 
        text.includes('switch') || text.includes('ns') || text.includes('主机')) {
      platforms.push('主机');
    }
    
    return platforms.length > 0 ? platforms : ['手游']; // 默认手游
  }

  /**
   * 选择评级标准
   */
  selectStandardType(platforms, status) {
    // 按优先级选择
    for (const priorityPlatform of this.platformPriority) {
      if (platforms.includes(priorityPlatform)) {
        if (priorityPlatform === '手游') {
          return status.includes('测试') ? 'mobile_test' : 'mobile_release';
        } else {
          return 'pc_console';
        }
      }
    }
    return 'mobile_test';
  }

  /**
   * 识别品类
   */
  detectGenre(type) {
    const text = type.toLowerCase();
    
    for (const [genre, keywords] of Object.entries(this.genreKeywords)) {
      for (const keyword of keywords) {
        if (text.includes(keyword.toLowerCase())) {
          return genre;
        }
      }
    }
    
    return '竞技/大DAU'; // 默认品类
  }

  /**
   * 执行评级
   */
  executeRating(standardType, genre, gameInfo) {
    if (standardType === 'mobile_test') {
      return this.rateMobileTest(genre, gameInfo);
    } else if (standardType === 'mobile_release') {
      return this.rateMobileRelease(gameInfo);
    } else if (standardType === 'pc_console') {
      return this.ratePCConsole(gameInfo);
    }
    return 'D级';
  }

  /**
   * 手游测试期评级
   */
  rateMobileTest(genre, gameInfo) {
    const standards = this.mobileTestStandards[genre] || this.mobileTestStandards['竞技/大DAU'];
    
    // 提取数据
    const officialBooking = gameInfo.officialBooking || gameInfo.reserveCount || null;
    const pvViews = gameInfo.pvViews || null;
    const platformBooking = this.calculatePlatformBooking(gameInfo);
    
    // 检查双重达标
    const indicators = [
      officialBooking ? 'officialBooking' : null,
      pvViews ? 'pvViews' : null,
      platformBooking ? 'platformBooking' : null
    ].filter(Boolean);
    
    if (indicators.length < 2) {
      return 'D级'; // 数据不足，无法双重达标
    }
    
    // 按S/A/B/C顺序判断
    for (const rating of ['S', 'A', 'B', 'C']) {
      const standard = standards[rating];
      if (!standard) continue;
      
      let matched = true;
      let matchCount = 0;
      
      // 检查每个指标
      for (const [key, threshold] of Object.entries(standard)) {
        const value = key === 'officialBooking' ? officialBooking :
                      key === 'pvViews' ? pvViews :
                      key === 'platformBooking' ? platformBooking : null;
        
        if (value === null) continue;
        
        if (key === 'officialBooking' || key === 'pvViews' || key === 'platformBooking') {
          if (this.matchThreshold(value, threshold, rating)) {
            matchCount++;
          } else {
            matched = false;
          }
        }
      }
      
      // 双重达标：至少2个指标达标
      if (matched && matchCount >= 2) {
        // 策略卡牌S级和A级标准一致，返回A/S级
        if (genre === '策略卡牌' && rating === 'S') {
          return 'A/S级';
        }
        return rating + '级';
      }
    }
    
    return 'D级';
  }

  /**
   * 手游上线期评级
   */
  rateMobileRelease(gameInfo) {
    // 基于iOS畅销榜排名
    const iosRank = gameInfo.iosRank || gameInfo.appStoreRank || null;
    
    if (!iosRank) {
      return 'D级'; // 无数据
    }
    
    // 根据排名判断（A级和B级标准一致，返回A/B级）
    if (iosRank <= 10) return 'S级';
    if (iosRank <= 20) return 'A/B级';  // A级和B级标准一致
    if (iosRank <= 50) return 'C级';
    
    return 'D级';
  }

  /**
   * PC/主机评级
   */
  ratePCConsole(gameInfo) {
    const steamPCU = gameInfo.steamPCU || gameInfo.steamConcurrent || null;
    const weeklySales = gameInfo.weeklySales || null;
    const twitchPCV = gameInfo.twitchPCV || null;
    const steamFollowers = gameInfo.steamFollowers || gameInfo.followCount || null;
    
    // 检查是否有足够数据
    const hasData = steamPCU || weeklySales || twitchPCV || steamFollowers;
    if (!hasData) {
      return 'D级';
    }
    
    // 按S/A/B/C顺序判断
    for (const rating of ['S', 'A', 'B', 'C']) {
      const standard = this.pcConsoleStandards[rating];
      
      let matched = false;
      
      // 主要判断依据：Steam PCU 或 首周销量
      if (steamPCU && steamPCU >= standard.steamPCU) {
        matched = true;
      }
      if (weeklySales && weeklySales >= standard.weeklySales) {
        matched = true;
      }
      
      // 辅助判断依据
      if (twitchPCV && twitchPCV >= standard.twitchPCV) {
        matched = true;
      }
      if (steamFollowers && steamFollowers >= standard.steamFollowers) {
        matched = true;
      }
      
      if (matched) {
        return rating + '级';
      }
    }
    
    return 'D级';
  }

  /**
   * 计算平台预约量（TapTap+好游快爆+B站+应用宝）
   */
  calculatePlatformBooking(gameInfo) {
    if (!gameInfo.reserveCountBySource) {
      return gameInfo.platformBooking || null;
    }
    
    const sources = ['taptap', 'haoyoukuaibao', 'bilibili', 'yingyongbao'];
    let total = 0;
    
    for (const source of sources) {
      const count = gameInfo.reserveCountBySource[source];
      if (count && typeof count === 'number') {
        total += count;
      }
    }
    
    return total > 0 ? total : null;
  }

  /**
   * 匹配阈值
   */
  matchThreshold(value, threshold, rating) {
    if (rating === 'S' || rating === 'C') {
      // S级：大于阈值，C级：小于阈值
      const compareValue = Array.isArray(threshold) ? threshold[0] : threshold;
      return rating === 'S' ? value >= compareValue : value < compareValue;
    } else {
      // A/B级：区间判断
      if (Array.isArray(threshold)) {
        return value >= threshold[0] && value < threshold[1];
      } else {
        return value >= threshold;
      }
    }
  }

  /**
   * 应用厂商保底机制
   */
  applyVendorProtection(rating, publisher) {
    // 查找厂商保底评级
    let baseRating = null;
    
    for (const [vendor, base] of Object.entries(this.vendorBaseRating)) {
      if (publisher.includes(vendor) || vendor.includes(publisher)) {
        baseRating = base;
        break;
      }
    }
    
    if (!baseRating) return rating;
    
    // 比较评级
    const ratingOrder = { 'S': 4, 'A': 3, 'B': 2, 'C': 1, 'D': 0, 'A/S': 3.5, 'A/B': 2.5 };
    let currentLevel = rating.replace('级', '');
    // 处理特殊情况：A/S级、A/B级
    if (currentLevel === 'A/S') {
      currentLevel = 'A/S';
    } else if (currentLevel === 'A/B') {
      currentLevel = 'A/B';
    }
    const baseLevel = baseRating;
    
    // 保底机制：取较高评级
    if (ratingOrder[currentLevel] >= ratingOrder[baseLevel]) {
      return rating;
    } else {
      return baseLevel + '级';
    }
  }
}

module.exports = StrategyRater;
