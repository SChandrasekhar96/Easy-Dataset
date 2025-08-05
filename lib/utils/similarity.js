const { distance } = require('fastest-levenshtein');
const natural = require('natural');
const { TfIdf, PorterStemmer } = natural;
const tokenizer = new natural.WordTokenizer();
const stopwords = new Set(require('natural/lib/natural/util/stopwords').words);
const logger = require('./logger');

// 初始化TF-IDF实例
const tfidf = new TfIdf();

/**
 * 文本预处理
 * @param {string} text - 输入文本
 * @returns {string} 处理后的文本
 */
function preprocessText(text) {
  if (!text) return '';
  
  // 转换为小写
  let processed = text.toLowerCase();
  
  // 移除标点符号
  processed = processed.replace(/[\p{P}\p{S}]/gu, ' ');
  
  // 分词
  const tokens = tokenizer.tokenize(processed) || [];
  
  // 移除停用词和数字，并进行词干提取
  const filteredTokens = tokens
    .filter(token => !stopwords.has(token) && isNaN(Number(token)))
    .map(token => PorterStemmer.stem(token));
  
  return filteredTokens.join(' ');
}

/**
 * 计算文本之间的余弦相似度
 * @param {string} text1 - 第一个文本
 * @param {string} text2 - 第二个文本
 * @returns {number} 相似度分数 (0-1)
 */
function cosineSimilarity(text1, text2) {
  if (!text1 || !text2) return 0;
  
  // 预处理文本
  const processed1 = preprocessText(text1);
  const processed2 = preprocessText(text2);
  
  // 如果任一处理后的文本为空，返回0
  if (!processed1 || !processed2) return 0;
  
  // 创建文档向量
  const vectors = {};
  const allWords = new Set([...processed1.split(' '), ...processed2.split(' ')]);
  
  // 计算词频
  const getWordFrequency = (text) => {
    const freq = {};
    const words = text.split(' ');
    words.forEach(word => {
      if (word) {
        freq[word] = (freq[word] || 0) + 1;
      }
    });
    return freq;
  };
  
  const freq1 = getWordFrequency(processed1);
  const freq2 = getWordFrequency(processed2);
  
  // 计算点积和模长
  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;
  
  allWords.forEach(word => {
    const v1 = freq1[word] || 0;
    const v2 = freq2[word] || 0;
    
    dotProduct += v1 * v2;
    norm1 += v1 * v1;
    norm2 += v2 * v2;
  });
  
  // 计算余弦相似度
  const similarity = norm1 > 0 && norm2 > 0 
    ? dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2))
    : 0;
    
  return parseFloat(similarity.toFixed(4));
}

/**
 * 计算文本之间的Jaccard相似度
 * @param {string} text1 - 第一个文本
 * @param {string} text2 - 第二个文本
 * @returns {number} Jaccard相似度 (0-1)
 */
function jaccardSimilarity(text1, text2) {
  if (!text1 || !text2) return 0;
  
  // 预处理文本并转换为词集合
  const set1 = new Set(preprocessText(text1).split(' ').filter(Boolean));
  const set2 = new Set(preprocessText(text2).split(' ').filter(Boolean));
  
  // 计算交集和并集
  const intersection = new Set([...set1].filter(x => set2.has(x)));
  const union = new Set([...set1, ...set2]);
  
  // 计算Jaccard相似度
  return union.size > 0 ? intersection.size / union.size : 0;
}

/**
 * 计算文本之间的编辑距离相似度
 * @param {string} text1 - 第一个文本
 * @param {string} text2 - 第二个文本
 * @returns {number} 相似度分数 (0-1)
 */
function editDistanceSimilarity(text1, text2) {
  if (!text1 || !text2) return 0;
  
  // 预处理文本
  const processed1 = preprocessText(text1);
  const processed2 = preprocessText(text2);
  
  // 如果任一处理后的文本为空，返回0
  if (!processed1 || !processed2) return 0;
  
  // 计算编辑距离
  const maxLength = Math.max(processed1.length, processed2.length);
  if (maxLength === 0) return 1;
  
  const dist = distance(processed1, processed2);
  return 1 - (dist / maxLength);
}

/**
 * 计算文本之间的综合相似度
 * @param {string} text1 - 第一个文本
 * @param {string} text2 - 第二个文本
 * @returns {Object} 包含各种相似度指标的对象
 */
