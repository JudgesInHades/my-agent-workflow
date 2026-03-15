#!/usr/bin/env node
/**
 * 触发发送报告
 * 创建一个标记文件，OpenClaw heartbeat会检测并发送
 * 
 * 用法: node src/scripts/trigger-send.js
 */

const path = require('path');
const fs = require('fs');

const CONFIG = {
  triggerDir: path.join(__dirname, '../../triggers'),
  triggerFile: 'send-report.trigger'
};

async function triggerSend() {
  // 确保目录存在
  if (!fs.existsSync(CONFIG.triggerDir)) {
    fs.mkdirSync(CONFIG.triggerDir, { recursive: true });
  }
  
  // 创建触发文件
  const triggerPath = path.join(CONFIG.triggerDir, CONFIG.triggerFile);
  const timestamp = new Date().toISOString();
  
  fs.writeFileSync(triggerPath, JSON.stringify({
    timestamp,
    action: 'send-daily-report'
  }, null, 2));
  
  console.log(`✅ 已创建触发文件: ${triggerPath}`);
  console.log(`   时间: ${timestamp}`);
  console.log('   OpenClaw heartbeat将检测并发送报告');
}

if (require.main === module) {
  triggerSend();
}

module.exports = triggerSend;
