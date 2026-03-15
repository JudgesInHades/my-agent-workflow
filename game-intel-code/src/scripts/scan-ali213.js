/**
 * 游侠开测表实时扫描脚本
 * 
 * 使用方式：
 * 1. 在OpenClaw环境中运行
 * 2. 通过browser工具获取快照
 * 3. 解析快照数据
 * 
 * 示例调用：
 * ```javascript
 * const { scanAli213Realtime } = require('./scripts/scan-ali213');
 * const result = await scanAli213Realtime();
 * ```
 */

const Ali213Source = require('../sources/ali213-source');

/**
 * 实时扫描游侠开测表
 * 需要在OpenClaw环境中运行，通过browser工具获取数据
 * 
 * @param {Object} browserSnapshot - 可选，预获取的browser快照
 * @returns {Promise<Object>} 扫描结果
 */
async function scanAli213Realtime(browserSnapshot = null) {
  const source = new Ali213Source();
  
  // 如果没有提供快照，返回提示信息
  if (!browserSnapshot) {
    console.log('========================================');
    console.log('游侠开测表实时扫描');
    console.log('========================================');
    console.log('');
    console.log('请在OpenClaw环境中执行以下步骤：');
    console.log('');
    console.log('1. 使用browser工具打开游侠开测表：');
    console.log('   browser(action="open", url="https://m.ali213.net/kaice/", profile="openclaw")');
    console.log('');
    console.log('2. 获取页面快照：');
    console.log('   browser(action="snapshot", targetId="<targetId>")');
    console.log('');
    console.log('3. 将快照传递给数据源：');
    console.log('   const result = await source.scan({ snapshot: snapshotData });');
    console.log('');
    console.log('========================================');
    
    // 返回默认数据
    return await source.scan();
  }
  
  // 使用提供的快照进行扫描
  return await source.scan({ snapshot: browserSnapshot });
}

/**
 * 解析游侠开测表快照的辅助函数
 * 用于在OpenClaw环境中直接解析browser快照
 * 
 * @param {Object} snapshot - browser工具返回的快照对象
 * @returns {Array} 解析出的游戏列表
 */
function parseAli213Snapshot(snapshot) {
  const source = new Ali213Source();
  return source.parseSnapshot(snapshot);
}

/**
 * 生成OpenClaw调用指令
 * 用于在OpenClaw环境中自动执行扫描
 */
function getOpenClawInstructions() {
  return {
    step1: {
      description: '打开游侠开测表页面',
      tool: 'browser',
      params: {
        action: 'open',
        url: 'https://m.ali213.net/kaice/',
        profile: 'openclaw'
      }
    },
    step2: {
      description: '获取页面快照',
      tool: 'browser',
      params: {
        action: 'snapshot',
        targetId: '<从step1返回的targetId>'
      }
    },
    step3: {
      description: '解析快照数据',
      tool: 'exec',
      params: {
        command: 'node -e "const Ali213Source = require(\'./src/sources/ali213-source\'); const source = new Ali213Source(); const games = source.parseSnapshot(<快照数据>); console.log(JSON.stringify(games, null, 2));"'
      }
    }
  };
}

module.exports = {
  scanAli213Realtime,
  parseAli213Snapshot,
  getOpenClawInstructions
};
