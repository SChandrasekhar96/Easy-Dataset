const { distance } = require('fastest-levenshtein');
const natural = require('natural');
const { WordTokenizer } = natural;
const tokenizer = new WordTokenizer();

/**
 * 验证问题的基本质量
 * @param {string} question - 要验证的问题
 * @param {Object} options - 验证选项
 * @returns {Object} 验证结果和分数
 */
function validateQuestion(question, options = {}) {
  const {
    minLength = 5,
    maxLength = 150,
    minWords = 3,
    requireQuestionMark = true,
    language = 'chinese'
  } = options;

  const result = {
    isValid: true,
    score: 10, // 基础分10分
    issues: [],
    warnings: []
  };

  // 检查问题长度
  if (question.length < minLength) {
    result.isValid = false;
    result.score -= 3;
    result.issues.push(`问题过短 (${question.length} 字符，至少需要 ${minLength} 字符)`);
  } else if (question.length > maxLength) {
    result.score -= 1; // 警告但不使问题无效
    result.warnings.push(`问题较长 (${question.length} 字符，建议不超过 ${maxLength} 字符)`);
  }

  // 检查单词/分词数量
  const tokens = language === 'chinese' 
    ? question.split(/[\s\p{P}]/u).filter(t => t.trim().length > 0)
    : tokenizer.tokenize(question) || [];
    
  if (tokens.length < minWords) {
    result.isValid = false;
    result.score -= 3;
    result.issues.push(`问题过短 (${tokens.length} 个词，至少需要 ${minWords} 个词)`);
  }

  // 检查问号
  if (requireQuestionMark && !question.trim().endsWith('?')) {
    result.score -= 1;
    result.warnings.push('问题应以问号结尾');
  }

  // 检查常见问题模式
  const commonIssues = {
    tooVague: /^(什么是|什么是|请描述|请说明|请解释|请分析|请讨论|请评价|请比较|请总结|请概述|请列举|请说明|请分析|请讨论|请评价|请比较|请总结|请概述|请列举)/i,
    tooBroad: /(如何|怎样|为什么|什么|哪些|哪里|什么时候|谁|哪个)/i
  };

  if (commonIssues.tooVague.test(question)) {
    result.score -= 1;
    result.warnings.push('问题可能过于宽泛，考虑更具体');
  }

  // 规范化分数在0-10之间
  result.score = Math.max(0, Math.min(10, result.score));
  
  return result;
}

/**
 * 验证答案的基本质量
 * @param {string} answer - 要验证的答案
 * @param {Object} options - 验证选项
 * @returns {Object} 验证结果和分数
 */
function validateAnswer(answer, options = {}) {
  const {
    minLength = 20,
    maxLength = 2000,
    minWords = 10,
    language = 'chinese'
  } = options;

  const result = {
    isValid: true,
    score: 10, // 基础分10分
    issues: [],
    warnings: []
  };

  // 检查答案长度
  if (answer.length < minLength) {
    result.isValid = false;
    result.score -= 3;
    result.issues.push(`答案过短 (${answer.length} 字符，至少需要 ${minLength} 字符)`);
  } else if (answer.length > maxLength) {
    result.score -= 1; // 警告但不使答案无效
    result.warnings.push(`答案较长 (${answer.length} 字符，建议不超过 ${maxLength} 字符)`);
  }

  // 检查单词/分词数量
  const tokens = language === 'chinese' 
    ? answer.split(/[\s\p{P}]/u).filter(t => t.trim().length > 0)
    : tokenizer.tokenize(answer) || [];
    
  if (tokens.length < minWords) {
    result.isValid = false;
    result.score -= 3;
    result.issues.push(`答案过短 (${tokens.length} 个词，至少需要 ${minWords} 个词)`);
  }

  // 检查常见问题
  const commonIssues = {
    tooVague: /(可能|也许|大概|或许|一般来说|通常|基本上|某种程度上)/g,
    unclearReference: /(这个|那个|这些|那些|它|他们|她们|它们|其)([^。，；！？,.!?;:])/g,
    copiedPhrases: /(根据|参考|依据|来自|摘自|引自|来源于|出自)([^。，；！？,.!?;:]{2,20})(?:[.,;:!?]|$)/g
  };

  // 检查模糊表述
  const vagueMatches = answer.match(commonIssues.tooVague) || [];
  if (vagueMatches.length > 2) {
    result.score -= 1;
    result.warnings.push(`答案包含多个模糊表述 (${vagueMatches.length}处)`);
  }

  // 检查不明确的指代
  const unclearRefs = answer.match(commonIssues.unclearReference) || [];
  if (unclearRefs.length > 0) {
    result.score -= 1;
    result.warnings.push(`答案包含不明确的指代 (${unclearRefs.length}处)`);
  }

  // 检查可能的抄袭
  const copiedPhrases = answer.match(commonIssues.copiedPhrases) || [];
  if (copiedPhrases.length > 0) {
    result.score -= 1;
    result.warnings.push(`答案可能包含直接引用 (${copiedPhrases.length}处)`);
  }

  // 规范化分数在0-10之间
  result.score = Math.max(0, Math.min(10, Math.round(result.score)));
  
  return result;
}

