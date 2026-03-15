#!/usr/bin/env node
/**
 * 定时调度脚本 - 每日游戏情报扫描
 * 用法: node src/scripts/daily-scan.js [--format markdown|detailed|web] [--skip-analysis]
 */

const path = require('path');
const fs = require('fs');

// 设置工作目录
process.chdir(path.join(__dirname, '../..'));

// 导入单例实例
const agent = require('../index');

async function main() {
  const args = process.argv.slice(2);
  const format = args.includes('--format') 
    ? args[args.indexOf('--format') + 1] 
    : 'markdown';
  const skipAnalysis = args.includes('--skip-analysis');
  const outputDir = path.join(__dirname, '../../output');
  
  console.log('========================================');
  console.log('  游戏市场情报每日扫描');
  console.log(`  时间: ${new Date().toISOString()}`);
  console.log(`  格式: ${format}`);
  console.log(`  跳过分析: ${skipAnalysis}`);
  console.log('========================================\n');
  
  try {
    // 确保输出目录存在
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    // 执行扫描
    const result = await agent.executeDailyScan(format, skipAnalysis);
    
    // 如果是异步分析模式，等待分析完成
    let finalResult = result;
    if (result.waitForAnalysis && !skipAnalysis) {
      console.log('\n⏳ 等待分析完成...');
      finalResult = await result.waitForAnalysis();
    }
    
    // 生成输出文件
    const timestamp = new Date().toISOString().split('T')[0];
    const outputFile = path.join(outputDir, `daily-report-${timestamp}.md`);
    
    fs.writeFileSync(outputFile, finalResult.output, 'utf-8');
    
    console.log('\n========================================');
    console.log('  扫描完成');
    console.log(`  游戏数: ${finalResult.games.length}`);
    console.log(`  输出文件: ${outputFile}`);
    console.log('========================================\n');
    
    // 打印简要统计
    if (finalResult.summary) {
      console.log('评级分布:');
      for (const [rating, count] of Object.entries(finalResult.summary.byRating || {})) {
        console.log(`  ${rating}: ${count}款`);
      }
    }
    
    // 返回结果供外部调用
    return finalResult;
    
  } catch (error) {
    console.error('扫描失败:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch(err => {
    console.error('未捕获错误:', err);
    process.exit(1);
  });
}

module.exports = main;
