const validationService = require('../services/validation');
const logger = require('../utils/logger');

/**
 * 验证中间件 - 验证生成的问题
 */
async function validateQuestionsMiddleware(req, res, next) {
  const { questions = [], projectId } = req.body;
  
  if (!questions || !Array.isArray(questions) || questions.length === 0) {
    return next();
  }

  try {
    const qaPairs = questions.map(q => ({
      question: q.content,
      answer: q.answer || ''
    }));

    // 批量验证问题
    const validationResults = validationService.validateQaBatch(qaPairs, {
      question: {
        minLength: 5,
        maxLength: 150,
        minWords: 3,
        requireQuestionMark: true
      },
      answer: {
        minLength: 0, // 答案可能为空
        maxLength: 2000,
        minWords: 0
      }
    });

    // 将验证结果附加到请求对象
    req.validationResults = {
      type: 'questions',
      results: validationResults
    };

    // 记录验证结果
    logger.info(`问题验证完成: ${validationResults.valid} 有效, ${validationResults.invalid} 无效`);
    
    // 过滤掉无效的问题
    if (validationResults.invalid > 0) {
      const validQuestions = [];
      const invalidIndices = new Set();
      
      // 收集无效问题的索引
      validationResults.details.forEach((detail, index) => {
        if (!detail.isValid) {
          invalidIndices.add(index);
        }
      });
      
      // 过滤出有效的问题
      req.body.questions = questions.filter((_, index) => !invalidIndices.has(index));
      
      logger.warn(`过滤掉 ${invalidIndices.size} 个无效问题`);
    }

    next();
  } catch (error) {
    logger.error('验证问题时出错:', error);
    next(error);
  }
}

/**
 * 验证中间件 - 验证生成的答案
 */
async function validateAnswersMiddleware(req, res, next) {
  const { answers = [], questionId } = req.body;
  
  if (!answers || !Array.isArray(answers) || answers.length === 0) {
    return next();
  }

  try {
    // 获取问题文本
    // 注意: 这里需要根据实际情况从数据库获取问题
    const question = req.question || { content: '相关问题' };
    
    const qaPairs = answers.map(a => ({
      question: question.content,
      answer: a.content || ''
    }));

    // 批量验证答案
    const validationResults = validationService.validateQaBatch(qaPairs, {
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
    });

    // 将验证结果附加到请求对象
    req.validationResults = {
      type: 'answers',
      results: validationResults
    };

    // 记录验证结果
    logger.info(`答案验证完成: ${validationResults.valid} 有效, ${validationResults.invalid} 无效`);
    
    // 过滤掉无效的答案
    if (validationResults.invalid > 0) {
      const validAnswers = [];
      const invalidIndices = new Set();
      
      // 收集无效答案的索引
      validationResults.details.forEach((detail, index) => {
        if (!detail.isValid) {
          invalidIndices.add(index);
        }
      });
      
      // 过滤出有效的答案
      req.body.answers = answers.filter((_, index) => !invalidIndices.has(index));
      
      logger.warn(`过滤掉 ${invalidIndices.size} 个无效答案`);
    }

    next();
  } catch (error) {
    logger.error('验证答案时出错:', error);
    next(error);
  }
}

/**
 * 验证中间件 - 生成验证报告
 */
function generateValidationReport(req, res, next) {
  // 如果没有验证结果，直接继续
  if (!req.validationResults) {
    return next();
  }

  const { type, results } = req.validationResults;
  
  try {
    // 生成质量报告
    const report = validationService.generateQualityReport(results);
    
    // 将报告附加到响应中
    res.set('X-Validation-Report', encodeURIComponent(report));
    
    // 如果是API响应，可以将报告添加到响应体中
    if (req.accepts('json')) {
      if (!res.locals.data) {
        res.locals.data = {};
      }
      res.locals.data.validationReport = report;
    }
    
    next();
  } catch (error) {
    logger.error('生成验证报告时出错:', error);
    next(); // 验证报告生成失败不应中断请求
  }
}

module.exports = {
  validateQuestionsMiddleware,
  validateAnswersMiddleware,
  generateValidationReport
};
