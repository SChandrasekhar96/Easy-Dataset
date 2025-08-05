const { PrismaClient } = require('@prisma/client');
const natural = require('natural');
const { TfIdf } = natural;
const logger = require('../utils/logger');
const feedbackService = require('./feedback');

const prisma = new PrismaClient();
const tfidf = new TfIdf();

class FeedbackAnalyzer {
  constructor() {
    this.logger = logger.child({ module: 'FeedbackAnalyzer' });
    this.analysisCache = new Map();
    this.cacheTTL = 3600000; // 1 hour cache TTL
  }

  /**
   * 分析项目反馈
   * @param {string} projectId - 项目ID
   * @param {Object} options - 分析选项
   * @returns {Promise<Object>} 分析结果
   */
  async analyzeProjectFeedback(projectId, options = {}) {
    try {
      // 检查缓存
      const cacheKey = `project:${projectId}:${JSON.stringify(options)}`;
      const cached = this.analysisCache.get(cacheKey);
      
      if (cached && (Date.now() - cached.timestamp < this.cacheTTL)) {
        this.logger.debug('从缓存返回分析结果', { projectId });
        return cached.result;
      }

      // 获取反馈数据
      const { items: feedbacks } = await feedbackService.getProjectFeedback(projectId, {
        limit: 1000, // 限制分析数量
        ...options
      });

      if (!feedbacks || feedbacks.length === 0) {
        return { 
          summary: '没有可用的反馈数据',
          insights: [],
          actionItems: []
        };
      }

      // 分析反馈
      const analysis = {
        total: feedbacks.length,
        byType: {},
        byRating: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        bySentiment: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        commonThemes: [],
        issues: [],
        suggestions: []
      };

      // 处理每个反馈
      const allComments = [];
      feedbacks.forEach(feedback => {
        // 按类型统计
        analysis.byType[feedback.type] = (analysis.byType[feedback.type] || 0) + 1;
        
        // 按评分统计
        if (feedback.rating) {
          analysis.byRating[feedback.rating]++;
        }
        
        // 按情感统计
        if (feedback.sentiment) {
          analysis.bySentiment[feedback.sentiment]++;
        }
        
        // 收集评论进行主题分析
        if (feedback.content) {
          allComments.push(feedback.content);
        }
        
        // 提取问题和建议
        if (feedback.content) {
          const text = feedback.content.toLowerCase();
          if (text.includes('建议') || text.includes('希望') || text.includes('可以')) {
            analysis.suggestions.push({
              content: feedback.content,
              type: feedback.type,
              rating: feedback.rating,
              sentiment: feedback.sentiment
            });
          }
          
          if (text.includes('问题') || text.includes('错误') || text.includes('bug')) {
            analysis.issues.push({
              content: feedback.content,
              type: feedback.type,
              rating: feedback.rating,
              sentiment: feedback.sentiment
            });
          }
        }
      });

      // 分析常见主题
      analysis.commonThemes = await this.analyzeCommonThemes(allComments);
      
      // 生成摘要
      analysis.summary = this.generateSummary(analysis);
      
      // 生成行动项
      analysis.actionItems = this.generateActionItems(analysis);
      
      // 缓存结果
      this.analysisCache.set(cacheKey, {
        timestamp: Date.now(),
        result: analysis
      });
      
      return analysis;
      
    } catch (error) {
      this.logger.error('分析反馈时出错:', error);
      throw error;
    }
  }

  /**
   * 分析常见主题
   * @private
   * @param {Array<string>} comments - 评论数组
   * @returns {Promise<Array>} 常见主题数组
   */
  async analyzeCommonThemes(comments) {
    if (!comments || comments.length === 0) return [];
    
    try {
      // 使用简单的关键词提取
      const keywords = extractKeywords(comments.join(' '));
      // 使用TF-IDF提取关键词
      comments.forEach(comment => {
        if (comment && comment.trim()) {
          tfidf.addDocument(comment);
        }
      });
      
      // 收集关键词和频率
      const termScores = {};
      tfidf.documents.forEach((docTerms, docIndex) => {
        docTerms.forEach(term => {
          if (!termScores[term.term]) {
            termScores[term.term] = {
              term: term.term,
              frequency: 1,
              totalScore: term.tfidf,
              docs: [docIndex]
            };
          } else {
            termScores[term.term].frequency++;
            termScores[term.term].totalScore += term.tfidf;
            termScores[term.term].docs.push(docIndex);
          }
        });
      });
      
      // 转换为数组并排序
      const sortedThemes = Object.values(termScores)
        .filter(t => t.frequency > 1) // 至少出现2次
        .sort((a, b) => b.totalScore - a.totalScore)
        .slice(0, 10) // 取前10个主题
        .map(theme => ({
          term: theme.term,
          frequency: theme.frequency,
          score: theme.totalScore / theme.frequency,
          example: comments[theme.docs[0]].substring(0, 100) + '...'
        }));
      
      return sortedThemes;
      
    } catch (error) {
      this.logger.error('分析主题时出错:', error);
      return [];
    } finally {
      // 重置TF-IDF
      tfidf.documents = [];
    }
  }

