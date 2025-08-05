const similarity = require('../utils/similarity');
const logger = require('../utils/logger');
const db = require('../db');

class DuplicateDetectionService {
  constructor() {
    this.logger = logger.child({ module: 'DuplicateDetectionService' });
    this.defaultThreshold = 0.7; // 默认相似度阈值
  }

  /**
   * 检查新问题是否与现有问题重复
   * @param {string} question - 新问题
   * @param {string} projectId - 项目ID
   * @param {Object} options - 配置选项
   * @returns {Promise<Array>} 相似问题数组
   */
  async checkDuplicateQuestion(question, projectId, options = {}) {
    try {
      const { threshold = this.defaultThreshold, limit = 5 } = options;
      
      // 从数据库获取项目中的现有问题
      const existingQuestions = await db.questions.findMany({
        where: { projectId },
        select: { id: true, content: true }
      });
      
      if (!existingQuestions || existingQuestions.length === 0) {
        return [];
      }
      
      // 查找相似问题
      const similarQuestions = similarity.findSimilarQuestions(
        question,
        existingQuestions,
        { threshold, limit }
      );
      
      return similarQuestions;
      
    } catch (error) {
      this.logger.error('检查重复问题时出错:', error);
      throw error;
    }
  }
  
  /**
   * 批量检查问题是否重复
   * @param {Array} questions - 问题数组
   * @param {string} projectId - 项目ID
   * @param {Object} options - 配置选项
   * @returns {Promise<Object>} 包含重复检查结果的对象
   */
  async checkBatchQuestions(questions, projectId, options = {}) {
    try {
      const { threshold = this.defaultThreshold } = options;
      const results = [];
      const duplicateGroups = [];
      const processed = new Set();
      
      // 获取项目中的现有问题
      const existingQuestions = await db.questions.findMany({
        where: { projectId },
        select: { id: true, content: true }
      });
      
      // 合并新问题和现有问题
      const allQuestions = [
        ...existingQuestions,
        ...questions.map((q, index) => ({
          id: `new-${index}`,
          content: q.content || q
        }))
      ];
      
      // 查找重复问题组
      for (let i = 0; i < allQuestions.length; i++) {
        if (processed.has(i)) continue;
        
        const current = allQuestions[i];
        const group = [current];
        
        // 与后续问题比较
        for (let j = i + 1; j < allQuestions.length; j++) {
          if (processed.has(j)) continue;
          
          const similarityScore = similarity.calculateSimilarity(
            current.content,
            allQuestions[j].content
          ).combined;
          
          if (similarityScore >= threshold) {
            group.push({
              ...allQuestions[j],
              similarity: similarityScore
            });
            processed.add(j);
          }
        }
        
        // 如果有重复，则添加到结果中
        if (group.length > 1) {
          duplicateGroups.push({
            representative: group[0],
            count: group.length,
            questions: group,
            averageSimilarity: parseFloat((group.reduce((sum, q) => sum + (q.similarity || 1), 0) / group.length).toFixed(4))
          });
        }
        
        processed.add(i);
      }
      
      // 为每个问题生成结果
      questions.forEach((q, index) => {
        const content = q.content || q;
        const isNew = index >= existingQuestions.length;
        const duplicates = [];
        
        // 查找包含当前问题的重复组
        duplicateGroups.forEach(group => {
          const match = group.questions.find(item => 
            item.id === `new-${index}` || item.content === content
          );
          
          if (match) {
            // 排除自身
            const others = group.questions.filter(item => 
              item.id !== `new-${index}` && item.content !== content
            );
            
            if (others.length > 0) {
              duplicates.push({
                groupId: group.representative.id,
                questions: others,
                averageSimilarity: group.averageSimilarity
              });
            }
          }
        });
        
        results.push({
          id: `new-${index}`,
          content,
          isNew,
          hasDuplicates: duplicates.length > 0,
          duplicates,
          status: duplicates.length > 0 ? 'duplicate' : 'unique'
        });
      });
      
      return {
        total: questions.length,
        unique: results.filter(r => !r.hasDuplicates).length,
        duplicates: results.filter(r => r.hasDuplicates).length,
        duplicateGroups: duplicateGroups.map(g => ({
          id: g.representative.id,
          count: g.count,
          representative: g.representative.content,
          averageSimilarity: g.averageSimilarity
        })),
        results
      };
      
    } catch (error) {
      this.logger.error('批量检查问题时出错:', error);
      throw error;
    }
  }
  
