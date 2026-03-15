#!/usr/bin/env node
/**
 * 报告推送脚本 - 将扫描结果推送到Feishu群聊
 * 用法: node src/scripts/push-report.js [report-file]
 */

const path = require('path');
const fs = require('fs');

// 配置
const CONFIG = {
  feishuChatId: 'oc_835c38fd1eeed0ba55d6ac356dfdbd36',
  outputDir: path.join(__dirname, '../../output')
};

async function pushReport(reportFile) {
  // 如果没有指定文件，找最新的报告
  if (!reportFile) {
    const files = fs.readdirSync(CONFIG.outputDir)
      .filter(f => f.startsWith('daily-report-') && f.endsWith('.md'))
      .sort()
      .reverse();
    
    if (files.length === 0) {
      console.log('没有找到报告文件');
      return;
    }
    
    reportFile = path.join(CONFIG.outputDir, files[0]);
  }
  
  // 读取报告内容
  const content = fs.readFileSync(reportFile, 'utf-8');
  
  // 截取前4000字符（Feishu消息限制）
  const truncatedContent = content.length > 4000 
    ? content.substring(0, 4000) + '\n\n... (内容已截断，完整报告见文件)'
    : content;
  
  console.log('报告内容预览:');
  console.log(truncatedContent.substring(0, 500));
  console.log('\n---');
  console.log(`完整报告: ${reportFile}`);
  console.log(`内容长度: ${content.length}字符`);
  
  // TODO: 使用Feishu API推送
  // 需要配置Feishu机器人webhook
  console.log('\n提示: 需要配置Feishu机器人webhook才能自动推送');
}

// 如果直接运行
if (require.main === module) {
  const reportFile = process.argv[2];
  pushReport(reportFile).catch(err => {
    console.error('推送失败:', err);
    process.exit(1);
  });
}

module.exports = pushReport;