  /**
   * 生成反馈摘要
   * @private
   * @param {Object} analysis - 分析结果
   * @returns {string} 摘要文本
   */
  generateSummary(analysis) {
    const { total, byRating, bySentiment } = analysis;
    
    // 计算平均评分
    const totalRatings = Object.entries(byRating).reduce((sum, [rating, count]) => {
      return sum + (parseInt(rating) * count);
    }, 0);
    
    const totalResponses = Object.values(byRating).reduce((sum, count) => sum + count, 0);
    const averageRating = totalResponses > 0 ? (totalRatings / totalResponses).toFixed(1) : 0;
    
    // 计算情感分布
    const positivePct = ((bySentiment.POSITIVE / total) * 100).toFixed(1);
    const negativePct = ((bySentiment.NEGATIVE / total) * 100).toFixed(1);
    
    // 生成摘要
    let summary = `共收集到 ${total} 条反馈。`;
    
    if (totalResponses > 0) {
      summary += ` 平均评分为 ${averageRating}/5。`;
    }
    
    if (bySentiment.POSITIVE > 0 || bySentiment.NEGATIVE > 0) {
      summary += ` 其中，${positivePct}% 的反馈为正面，${negativePct}% 为负面。`;
    }
    
    // 添加问题摘要
    if (analysis.issues.length > 0) {
      summary += ` 用户报告了 ${analysis.issues.length} 个问题。`;
    }
    
    // 添加建议摘要
    if (analysis.suggestions.length > 0) {
      summary += ` 收到了 ${analysis.suggestions.length} 条改进建议。`;
    }
    
    return summary;
  }

  /**
   * 生成行动项
   * @private
   * @param {Object} analysis - 分析结果
   * @returns {Array<Object>} 行动项数组
   */
  generateActionItems(analysis) {
    const actionItems = [];
    const { byRating, bySentiment, issues, suggestions, commonThemes } = analysis;
    
    // 低分反馈
    const lowRatingCount = (byRating[1] || 0) + (byRating[2] || 0);
    if (lowRatingCount > 0) {
      actionItems.push({
        type: 'PRIORITY',
        title: '处理低分反馈',
        description: `有 ${lowRatingCount} 条1-2星的反馈需要关注。`,
        priority: 'high',
        action: 'review_low_ratings',
        count: lowRatingCount
      });
    }
    
    // 负面情绪
    if (bySentiment.NEGATIVE > 0) {
      actionItems.push({
        type: 'PRIORITY',
        title: '解决负面反馈',
        description: `有 ${bySentiment.NEGATIVE} 条负面情绪反馈需要解决。`,
        priority: 'high',
        action: 'review_negative_sentiment',
        count: bySentiment.NEGATIVE
      });
    }
    
    // 常见问题
    if (issues.length > 0) {
      actionItems.push({
        type: 'ISSUE',
        title: '解决报告的问题',
        description: `需要处理 ${issues.length} 个报告的问题。`,
        priority: 'high',
        action: 'review_issues',
        count: issues.length
      });
    }
    
    // 建议
    if (suggestions.length > 0) {
      actionItems.push({
        type: 'IMPROVEMENT',
        title: '评估用户建议',
        description: `有 ${suggestions.length} 条用户建议需要评估。`,
        priority: 'medium',
        action: 'review_suggestions',
        count: suggestions.length
      });
    }
    
    // 常见主题
    if (commonThemes.length > 0) {
      const topThemes = commonThemes.slice(0, 3);
      actionItems.push({
        type: 'ANALYSIS',
        title: '分析常见主题',
        description: `用户反馈中常见主题: ${topThemes.map(t => t.term).join(', ')}`,
        priority: 'low',
        action: 'analyze_themes',
        data: topThemes
      });
    }
    
    return actionItems;
  }
  