function calculateSimilarity(text1, text2) {
  const cosine = cosineSimilarity(text1, text2);
  const jaccard = jaccardSimilarity(text1, text2);
  const edit = editDistanceSimilarity(text1, text2);
  
  // 计算加权平均相似度
  // 权重可以根据实际需求调整
  const combined = (cosine * 0.5) + (jaccard * 0.3) + (edit * 0.2);
  
  return {
    cosine,
    jaccard,
    edit,
    combined: parseFloat(combined.toFixed(4)),
    isDuplicate: combined > 0.7 // 阈值可以根据需求调整
  };
}

/**
 * 在问题集中查找相似问题
 * @param {string} question - 目标问题
 * @param {Array} questions - 问题数组
 * @param {Object} options - 配置选项
 * @returns {Array} 相似问题数组，按相似度降序排列
 */
function findSimilarQuestions(question, questions, options = {}) {
  const {
    threshold = 0.7, // 相似度阈值
    limit = 5,       // 返回的最大结果数
    fields = {       // 要返回的字段
      id: true,
      content: true,
      similarity: true
    }
  } = options;
  
  try {
    const similarities = [];
    
    // 计算与每个问题的相似度
    questions.forEach((q, index) => {
      // 跳过自身比较
      if (q.content === question) return;
      
      const similarity = calculateSimilarity(question, q.content);
      
      if (similarity.combined >= threshold) {
        const result = {};
        
        // 只包含请求的字段
        if (fields.id !== undefined) result.id = q.id;
        if (fields.content !== undefined) result.content = q.content;
        if (fields.similarity !== undefined) result.similarity = similarity;
        
        // 包含其他字段
        Object.keys(q).forEach(key => {
          if (fields[key] === true) {
            result[key] = q[key];
          }
        });
        
        similarities.push({
          ...result,
          _similarity: similarity.combined // 用于排序
        });
      }
    });
    
    // 按相似度降序排序并限制结果数量
    return similarities
      .sort((a, b) => b._similarity - a._similarity)
      .slice(0, limit)
      .map(({ _similarity, ...rest }) => rest); // 移除内部使用的_similarity字段
      
  } catch (error) {
    logger.error('查找相似问题时出错:', error);
    return [];
  }
}

/**
 * 在问题集中查找重复问题
 * @param {Array} questions - 问题数组
 * @param {Object} options - 配置选项
 * @returns {Array} 重复问题组数组
 */
function findDuplicateQuestions(questions, options = {}) {
  const {
    threshold = 0.7, // 相似度阈值
    minGroupSize = 2 // 最小分组大小
  } = options;
  
  try {
    const processed = [];
    const duplicates = [];
    
    // 对每个问题查找相似问题
    questions.forEach((q1, i) => {
      // 如果已经处理过，则跳过
      if (processed.includes(i)) return;
      
      const similarIndices = [i]; // 包含自身的索引
      
      // 与后续问题比较
      for (let j = i + 1; j < questions.length; j++) {
        // 如果已经处理过，则跳过
        if (processed.includes(j)) continue;
        
        const similarity = calculateSimilarity(q1.content, questions[j].content);
        
        if (similarity.combined >= threshold) {
          similarIndices.push(j);
          processed.push(j);
        }
      }
      
      // 如果有足够多的相似问题，则添加到结果中
      if (similarIndices.length >= minGroupSize) {
        const group = similarIndices.map(idx => ({
          id: questions[idx].id,
          content: questions[idx].content,
          similarity: similarIndices[0] === idx ? 1 : 
            calculateSimilarity(q1.content, questions[idx].content).combined
        }));
        
        // 按相似度降序排序
        group.sort((a, b) => b.similarity - a.similarity);
        
        duplicates.push({
          representative: group[0],
          count: group.length,
          questions: group,
          averageSimilarity: parseFloat((group.reduce((sum, q) => sum + q.similarity, 0) / group.length).toFixed(4))
        });
      }
    });
    
    // 按组大小降序排序
    return duplicates.sort((a, b) => b.count - a.count);
    
  } catch (error) {
    logger.error('查找重复问题时出错:', error);
    return [];
  }
}

module.exports = {
  preprocessText,
  cosineSimilarity,
  jaccardSimilarity,
  editDistanceSimilarity,
  calculateSimilarity,
  findSimilarQuestions,
  findDuplicateQuestions
};
