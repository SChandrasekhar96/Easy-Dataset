const { PrismaClient } = require('@prisma/client');
const logger = require('../../utils/logger');
const { v4: uuidv4 } = require('uuid');

const prisma = new PrismaClient();

class FeedbackService {
  constructor() {
    this.logger = logger.child({ module: 'FeedbackService' });
  }

  /**
   * 提交反馈
   * @param {Object} params - 反馈参数
   * @param {string} params.userId - 用户ID
   * @param {string} params.projectId - 项目ID
   * @param {string} params.type - 反馈类型 (QUESTION, ANSWER, DATASET)
   * @param {string} params.referenceId - 关联的ID (问题/答案/数据集ID)
   * @param {string} [params.content] - 反馈内容
   * @param {number} [params.rating] - 评分 (1-5)
   * @param {Object} [params.metadata] - 元数据
   * @returns {Promise<Object>} 创建的反馈
   */
  async submitFeedback({
    userId,
    projectId,
    type,
    referenceId,
    content,
    rating,
    metadata = {}
  }) {
    try {
      // 验证必填字段
      if (!userId || !projectId || !type || !referenceId) {
        throw new Error('缺少必填字段: userId, projectId, type, referenceId');
      }

      // 验证评分范围
      if (rating && (rating < 1 || rating > 5)) {
        throw new Error('评分必须在1-5之间');
      }

      // 自动计算情感 (简单实现)
      let sentiment = null;
      if (content) {
        sentiment = this.analyzeSentiment(content);
      } else if (rating) {
        sentiment = rating >= 4 ? 'POSITIVE' : rating <= 2 ? 'NEGATIVE' : 'NEUTRAL';
      }

      // 创建反馈
      const feedback = await prisma.feedback.create({
        data: {
          id: uuidv4(),
          userId,
          projectId,
          type,
          referenceId,
          content,
          rating,
          sentiment,
          metadata: metadata || {}
        }
      });

      this.logger.info(`用户 ${userId} 提交了反馈`, { 
        feedbackId: feedback.id,
        type,
        referenceId 
      });

      return feedback;
    } catch (error) {
      this.logger.error('提交反馈时出错:', error);
      throw error;
    }
  }

  /**
   * 获取项目的反馈
   * @param {string} projectId - 项目ID
   * @param {Object} options - 查询选项
   * @returns {Promise<Array>} 反馈列表
   */
  async getProjectFeedback(projectId, options = {}) {
    try {
      const { 
        type, 
        referenceId, 
        limit = 50, 
        offset = 0,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = options;

      const where = { projectId };
      
      if (type) where.type = type;
      if (referenceId) where.referenceId = referenceId;

      const [items, total] = await Promise.all([
        prisma.feedback.findMany({
          where,
          skip: offset,
          take: limit,
          orderBy: { [sortBy]: sortOrder.toLowerCase() },
          include: {
            user: {
              select: { id: true, name: true, email: true }
            }
          }
        }),
        prisma.feedback.count({ where })
      ]);

      return {
        items,
        total,
        hasMore: offset + items.length < total
      };
    } catch (error) {
      this.logger.error('获取项目反馈时出错:', error);
      throw error;
    }
  }

  /**
   * 获取反馈统计信息
   * @param {string} projectId - 项目ID
   * @param {string} [type] - 反馈类型
   * @returns {Promise<Object>} 统计信息
   */
  async getFeedbackStats(projectId, type) {
    try {
      const where = { projectId };
      if (type) where.type = type;

      const [
        total,
        withRating,
        averageRating,
        sentimentCounts,
        byType
      ] = await Promise.all([
        // 总反馈数
        prisma.feedback.count({ where }),
        
        // 有评分的反馈数
        prisma.feedback.count({
          where: { ...where, NOT: { rating: null } }
        }),
        
        // 平均评分
        prisma.feedback.aggregate({
          where: { ...where, NOT: { rating: null } },
          _avg: { rating: true }
        }),
        
        // 情感分布
        prisma.feedback.groupBy({
          by: ['sentiment'],
          where: { ...where, NOT: { sentiment: null } },
          _count: true
        }),
        
        // 按类型分组
        prisma.feedback.groupBy({
          by: ['type'],
          where,
          _count: true
        })
      ]);

      // 转换情感统计
      const sentimentStats = {};
      sentimentCounts.forEach(item => {
        sentimentStats[item.sentiment.toLowerCase()] = item._count;
      });

      // 转换类型统计
      const typeStats = {};
      byType.forEach(item => {
        typeStats[item.type.toLowerCase()] = item._count;
      });

      return {
        total,
        withRating: {
          count: withRating,
          percentage: total > 0 ? Math.round((withRating / total) * 100) : 0
        },
        averageRating: averageRating._avg.rating || 0,
        sentiment: sentimentStats,
        byType: typeStats
      };
    } catch (error) {
      this.logger.error('获取反馈统计信息时出错:', error);
      throw error;
    }
  }

  /**
   * 分析文本情感 (简单实现)
   * @private
   * @param {string} text - 要分析的文本
   * @returns {string} 情感 (POSITIVE, NEUTRAL, NEGATIVE)
   */
  analyzeSentiment(text) {
    if (!text) return 'NEUTRAL';
    
    const positiveWords = ['好', '优秀', '很棒', '完美', '喜欢', '满意', '有用', '清晰', '准确', '有帮助'];
    const negativeWords = ['差', '糟糕', '错误', '不喜欢', '不满意', '模糊', '不准确', '没用', '问题'];
    
    const words = text.toLowerCase().split(/\s+/);
    let score = 0;
    
    words.forEach(word => {
      if (positiveWords.some(p => word.includes(p))) score++;
      if (negativeWords.some(n => word.includes(n))) score--;
    });
    
    if (score > 0) return 'POSITIVE';
    if (score < 0) return 'NEGATIVE';
    return 'NEUTRAL';
  }
}

module.exports = new FeedbackService();