  /**
   * 获取反馈趋势
   * @param {string} projectId - 项目ID
   * @param {Object} options - 选项
   * @returns {Promise<Object>} 趋势数据
   */
  async getFeedbackTrends(projectId, options = {}) {
    try {
      const { days = 30 } = options;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      
      // 获取时间序列数据
      const trendData = await prisma.$queryRaw`
        SELECT 
          DATE("createdAt") as date,
          COUNT(*) as total,
          AVG(rating) as avg_rating,
          SUM(CASE WHEN sentiment = 'POSITIVE' THEN 1 ELSE 0 END) as positive,
          SUM(CASE WHEN sentiment = 'NEUTRAL' THEN 1 ELSE 0 END) as neutral,
          SUM(CASE WHEN sentiment = 'NEGATIVE' THEN 1 ELSE 0 END) as negative
        FROM "Feedback"
        WHERE "projectId" = ${projectId}
          AND "createdAt" >= ${startDate}
        GROUP BY DATE("createdAt")
        ORDER BY date ASC
      `;
      
      // 获取按类型的分布
      const typeDistribution = await prisma.feedback.groupBy({
        by: ['type'],
        where: {
          projectId,
          createdAt: { gte: startDate }
        },
        _count: true,
        orderBy: {
          _count: {
            type: 'desc'
          }
        }
      });
      
      return {
        timeline: trendData.map(d => ({
          date: d.date,
          total: Number(d.total),
          avgRating: d.avg_rating ? parseFloat(d.avg_rating) : null,
          positive: Number(d.positive),
          neutral: Number(d.neutral),
          negative: Number(d.negative)
        })),
        typeDistribution: typeDistribution.map(t => ({
          type: t.type,
          count: t._count
        }))
      };
      
    } catch (error) {
      this.logger.error('获取反馈趋势时出错:', error);
      throw error;
    }
  }
  
  /**
   * 获取特定类型反馈的详细分析
   * @param {string} projectId - 项目ID
   * @param {string} type - 反馈类型 (QUESTION, ANSWER, DATASET)
   * @returns {Promise<Object>} 详细分析结果
   */
  async getTypeAnalysis(projectId, type) {
    try {
      // 获取该类型的所有反馈
      const { items: feedbacks } = await feedbackService.getProjectFeedback(projectId, {
        type,
        limit: 1000
      });
      
      if (!feedbacks || feedbacks.length === 0) {
        return {
          type,
          total: 0,
          summary: `没有找到 ${type} 类型的反馈`,
          ratings: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
          sentiment: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
          commonIssues: [],
          suggestions: []
        };
      }
      
      // 分析反馈
      const analysis = {
        type,
        total: feedbacks.length,
        ratings: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        sentiment: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        commonIssues: [],
        suggestions: []
      };
      
      const issues = [];
      const suggestions = [];
      
      feedbacks.forEach(feedback => {
        // 评分分布
        if (feedback.rating) {
          analysis.ratings[feedback.rating]++;
        }
        
        // 情感分布
        if (feedback.sentiment) {
          analysis.sentiment[feedback.sentiment]++;
        }
        
        // 提取问题和建议
        if (feedback.content) {
          const text = feedback.content.toLowerCase();
          if (text.includes('建议') || text.includes('希望') || text.includes('可以')) {
            suggestions.push({
              content: feedback.content,
              rating: feedback.rating,
              sentiment: feedback.sentiment,
              createdAt: feedback.createdAt
            });
          }
          
          if (text.includes('问题') || text.includes('错误') || text.includes('bug')) {
            issues.push({
              content: feedback.content,
              rating: feedback.rating,
              sentiment: feedback.sentiment,
              createdAt: feedback.createdAt
            });
          }
        }
      });
      
      // 分析常见问题
      if (issues.length > 0) {
        const issueTexts = issues.map(i => i.content);
        analysis.commonIssues = await this.analyzeCommonThemes(issueTexts);
      }
      
      // 添加建议
      if (suggestions.length > 0) {
        analysis.suggestions = suggestions
          .sort((a, b) => (b.rating || 0) - (a.rating || 0))
          .slice(0, 10); // 取前10条建议
      }
      
      // 生成摘要
      const avgRating = Object.entries(analysis.ratings).reduce((sum, [rating, count]) => {
        return sum + (parseInt(rating) * count);
      }, 0) / feedbacks.length;
      
      analysis.summary = `共收集到 ${feedbacks.length} 条${this.getTypeLabel(type)}反馈。`;
      
      if (!isNaN(avgRating)) {
        analysis.summary += ` 平均评分为 ${avgRating.toFixed(1)}/5。`;
      }
      
      if (analysis.sentiment.POSITIVE > 0 || analysis.sentiment.NEGATIVE > 0) {
        const positivePct = ((analysis.sentiment.POSITIVE / feedbacks.length) * 100).toFixed(1);
        const negativePct = ((analysis.sentiment.NEGATIVE / feedbacks.length) * 100).toFixed(1);
        analysis.summary += ` 其中，${positivePct}% 的反馈为正面，${negativePct}% 为负面。`;
      }
      
      return analysis;
      
    } catch (error) {
      this.logger.error(`分析 ${type} 类型反馈时出错:`, error);
      throw error;
    }
  }
  
  /**
   * 获取类型标签
   * @private
   * @param {string} type - 反馈类型
   * @returns {string} 类型标签
   */
  getTypeLabel(type) {
    const labels = {
      QUESTION: '问题',
      ANSWER: '答案',
      DATASET: '数据集'
    };
    
    return labels[type] || type.toLowerCase();
  }
  
  /**
   * 清除缓存
   */
  clearCache() {
    this.analysisCache.clear();
    this.logger.info('已清除反馈分析缓存');
  }
}

module.exports = new FeedbackAnalyzer();
