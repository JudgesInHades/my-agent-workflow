/**
 * Steam数据源 - 获取Steam即将推出游戏
 * 使用Steam Store API获取数据
 * 
 * 数据获取流程：
 * 1. 搜索API获取即将推出游戏列表（支持分页）
 * 2. appdetails API 获取每款游戏详情（开发商、发行商、发布日期等）
 * 3. 可选：按热度筛选（知名厂商、有Demo、媒体数量等）
 */

const axios = require('axios');

class SteamSource {
  constructor(config = {}) {
    this.name = 'steam';
    this.displayName = 'Steam';
    this.priority = config.priority || 30;
    this.enabled = config.enabled !== false;
    this.targetWindow = config.targetWindow || 7;
    this.apiUrl = 'https://store.steampowered.com/api';
    this.storeUrl = 'https://store.steampowered.com';
    this.maxGames = config.maxGames || 50;
    this.fetchDetails = config.fetchDetails !== false;
    this.useSearchApi = config.useSearchApi !== false;
    
    // 热度筛选配置
    this.filterByPopularity = config.filterByPopularity || false;
    this.minPopularityScore = config.minPopularityScore || 30; // 默认阈值30分
    
    // 知名厂商分级列表（按市值/营收分级）
    this.publisherTiers = {
      // Tier 1 - 全球巨头（市值>100亿美元）+60分
      tier1: [
        'Tencent', '腾讯',
        'Sony Interactive Entertainment', 'Sony',
        'Microsoft Gaming', 'Microsoft Studios', 'Microsoft',
        'Nintendo', '任天堂',
        'Activision Blizzard', 'Activision', 'Blizzard',
        'Electronic Arts', 'EA',
        'Ubisoft', '育碧',
        'Take-Two Interactive', 'Take-Two', 'Rockstar Games', '2K',
        'NetEase', '网易',
        'Bandai Namco', 'Bandai Namco Entertainment', '万代南梦宫'
      ],
      // Tier 2 - 大型厂商（市值10-100亿美元）+50分
      tier2: [
        'Capcom', '卡普空',
        'Square Enix', '史克威尔艾尼克斯',
        'Sega', 'Sega Sammy', '世嘉',
        'Konami', '科乐美',
        'Embracer Group', 'Embracer',
        'Krafton',
        'Nexon', 'NEXON',
        'CD Projekt', 'CD Projekt Red',
        'miHoYo', '米哈游', 'HoYoverse',
        'NCSoft',
        'Mag Interactive'
      ],
      // Tier 3 - 知名独立发行商 +40分
      tier3: [
        'Devolver Digital',
        'Annapurna Interactive', 'Annapurna',
        'Team17',
        'Paradox Interactive', 'Paradox',
        'Focus Entertainment', 'Focus Home Interactive',
        'Daedalic Entertainment', 'Daedalic',
        'THQ Nordic', 'THQ',
        'Private Division',
        'Epic Games',
        'Supercell',
        'Cygames'
      ],
      // Tier 4 - 口碑工作室 +30分
      tier4: [
        'Larian Studios', 'Larian',
        'FromSoftware', 'From Software',
        'Supergiant Games', 'Supergiant',
        'Motion Twin',
        'Red Hook Studios',
        'Klei Entertainment', 'Klei',
        'Coffee Stain',
        'IO Interactive',
        'Hello Games',
        'Hypergryph', '鹰角', '鹰角网络',
        'Kuro Games', '库洛', '库洛游戏',
        'Papergames', '叠纸', '叠纸游戏'
      ]
    };
    
    // 构建厂商->分数映射
    this.publisherScoreMap = {};
    this.publisherTiers.tier1.forEach(p => this.publisherScoreMap[p.toLowerCase()] = 60);
    this.publisherTiers.tier2.forEach(p => this.publisherScoreMap[p.toLowerCase()] = 50);
    this.publisherTiers.tier3.forEach(p => this.publisherScoreMap[p.toLowerCase()] = 40);
    this.publisherTiers.tier4.forEach(p => this.publisherScoreMap[p.toLowerCase()] = 30);
  }

