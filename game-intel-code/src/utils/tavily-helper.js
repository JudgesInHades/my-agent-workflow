/**
 * Tavily API 辅助模块
 * 用于绕过WAF获取网页内容
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

class TavilyHelper {
  constructor(config = {}) {
    this.apiKey = config.apiKey || this.loadApiKeyFromConfig();
    this.skillPath = path.join(__dirname, '../../skills/tavily-search-pro');
  }

  /**
   * 从配置文件加载API Key
   */
  loadApiKeyFromConfig() {
    try {
      const configPath = path.join(__dirname, '../../config/api-keys.json');
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        return config.tavily?.apiKey;
      }
    } catch (error) {
      console.warn('[TavilyHelper] 无法加载配置文件:', error.message);
    }
    return null;
  }

  /**
   * 搜索（返回搜索结果列表）
   */
  async search(query, options = {}) {
    if (!this.apiKey) {
      throw new Error('Tavily API Key未配置');
    }
    
    const args = [
      'search',
      `"${query}"`,
      '-n', String(options.maxResults || 5),
      '--depth', options.depth || 'basic'
    ];
    
    if (options.includeDomains) {
      args.push('--include-domains', options.includeDomains);
    }
    
    if (options.country) {
      args.push('--country', options.country);
    }
    
    const command = `cd ${this.skillPath} && TAVILY_API_KEY="${this.apiKey}" python3 lib/tavily_search.py ${args.join(' ')} --json 2>&1`;
    
    try {
      const output = execSync(command, { 
        encoding: 'utf-8',
        timeout: 60000,
        maxBuffer: 10 * 1024 * 1024
      });
      
      // 解析JSON输出
      const jsonMatch = output.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const result = JSON.parse(jsonMatch[0]);
        
        // 如果指定了includeDomains且是taptap.cn，优先返回/app/链接
        if (options.includeDomains === 'taptap.cn' && result.results) {
          // 只保留纯/app/{id}格式的链接（排除/app/{id}/strategy等子页面）
          const appResults = result.results.filter(r => 
            r.url.match(/taptap\.cn\/app\/\d+$/) || 
            r.url.match(/taptap\.cn\/app\/\d+\?/)
          );
          if (appResults.length > 0) {
            result.results = appResults;
          }
        }
        
        return result;
      }
      
      return { results: [], error: '无法解析输出' };
      
    } catch (error) {
      console.error('[TavilyHelper] 搜索失败:', error.message);
      return { results: [], error: error.message };
    }
  }

  /**
   * 提取（获取网页内容）
   */
  async extract(url, options = {}) {
    if (!this.apiKey) {
      throw new Error('Tavily API Key未配置');
    }
    
    const args = [
      'extract',
      `"${url}"`,
      '--depth', options.depth || 'advanced'
    ];
    
    const command = `cd ${this.skillPath} && TAVILY_API_KEY="${this.apiKey}" python3 lib/tavily_search.py ${args.join(' ')} 2>&1`;
    
    try {
      const output = execSync(command, { 
        encoding: 'utf-8',
        timeout: 60000,
        maxBuffer: 10 * 1024 * 1024
      });
      
      return {
        url: url,
        raw_content: output
      };
      
    } catch (error) {
      console.error('[TavilyHelper] 提取失败:', error.message);
      return { url: url, raw_content: '', error: error.message };
    }
  }

  /**
   * 搜索并提取（组合操作）
   */
  async searchAndExtract(query, options = {}) {
    // 第一步：搜索
    const searchResult = await this.search(query, options);
    
    if (!searchResult.results || searchResult.results.length === 0) {
      return { searchResult, extractResult: null };
    }
    
    // 第二步：提取第一个结果的详情页
    const firstResult = searchResult.results[0];
    const extractResult = await this.extract(firstResult.url, options);
    
    return {
      searchResult,
      extractResult
    };
  }
}

module.exports = TavilyHelper;