/**
 * 计算两个文本之间的相似度 (0-1)
 * @param {string} text1 - 第一个文本
 * @param {string} text2 - 第二个文本
 * @returns {number} 相似度分数 (0-1)
 */
function calculateSimilarity(text1, text2) {
  // 简单实现：使用Levenshtein距离
  const maxLength = Math.max(text1.length, text2.length);
  if (maxLength === 0) return 1.0;
  
  const dist = distance(text1, text2);
  return 1 - (dist / maxLength);
}

/**
 * 检查问题-答案对的相关性
 * @param {string} question - 问题
 * @param {string} answer - 答案
 * @returns {Object} 相关性分析结果
 */
function checkQaRelevance(question, answer) {
  const result = {
    score: 0,
    issues: [],
    warnings: []
  };

  // 简单的关键词匹配
  const questionKeywords = extractKeywords(question);
  const answerKeywords = extractKeywords(answer);
  
  // 计算共同关键词
  const commonKeywords = questionKeywords.filter(kw => 
    answerKeywords.some(akw => akw.includes(kw) || kw.includes(akw))
  );

  // 计算相关性分数 (0-10)
  const keywordOverlap = commonKeywords.length / Math.max(1, questionKeywords.length);
  result.score = Math.min(10, Math.round(keywordOverlap * 10));

  // 添加问题/警告
  if (result.score < 3) {
    result.issues.push('问题与答案相关性非常低');
  } else if (result.score < 6) {
    result.warnings.push('问题与答案相关性较低');
  }

  return result;
}

/**
 * 从文本中提取关键词
 * @param {string} text - 输入文本
 * @returns {string[]} 关键词数组
 */
function extractKeywords(text) {
  // 简单实现：提取名词和动词作为关键词
  const words = text.split(/[\s\p{P}]/u).filter(w => w.trim().length > 1);
  
  // 这里可以添加更复杂的关键词提取逻辑，如使用TF-IDF或BM25
  // 目前简单去重并返回
  return [...new Set(words)];
}

/**
 * 验证整个QA对
 * @param {Object} qaPair - 包含问题和答案的对象
 * @param {Object} options - 验证选项
 * @returns {Object} 验证结果
 */
function validateQaPair(qaPair, options = {}) {
  const {
    question: questionOptions = {},
    answer: answerOptions = {}
  } = options;

  const questionValidation = validateQuestion(qaPair.question, questionOptions);
  const answerValidation = validateAnswer(qaPair.answer, answerOptions);
  const relevance = checkQaRelevance(qaPair.question, qaPair.answer);

  // 计算总体分数 (问题40%，答案40%，相关性20%)
  const overallScore = Math.round(
    (questionValidation.score * 0.4) + 
    (answerValidation.score * 0.4) + 
    (relevance.score * 0.2)
  );

  return {
    isValid: questionValidation.isValid && answerValidation.isValid,
    score: overallScore,
    question: questionValidation,
    answer: answerValidation,
    relevance,
    issues: [
      ...questionValidation.issues.map(i => `[问题] ${i}`),
      ...answerValidation.issues.map(i => `[答案] ${i}`),
      ...relevance.issues
    ],
    warnings: [
      ...questionValidation.warnings.map(w => `[问题] ${w}`),
      ...answerValidation.warnings.map(w => `[答案] ${w}`),
      ...relevance.warnings
    ]
  };
}

module.exports = {
  validateQuestion,
  validateAnswer,
  validateQaPair,
  calculateSimilarity,
  checkQaRelevance
};
