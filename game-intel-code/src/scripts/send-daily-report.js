#!/usr/bin/env node
/**
 * 发送每日报告到Feishu群聊
 * 使用OpenClaw message工具发送文件
 * 
 * 用法: node src/scripts/send-daily-report.js
 */

const path = require('path');
const fs = require('fs');

// 配置
const CONFIG = {
  outputDir: path.join(__dirname, '../../output'),
  feishuChatId: 'oc_835c38fd1eeed0ba55d6ac356dfdbd36'
};

/**
 * 获取今天的报告文件路径
 */
function getTodayReportPath() {
  const today = new Date().toISOString().split('T')[0];
  return path.join(CONFIG.outputDir, `daily-report-${today}.md`);
}

/**
 * 获取发送标记文件路径
 */
function getSentFlagPath() {
  const today = new Date().toISOString().split('T')[0];
  return path.join(CONFIG.outputDir, `.sent-${today}`);
}

/**
 * 检查今天是否已发送
 */
function hasSentToday() {
  return fs.existsSync(getSentFlagPath());
}

/**
 * 标记今天已发送
 */
function markAsSent() {
  fs.writeFileSync(getSentFlagPath(), new Date().toISOString());
}

/**
 * 主函数 - 输出报告文件路径
 * OpenClaw会检测输出并使用message工具发送
 */
async function sendDailyReport() {
  const timestamp = new Date().toISOString();
  
  console.log('========================================');
  console.log('  每日游戏情报报告');
  console.log(`  检查时间: ${timestamp}`);
  console.log('========================================\n');
  
  // 检查是否已发送
  if (hasSentToday()) {
    console.log('✅ 今天已发送过报告，跳过');
    return { success: true, alreadySent: true };
  }
  
  // 检查报告文件
  const reportPath = getTodayReportPath();
  if (!fs.existsSync(reportPath)) {
    console.log('❌ 未找到今天的报告文件');
    console.log(`   期望位置: ${reportPath}`);
    return { success: false, error: '未找到报告文件' };
  }
  
  // 输出报告路径（OpenClaw会检测并发送）
  console.log(`SEND_FILE:${reportPath}`);
  
  // 标记已发送
  markAsSent();
  
  console.log(`✅ 报告已发送: ${reportPath}`);
  
  return {
    success: true,
    file: reportPath,
    sentAt: timestamp
  };
}

// 如果直接运行
if (require.main === module) {
  sendDailyReport().catch(err => {
    console.error('错误:', err);
    process.exit(1);
  });
}

module.exports = sendDailyReport;