  /**
   * 扫描Steam即将推出游戏
   */
  async scan() {
    try {
      console.log(`[${this.displayName}] 开始扫描...`);
      
      let games = [];
      
      if (this.useSearchApi) {
        // 方式1：使用搜索API获取更多游戏
        games = await this.scanViaSearchApi();
      } else {
        // 方式2：使用featuredcategories API（仅10款）
        games = await this.scanViaFeaturedApi();
      }
      
      // 过滤未来7天
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      let filteredGames = games.filter(game => {
        if (!game.date || game.date === '待定') return true;
        const gameDate = new Date(game.date);
        const diffTime = gameDate - today;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= this.targetWindow;
      });

      // 按热度筛选
      filteredGames = this.filterByPopularityScore(filteredGames);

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
   * 通过搜索API扫描（支持分页，获取更多游戏）
   */
  async scanViaSearchApi() {
    const games = [];
    const pageSize = 50; // 每页最多50款
    const pages = Math.ceil(this.maxGames / pageSize);
    
    try {
      for (let page = 0; page < pages; page++) {
        const start = page * pageSize;
        const count = Math.min(pageSize, this.maxGames - games.length);
        
        if (count <= 0) break;
        
        console.log(`[${this.displayName}] 获取第 ${page + 1} 页 (start=${start}, count=${count})...`);
        
        const response = await axios.get(`${this.storeUrl}/search/results/`, {
          params: {
            sort: 'release_date_asc',
            specials: 0,
            filter: 'comingsoon',
            os: 'win',
            l: 'schinese',
            count: count,
            start: start
          },
          timeout: 15000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        });
        
        const html = response.data;
        
        // 从HTML中提取游戏信息
        const appIds = this.extractAppIds(html);
        const names = this.extractNames(html);
        const releaseDates = this.extractReleaseDates(html);
        
        if (appIds.length === 0) {
          console.log(`[${this.displayName}] 第 ${page + 1} 页无数据，停止分页`);
          break;
        }
        
        console.log(`[${this.displayName}] 第 ${page + 1} 页找到 ${appIds.length} 款游戏`);
        
        // 组合基础数据
        for (let i = 0; i < appIds.length && games.length < this.maxGames; i++) {
          const gameData = {
            appId: appIds[i],
            name: names[i] || `Game ${appIds[i]}`,
            releaseDate: releaseDates[i] || null
          };
          
          // 获取详情（可选）
          if (this.fetchDetails) {
            try {
              const details = await this.getGameDetails(appIds[i]);
              if (details) {
                Object.assign(gameData, details);
              }
              await this.sleep(200); // 避免请求过快
            } catch (err) {
              console.warn(`[${this.displayName}] 获取详情失败: ${appIds[i]}`);
            }
          }
          
          games.push(this.normalizeGame(gameData));
        }
        
        // 如果返回数量少于请求数量，说明没有更多了
        if (appIds.length < count) {
          console.log(`[${this.displayName}] 已获取全部数据`);
          break;
        }
        
        // 页间延时
        if (page < pages - 1) {
          await this.sleep(500);
        }
      }
      
    } catch (error) {
      console.error(`[${this.displayName}] 搜索API失败:`, error.message);
      // 降级到featuredcategories API
      if (games.length === 0) {
        return this.scanViaFeaturedApi();
      }
    }
    
    return games;
  }

  /**
   * 通过featuredcategories API扫描（仅10款精选）
   */
  async scanViaFeaturedApi() {
    const games = [];
    
    const response = await axios.get(`${this.apiUrl}/featuredcategories?l=schinese`, {
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const comingSoon = response.data.coming_soon?.items || [];
    console.log(`[${this.displayName}] Featured API找到 ${comingSoon.length} 款游戏`);
    
    for (const item of comingSoon.slice(0, this.maxGames)) {
      let gameData = {
        appId: item.id,
        name: item.name,
        headerImage: item.header_image,
        windows: item.windows_available,
        mac: item.mac_available,
        linux: item.linux_available
      };
      
      if (this.fetchDetails) {
        const details = await this.getGameDetails(item.id);
        if (details) {
          Object.assign(gameData, details);
        }
        await this.sleep(200);
      }
      
      games.push(this.normalizeGame(gameData));
    }
    
    return games;
  }

  /**
   * 从HTML中提取AppID
   */
  extractAppIds(html) {
    const regex = /data-ds-appid="(\d+)"/g;
    const ids = [];
    let match;
    while ((match = regex.exec(html)) !== null) {
      ids.push(match[1]);
    }
    return ids;
  }

  /**
   * 从HTML中提取游戏名称
   */
  extractNames(html) {
    const regex = /class="title">([^<]+)</g;
    const names = [];
    let match;
    while ((match = regex.exec(html)) !== null) {
      names.push(match[1].trim());
    }
    return names;
  }

  /**
   * 从HTML中提取发布日期
   */
  extractReleaseDates(html) {
    // Steam搜索结果的日期格式（中文）：2026 年 3 月 14 日
    const regex = /released[^>]*>([^<]+)/gi;
    const dates = [];
    let match;
    while ((match = regex.exec(html)) !== null) {
      const dateStr = match[1].trim();
      dates.push(this.parseSearchDate(dateStr));
    }
    return dates;
  }

  /**
   * 解析搜索结果日期
   */
  parseSearchDate(dateStr) {
    // 格式1：2026 年 3 月 14 日 -> 2026-03-14
    const chineseMatch = dateStr.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
    if (chineseMatch) {
      return `${chineseMatch[1]}-${chineseMatch[2].padStart(2, '0')}-${chineseMatch[3].padStart(2, '0')}`;
    }
    
    // 格式2：Mar 14, 2026 -> 2026-03-14
    const months = {
      'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04',
      'May': '05', 'Jun': '06', 'Jul': '07', 'Aug': '08',
      'Sep': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
    };
    
    const englishMatch = dateStr.match(/(\w{3})\s+(\d+),?\s+(\d{4})/);
    if (englishMatch) {
      const month = months[englishMatch[1]] || '01';
      const day = englishMatch[2].padStart(2, '0');
      return `${englishMatch[3]}-${month}-${day}`;
    }
    
    return null;
  }

  /**
   * 获取游戏详情（含VGInsight关注者数据）
   */
  async getGameDetails(appId) {
    try {
      const response = await axios.get(`${this.apiUrl}/appdetails?appids=${appId}&l=schinese`, {
        timeout: 10000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
      
      const data = response.data[appId];
      if (!data || !data.success) return null;
      
      const app = data.data;
      
      return {
        type: app.type,
        developers: app.developers,
        publishers: app.publishers,
        releaseDate: app.release_date?.date,
        comingSoon: app.release_date?.coming_soon,
        genres: app.genres?.map(g => g.description) || [],
        shortDescription: app.short_description,
        headerImage: app.header_image,
        screenshots: app.screenshots?.map(s => s.path_full) || [],
        movies: app.movies?.map(m => m.mp4?.max) || [],
        platforms: app.platforms,
        hasDemo: !!app.demos,
        recommendations: app.recommendations?.total || 0,
        metacritic: app.metacritic?.score || null,
        // VGInsight关注者数据需要通过browser工具获取
        // 调用方式：source.getVGInsightFollowers(appId)
        followers: null
      };
    } catch (error) {
      console.error(`[${this.displayName}] 获取详情失败:`, error.message);
      return null;
    }
  }

  /**
   * 从VGInsight获取关注者数量
   * 需要在OpenClaw环境中通过browser工具调用
   * 
   * @param {string} appId - Steam App ID
   * @param {Object} browserSnapshot - 预获取的VGInsight页面快照
   * @returns {number|null} 关注者数量
   */
  parseVGInsightFollowers(browserSnapshot) {
    if (!browserSnapshot) return null;
    
    try {
      // 从快照字符串中提取关注者数量
      const snapshotStr = JSON.stringify(browserSnapshot);
      
      // VGInsight格式：heading "7,953" 后跟 "followers"
      const match = snapshotStr.match(/"(\d[\d,]+)"[^}]*followers/i);
      if (match) {
        const followers = parseInt(match[1].replace(/,/g, ''));
        return followers;
      }
      
      return null;
    } catch (error) {
      console.error(`[${this.displayName}] 解析VGInsight失败:`, error.message);
      return null;
    }
  }

  /**
   * 设置关注者数据（供外部调用）
   */
  setFollowers(game, followers) {
    if (followers && followers > 0) {
      game.followers = followers;
      // 重新计算热度分数
      game.popularityScore = this.calculatePopularityScore(game);
      game.popularityFactors = game._popularityFactors || [];
      delete game._popularityFactors;
    }
    return game;
  }

  /**
   * 标准化游戏数据
   */
  normalizeGame(game) {
    // 解析发布日期
    let date = '待定';
    if (game.releaseDate) {
      const match = game.releaseDate.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
      if (match) {
        date = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
      } else {
        const parsed = new Date(game.releaseDate);
        if (!isNaN(parsed.getTime())) {
          date = parsed.toISOString().split('T')[0];
        }
      }
    }
    
    // 平台
    const platforms = [];
    if (game.windows || game.platforms?.windows) platforms.push('Windows');
    if (game.mac || game.platforms?.mac) platforms.push('Mac');
    if (game.linux || game.platforms?.linux) platforms.push('Linux');
    
    const normalized = {
      name: game.name,
      date: date,
      releaseDate: date,
      status: game.comingSoon ? '即将推出' : '已发布',
      platform: platforms.join('/') || 'PC',
      publisher: game.publishers?.[0] || game.publishers || null,
      developer: game.developers?.[0] || game.developers || null,
      genre: game.genres?.[0] || 'PC游戏',
      genres: game.genres || [],
      type: game.type || 'game',
      source: this.name,
      sourceUrl: `${this.storeUrl}/app/${game.appId}`,
      appId: game.appId,
      headerImage: game.headerImage,
      shortDescription: game.shortDescription,
      // 热度相关
      recommendations: game.recommendations || 0,
      metacritic: game.metacritic,
      followers: game.followers || null
    };
    
    // 计算热度分数
    normalized.popularityScore = this.calculatePopularityScore(normalized);
    normalized.popularityFactors = normalized._popularityFactors || [];
    delete normalized._popularityFactors;
    
    return normalized;
  }

  /**
   * 计算热度分数（0-100）
   * 使用多维度指标：
   * 1. 知名厂商分级（按市值/营收分级）
   * 2. VGInsight关注者数量（参考rater.js标准）
   * 3. Steam评测数量（已发布游戏）
   * 4. Metacritic评分
   */
  calculatePopularityScore(game) {
    let score = 0;
    let factors = [];
    
    // 1. 知名厂商分级加分
    const publisherStr = (game.publisher || '');
    const developerStr = (game.developer || '');
    
    const checkPublisher = (name) => {
      if (!name) return null;
      const nameLower = name.toLowerCase();
      
      if (this.publisherScoreMap[nameLower]) {
        return { score: this.publisherScoreMap[nameLower], name: name };
      }
      
      for (const [publisher, pubScore] of Object.entries(this.publisherScoreMap)) {
        const wordBoundary = new RegExp(`\\b${publisher.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (wordBoundary.test(name)) {
          return { score: pubScore, name: publisher };
        }
      }
      
      return null;
    };
    
    const devMatch = checkPublisher(developerStr);
    const pubMatch = checkPublisher(publisherStr);
    
    if (devMatch) {
      score += devMatch.score;
      const tier = devMatch.score === 60 ? 'Tier1' : devMatch.score === 50 ? 'Tier2' : devMatch.score === 40 ? 'Tier3' : 'Tier4';
      factors.push(`开发商${tier}+${devMatch.score}`);
    } else if (pubMatch) {
      score += pubMatch.score;
      const tier = pubMatch.score === 60 ? 'Tier1' : pubMatch.score === 50 ? 'Tier2' : pubMatch.score === 40 ? 'Tier3' : 'Tier4';
      factors.push(`发行商${tier}+${pubMatch.score}`);
    }
    
    // 2. VGInsight关注者数量（参考rater.js标准分级）
    // rater.js标准：Steam Followers分界线为 30w/15w/10w/5w
    if (game.followers && game.followers > 0) {
      if (game.followers >= 300000) {
        score += 40;
        factors.push(`关注${this.formatNumber(game.followers)}+40`);
      } else if (game.followers >= 150000) {
        score += 30;
        factors.push(`关注${this.formatNumber(game.followers)}+30`);
      } else if (game.followers >= 100000) {
        score += 25;
        factors.push(`关注${this.formatNumber(game.followers)}+25`);
      } else if (game.followers >= 50000) {
        score += 20;
        factors.push(`关注${this.formatNumber(game.followers)}+20`);
      } else if (game.followers >= 10000) {
        score += 10;
        factors.push(`关注${this.formatNumber(game.followers)}+10`);
      }
      // <1w 不加分
    }
    
    // 3. Steam评测数量（已发布游戏）
    // 调整标准：对于Steam游戏，1000评测已经是不错的成绩
    if (game.recommendations && game.recommendations > 0) {
      if (game.recommendations >= 10000) {
        score += 40;
        factors.push(`评测${this.formatNumber(game.recommendations)}+40`);
      } else if (game.recommendations >= 5000) {
        score += 30;
        factors.push(`评测${this.formatNumber(game.recommendations)}+30`);
      } else if (game.recommendations >= 1000) {
        score += 20;
        factors.push(`评测${this.formatNumber(game.recommendations)}+20`);
      } else if (game.recommendations >= 100) {
        score += 10;
        factors.push(`评测${this.formatNumber(game.recommendations)}+10`);
      }
    }
    
    // 4. Metacritic评分
    // 80+已经是很值得关注的游戏
    if (game.metacritic) {
      if (game.metacritic >= 90) {
        score += 30;
        factors.push(`MC${game.metacritic}+30`);
      } else if (game.metacritic >= 80) {
        score += 25;
        factors.push(`MC${game.metacritic}+25`);
      } else if (game.metacritic >= 70) {
        score += 15;
        factors.push(`MC${game.metacritic}+15`);
      } else if (game.metacritic >= 60) {
        score += 10;
        factors.push(`MC${game.metacritic}+10`);
      }
    }
    
    game._popularityFactors = factors;
    
    return Math.min(100, score);
  }

  /**
   * 格式化数字（1000 -> 1K）
   */
  formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(0) + 'K';
    return num.toString();
  }

  /**
   * 按热度筛选游戏
   */
  filterByPopularityScore(games) {
    if (!this.filterByPopularity) {
      return games;
    }
    
    const filtered = games.filter(g => g.popularityScore >= this.minPopularityScore);
    console.log(`[${this.displayName}] 热度筛选: ${games.length} -> ${filtered.length} (阈值: ${this.minPopularityScore})`);
    
    // 按热度分数排序
    filtered.sort((a, b) => b.popularityScore - a.popularityScore);
    
    return filtered;
  }

  /**
   * 延时
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 获取数据源信息
   */
  getSourceInfo() {
    return {
      name: this.displayName,
      url: `${this.storeUrl}/comingsoon/`,
      priority: this.priority,
      platform: 'PC',
      fields: ['name', 'date', 'developer', 'publisher', 'genres', 'shortDescription', 'headerImage', 'screenshots'],
      advantages: ['官方API', '数据完整', '有开发商/发行商信息', '有发布日期'],
      limitations: ['需要多次API调用获取详情', '有请求频率限制']
    };
  }
}

module.exports = SteamSource;
