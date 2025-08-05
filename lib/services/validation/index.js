const { validateQaPair } = require('../../utils/validation');
const logger = require('../../utils/logger');

class ValidationService {
  constructor() {
    this.logger = logger.child({ module: 'ValidationService' });
  }

  /**
   * 验证单个QA对
   * @param {Object} qaPair - 包含问题和答案的对象
   * @param {Object} options - 验证选项
   * @returns {Object} 验证结果
   */
  validateQaPair(qaPair, options = {}) {
    try {
      const defaultOptions = {
        question: {
          minLength: 5,
          maxLength: 150,
          minWords: 3,
          requireQuestionMark: true
        },
        answer: {
          minLength: 20,
          maxLength: 2000,
          minWords: 10
        }
      };

      // 合并默认选项和用户提供的选项
      const mergedOptions = {
        question: { ...defaultOptions.question, ...(options.question || {}) },
        answer: { ...defaultOptions.answer, ...(options.answer || {}) }
      };

      return validateQaPair(qaPair, mergedOptions);
    } catch (error) {
      this.logger.error('验证QA对时出错:', error);
      return {
        isValid: false,
        score: 0,
        error: error.message,
        issues: [`验证过程中出错: ${error.message}`],
        warnings: []
      };
    }
  }

  /**
   * 批量验证QA对
   * @param {Array} qaPairs - QA对数组
   * @param {Object} options - 验证选项
   * @returns {Object} 批量验证结果
   */
  validateQaBatch(qaPairs, options = {}) {
    const results = {
      total: qaPairs.length,
      valid: 0,
      invalid: 0,
      averageScore: 0,
      details: [],
      issues: [],
      warnings: []
    };

    let totalScore = 0;

    qaPairs.forEach((qaPair, index) => {
      const validation = this.validateQaPair(qaPair, options);
      
      if (validation.isValid) {
        results.valid++;
      } else {
        results.invalid++;
      }

      totalScore += validation.score;
      
      // 收集问题和警告
      if (validation.issues && validation.issues.length > 0) {
        results.issues.push({
          index,
          question: qaPair.question,
          issues: validation.issues
        });
      }
      
      if (validation.warnings && validation.warnings.length > 0) {
        results.warnings.push({
          index,
          question: qaPair.question,
          warnings: validation.warnings
        });
      }

      // 保存详细结果
      results.details.push({
        index,
        question: qaPair.question,
        isValid: validation.isValid,
        score: validation.score,
        issues: validation.issues || [],
        warnings: validation.warnings || []
      });
    });

    // 计算平均分
    results.averageScore = qaPairs.length > 0 
      ? parseFloat((totalScore / qaPairs.length).toFixed(2))
      : 0;

    return results;
  }

  /**
   * 生成QA对的质量报告
   * @param {Object} batchResults - 批量验证结果
   * @returns {string} 格式化报告
   */
  generateQualityReport(batchResults) {
    const { total, valid, invalid, averageScore, issues, warnings } = batchResults;
    
    let report = `# QA对质量报告\n`;
    report += `- 总数: ${total}\n`;
    report += `- 有效: ${valid} (${((valid / total) * 100).toFixed(1)}%)\n`;
    report += `- 无效: ${invalid} (${((invalid / total) * 100).toFixed(1)}%)\n`;
    report += `- 平均质量分: ${averageScore.toFixed(1)}/10\n\n`;

    // 添加问题摘要
    if (issues.length > 0) {
      report += `## 发现的问题 (${issues.length}个)\n`;
      issues.slice(0, 10).forEach((item, i) => {
        report += `${i + 1}. 问题: "${item.question.substring(0, 50)}${item.question.length > 50 ? '...' : ''}"\n`;
        item.issues.forEach((issue, j) => {
          report += `   - ${issue}\n`;
        });
      });
      if (issues.length > 10) {
        report += `   - ...以及 ${issues.length - 10} 更多问题\n`;
      }
      report += '\n';
    }

    // 添加警告摘要
    if (warnings.length > 0) {
      report += `## 警告 (${warnings.length}个)\n`;
      warnings.slice(0, 10).forEach((item, i) => {
        report += `${i + 1}. 问题: "${item.question.substring(0, 50)}${item.question.length > 50 ? '...' : ''}"\n`;
        item.warnings.forEach((warning, j) => {
          report += `   - ${warning}\n`;
        });
      });
      if (warnings.length > 10) {
        report += `   - ...以及 ${warnings.length - 10} 更多警告\n`;
      }
    }

    // 添加质量建议
    report += '\n## 质量改进建议\n';
    if (averageScore < 4) {
      report += '- 整体质量较低，建议重新设计问题和答案生成策略\n';
    } else if (averageScore < 7) {
      report += '- 质量中等，有改进空间，请查看问题和警告以获取改进建议\n';
    } else {
      report += '- 整体质量良好，继续保持！\n';
    }

    if (issues.length > 0) {
      report += `- 修复 ${issues.length} 个问题可以显著提高质量\n`;
    }
    if (warnings.length > 0) {
      report += `- 处理 ${warnings.length} 个警告可以进一步提升质量\n`;
    }

    return report;
  }
}

module.exports = new ValidationService();
