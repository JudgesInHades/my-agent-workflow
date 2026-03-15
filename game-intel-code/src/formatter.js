/**
 * 输出格式化模块 - Markdown表格生成
 * 功能：生成标准化Markdown表格，支持预约数、PV播放量、评级等字段
 */

class OutputFormatter {
  constructor() {
    this.headers = [
      '游戏名',
      '上线时间',
      '发行商',
      '类型',
      '评级',
      '预约数',
      'PV播放',
      '数据来源'
    ];
  }

  /**
   * 生成Markdown表格
   */
  formatToMarkdown(games) {
    if (!games || games.length === 0) {
      return '# 游戏市场情报报告\n\n暂无新游戏上线信息';
    }

    let markdown = '# 游戏市场情报报告\n\n';
    markdown += `**扫描时间**: ${new Date().toISOString().split('T')[0]}\n`;
    markdown += `**未来7天游戏总数**: ${games.length}款\n\n`;

    markdown += '| ' + this.headers.join(' | ') + ' |\n';
    markdown += '| ' + this.headers.map(() => '---').join(' | ') + ' |\n';

    games.forEach(game => {
      const row = [
        game.name || '',
        game.releaseDate || game.date || '',
        game.publisher || '-',
        game.genre || game.type || '-',
        game.rating || '-',
        this.formatReserveCount(game),
        this.formatPvViews(game),
        this.formatSource(game)
      ];
      markdown += '| ' + row.join(' | ') + ' |\n';
    });

    markdown += '\n---\n*数据来源: 16p.com + TapTap + Steam + 游研社*';
    return markdown;
  }

  /**
   * 格式化预约数
   */
  formatReserveCount(game) {
    if (game.reserveCount) {
      return this.formatNumber(game.reserveCount);
    }
    
    // 从各渠道汇总
    const sources = game.reserveCountBySource || {};
    const counts = Object.values(sources).filter(c => c > 0);
    
    if (counts.length > 0) {
      const total = counts.reduce((a, b) => a + b, 0);
      return this.formatNumber(total);
    }
    
    return '-';
  }

  /**
   * 格式化PV播放量
   */
  formatPvViews(game) {
    if (game.pvViews) {
      return this.formatNumber(game.pvViews);
    }
    return '-';
  }

  /**
   * 格式化数字（万/亿）
   */
  formatNumber(num) {
    if (num >= 100000000) {
      return (num / 100000000).toFixed(1) + '亿';
    } else if (num >= 10000) {
      return (num / 10000).toFixed(1) + '万';
    }
    return num.toLocaleString();
  }

  /**
   * 格式化数据来源
   */
  formatSource(game) {
    if (game.sourceUrl) {
      return `[链接](${game.sourceUrl})`;
    }
    return game.source || '-';
  }

  /**
   * 生成简要统计
   */
  generateSummary(games) {
    const levelCount = {};
    games.forEach(game => {
      const level = game.rating || 'D级';
      levelCount[level] = (levelCount[level] || 0) + 1;
    });

    return {
      total: games.length,
      byRating: levelCount,
      topPublisher: this.findTopPublisher(games),
      platforms: this.countPlatforms(games),
      genres: this.countGenres(games)
    };
  }

  /**
   * 找出最频繁的发行商
   */
  findTopPublisher(games) {
    const pubCount = {};
    games.forEach(game => {
      if (game.publisher) {
        pubCount[game.publisher] = (pubCount[game.publisher] || 0) + 1;
      }
    });
    return Object.keys(pubCount).reduce((a, b) =>
      pubCount[a] > pubCount[b] ? a : b, '');
  }

  /**
   * 统计平台分布
   */
  countPlatforms(games) {
    const platforms = {};
    games.forEach(game => {
      const platform = game.platform || '未知';
      platforms[platform] = (platforms[platform] || 0) + 1;
    });
    return platforms;
  }

  /**
   * 统计类型分布
   */
  countGenres(games) {
    const genres = {};
    games.forEach(game => {
      const genre = game.genre || game.type || '未知';
      genres[genre] = (genres[genre] || 0) + 1;
    });
    return genres;
  }

  /**
   * 生成详细报告（包含更多字段）
   */
  formatDetailedReport(games) {
    if (!games || games.length === 0) {
      return '# 游戏市场情报详细报告\n\n暂无新游戏上线信息';
    }

    let markdown = '# 游戏市场情报详细报告\n\n';
    markdown += `**扫描时间**: ${new Date().toISOString().split('T')[0]}\n`;
    markdown += `**游戏总数**: ${games.length}款\n\n`;

    // 按评级分组
    const byRating = {};
    games.forEach(game => {
      const rating = game.rating || '未评级';
      if (!byRating[rating]) byRating[rating] = [];
      byRating[rating].push(game);
    });

    // 按评级输出
    const ratingOrder = ['S级', 'A级', 'A/S级', 'A/B级', 'B级', 'C级', 'D级', '未评级'];
    
    for (const rating of ratingOrder) {
      const ratingGames = byRating[rating];
      if (!ratingGames || ratingGames.length === 0) continue;

      markdown += `## ${rating} (${ratingGames.length}款)\n\n`;
      
      ratingGames.forEach(game => {
        markdown += `### ${game.name}\n\n`;
        markdown += `| 字段 | 内容 |\n`;
        markdown += `|------|------|\n`;
        markdown += `| 上线时间 | ${game.releaseDate || game.date || '-'} |\n`;
        markdown += `| 发行商 | ${game.publisher || '-'} |\n`;
        markdown += `| 开发商 | ${game.developer || '-'} |\n`;
        markdown += `| 平台 | ${game.platform || '-'} |\n`;
        markdown += `| 类型 | ${game.genre || game.type || '-'} |\n`;
        markdown += `| 评级 | ${game.rating || '-'} |\n`;
        markdown += `| 预约数 | ${this.formatReserveCount(game)} |\n`;
        markdown += `| PV播放 | ${this.formatPvViews(game)} |\n`;
        
        // 预约数详情
        if (game.reserveCountBySource && Object.keys(game.reserveCountBySource).length > 0) {
          const details = Object.entries(game.reserveCountBySource)
            .map(([source, count]) => `${source}: ${this.formatNumber(count)}`)
            .join(', ');
          markdown += `| 预约数详情 | ${details} |\n`;
        }
        
        // 标签
        if (game.tags && game.tags.length > 0) {
          markdown += `| 标签 | ${game.tags.slice(0, 5).join(', ')} |\n`;
        }
        
        // 简介
        if (game.description) {
          markdown += `| 简介 | ${game.description.substring(0, 100)}${game.description.length > 100 ? '...' : ''} |\n`;
        }
        
        markdown += `| 来源 | ${this.formatSource(game)} |\n`;
        markdown += '\n';
      });
    }

    // 统计信息
    const summary = this.generateSummary(games);
    markdown += '## 📊 统计信息\n\n';
    markdown += `**总游戏数**: ${summary.total}款\n\n`;
    
    markdown += '**评级分布**:\n';
    for (const [rating, count] of Object.entries(summary.byRating)) {
      markdown += `- ${rating}: ${count}款\n`;
    }
    markdown += '\n';
    
    if (summary.topPublisher) {
      markdown += `**最活跃发行商**: ${summary.topPublisher}\n\n`;
    }

    markdown += '---\n*数据来源: 16p.com + TapTap + Steam + 游研社 + 好游快爆 + B站*';
    return markdown;
  }
}

module.exports = OutputFormatter;
