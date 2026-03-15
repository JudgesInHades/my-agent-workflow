/**
 * 网页格式化模块 - HTML页面生成
 * 功能：将游戏数据转换为美观的网页界面
 */

class WebFormatter {
  constructor() {
    this.cssStyle = `
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
        .container { max-width: 1200px; margin: 0 auto; background: white; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); padding: 30px; }
        h1 { color: #2c3e50; text-align: center; margin-bottom: 10px; }
        .subtitle { text-align: center; color: #7f8c8d; margin-bottom: 30px; }
        .stats { display: flex; justify-content: space-around; margin: 20px 0; padding: 15px; background: #ecf0f1; border-radius: 8px; }
        .stat-item { text-align: center; }
        .stat-number { font-size: 24px; font-weight: bold; color: #2c3e50; }
        .stat-label { font-size: 14px; color: #7f8c8d; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background-color: #34495e; color: white; font-weight: 600; }
        tr:hover { background-color: #f8f9fa; }
        .rating-S { background-color: #e74c3c; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
        .rating-A { background-color: #f39c12; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
        .rating-B { background-color: #3498db; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
        .rating-C { background-color: #95a5a6; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
        .rating-D { background-color: #34495e; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
        .source-link { color: #3498db; text-decoration: none; font-size: 12px; }
        .footer { text-align: center; margin-top: 30px; color: #7f8c8d; font-size: 14px; }
      </style>
    `;
  }

  /**
   * 生成完整HTML页面
   */
  generateWebPage(games, summary) {
    const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>游戏市场情报报告</title>
    ${this.cssStyle}
</head>
<body>
    <div class="container">
        <h1>🎮 游戏市场情报报告</h1>
        <div class="subtitle">未来7天新游戏上线分析</div>
        
        <div class="stats">
            <div class="stat-item">
                <div class="stat-number">${summary.total}</div>
                <div class="stat-label">游戏总数</div>
            </div>
            <div class="stat-item">
                <div class="stat-number">${summary.byRating['S级'] || 0}</div>
                <div class="stat-label">S级游戏</div>
            </div>
            <div class="stat-item">
                <div class="stat-number">${summary.byRating['A级'] || 0}</div>
                <div class="stat-label">A级游戏</div>
            </div>
            <div class="stat-item">
                <div class="stat-number">${summary.topPublisher}</div>
                <div class="stat-label">主要发行商</div>
            </div>
        </div>

        <table>
            <thead>
                <tr>
                    <th>游戏名</th>
                    <th>上线时间</th>
                    <th>发行商/厂商</th>
                    <th>类型</th>
                    <th>简介要点</th>
                    <th>评级</th>
                    <th>数据来源</th>
                </tr>
            </thead>
            <tbody>
                ${games.map(game => this.generateTableRow(game)).join('')}
            </tbody>
        </table>

        <div class="footer">
            <p>报告生成时间: ${new Date().toLocaleString('zh-CN')}</p>
            <p>数据来源: 16p.com 开测表 | 开发: GameIntel Agent</p>
        </div>
    </div>
</body>
</html>`;
    
    return html;
  }

  generateTableRow(game) {
    const ratingClass = `rating-${game.rating.replace('级', '')}`;
    return `
      <tr>
        <td><strong>${game.name}</strong></td>
        <td>${game.releaseDate}</td>
        <td>${game.publisher}</td>
        <td>${game.genre}</td>
        <td>${game.description.substring(0, 80)}...</td>
        <td><span class="${ratingClass}">${game.rating}</span></td>
        <td><a href="${game.sourceUrl}" class="source-link" target="_blank">查看详情</a></td>
      </tr>`;
  }
}

module.exports = WebFormatter;