  /**
   * 检查答案是否与现有答案重复
   * @param {string} answer - 新答案
   * @param {string} questionId - 问题ID
   * @param {Object} options - 配置选项
   * @returns {Promise<Array>} 相似答案数组
   */
  async checkDuplicateAnswer(answer, questionId, options = {}) {
    try {
      const { threshold = this.defaultThreshold, limit = 3 } = options;
      
      // 获取问题的现有答案
      const existingAnswers = await db.answers.findMany({
        where: { questionId },
        select: { id: true, content: true }
      });
      
      if (!existingAnswers || existingAnswers.length === 0) {
        return [];
      }
      
      // 查找相似答案
      const similarAnswers = [];
      
      for (const ans of existingAnswers) {
        const similarityScore = similarity.calculateSimilarity(answer, ans.content).combined;
        
        if (similarityScore >= threshold) {
          similarAnswers.push({
            id: ans.id,
            content: ans.content,
            similarity: similarityScore
          });
        }
      }
      
      // 按相似度降序排序并限制结果数量
      return similarAnswers
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);
      
    } catch (error) {
      this.logger.error('检查重复答案时出错:', error);
      throw error;
    }
  }
  
  /**
   * 在项目中查找所有重复问题组
   * @param {string} projectId - 项目ID
   * @param {Object} options - 配置选项
   * @returns {Promise<Array>} 重复问题组数组
   */
  async findProjectDuplicates(projectId, options = {}) {
    try {
      const { threshold = this.defaultThreshold } = options;
      
      // 获取项目中的所有问题
      const questions = await db.questions.findMany({
        where: { projectId },
        select: { id: true, content: true }
      });
      
      if (!questions || questions.length < 2) {
        return [];
      }
      
      // 查找重复问题组
      const duplicateGroups = [];
      const processed = new Set();
      
      for (let i = 0; i < questions.length; i++) {
        if (processed.has(i)) continue;
        
        const current = questions[i];
        const group = [current];
        
        // 与后续问题比较
        for (let j = i + 1; j < questions.length; j++) {
          if (processed.has(j)) continue;
          
          const similarityScore = similarity.calculateSimilarity(
            current.content,
            questions[j].content
          ).combined;
          
          if (similarityScore >= threshold) {
            group.push({
              ...questions[j],
              similarity: similarityScore
            });
            processed.add(j);
          }
        }
        
        // 如果有重复，则添加到结果中
        if (group.length > 1) {
          duplicateGroups.push({
            representative: group[0],
            count: group.length,
            questions: group,
            averageSimilarity: parseFloat((group.reduce((sum, q) => sum + (q.similarity || 1), 0) / group.length).toFixed(4))
          });
        }
        
        processed.add(i);
      }
      
      // 按组大小降序排序
      return duplicateGroups.sort((a, b) => b.count - a.count);
      
    } catch (error) {
      this.logger.error('查找项目重复问题时出错:', error);
      throw error;
    }
  }
  
  /**
   * 获取项目的重复问题报告
   * @param {string} projectId - 项目ID
   * @param {Object} options - 配置选项
   * @returns {Promise<string>} 格式化报告
   */
  async generateDuplicateReport(projectId, options = {}) {
    try {
      const { threshold = this.defaultThreshold } = options;
      
      // 获取重复问题组
      const duplicateGroups = await this.findProjectDuplicates(projectId, { threshold });
      
      if (duplicateGroups.length === 0) {
        return '未检测到重复问题。';
      }
      
      // 生成报告
      let report = `# 重复问题检测报告\n`;
      report += `- 项目ID: ${projectId}\n`;
      report += `- 检测时间: ${new Date().toLocaleString()}\n`;
      report += `- 相似度阈值: ${threshold * 100}%\n`;
      report += `- 检测到 ${duplicateGroups.length} 组重复问题\n\n`;
      
      // 添加每个重复问题组的详细信息
      duplicateGroups.forEach((group, index) => {
        report += `## 重复问题组 #${index + 1}\n`;
        report += `- 代表问题: "${group.representative.content}"\n`;
        report += `- 问题数量: ${group.count}\n`;
        report += `- 平均相似度: ${(group.averageSimilarity * 100).toFixed(1)}%\n\n`;
        
        // 添加相似问题列表
        report += `### 相似问题:\n`;
        group.questions.forEach((q, i) => {
          const similarity = q.id === group.representative.id 
            ? '代表问题' 
            : `${(q.similarity * 100).toFixed(1)}% 相似度`;
            
          report += `${i + 1}. "${q.content}" (${similarity})\n`;
        });
        
        report += '\n';
      });
      
      // 添加摘要统计
      const totalDuplicates = duplicateGroups.reduce((sum, group) => sum + group.count - 1, 0);
      const avgSimilarity = duplicateGroups.length > 0
        ? duplicateGroups.reduce((sum, group) => sum + group.averageSimilarity, 0) / duplicateGroups.length
        : 0;
      
      report += '## 摘要统计\n';
      report += `- 总重复问题组数: ${duplicateGroups.length}\n`;
      report += `- 总重复问题数: ${totalDuplicates}\n`;
      report += `- 平均相似度: ${(avgSimilarity * 100).toFixed(1)}%\n\n`;
      
      // 添加建议
      report += '## 建议\n';
      report += '1. 检查并合并高度相似的问题\n';
      report += '2. 重新表述或删除完全重复的问题\n';
      report += '3. 考虑使用更具体的问题来避免模糊匹配\n';
      
      return report;
      
    } catch (error) {
      this.logger.error('生成重复问题报告时出错:', error);
      throw error;
    }
  }
}

module.exports = new DuplicateDetectionService();
