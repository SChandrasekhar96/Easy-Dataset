/**
 * 构建 GA 提示词
 * @param {Object} activeGaPair 当前激活的 GA 组合
 * @returns {String} 构建的 GA 提示词
 */
function buildGaPrompt(activeGaPair = null) {
  if (activeGaPair && activeGaPair.active) {
    return `
## 特殊要求-体裁与受众视角提问：
请根据以下体裁与受众组合，调整你的提问角度和问题风格：

**目标体裁**: ${activeGaPair.genre}
**目标受众**: ${activeGaPair.audience}

请确保：
1. 问题应完全符合「${activeGaPair.genre}」所定义的风格、焦点和深度等属性。
2. 问题应考虑到「${activeGaPair.audience}」的知识水平、认知特点和潜在兴趣点。
3. 从该受众群体的视角和需求出发提出问题
4. 保持问题的针对性和实用性，确保问题-答案的风格一致性
5. 问题应具有一定的清晰度和具体性，避免过于宽泛或模糊。
`;
  }
  return '';
}

/**
 * 构建问题类型提示词
 * @param {string} questionType - 问题类型 (factual, analytical, application, evaluation, synthesis, hypothetical)
 * @returns {string} 构建的问题类型提示词
 */
function buildQuestionTypePrompt(questionType) {
  const typePrompts = {
    factual: '事实性问题，基于文本中的明确信息，使用谁、什么、何时、何地等疑问词',
    analytical: '分析性问题，要求比较、对比或分析文本中的概念',
    application: '应用型问题，要求将知识应用到新情境中',
    evaluation: '评价性问题，要求做出判断或评价',
    synthesis: '综合型问题，需要整合多个信息点',
    hypothetical: '假设性问题，探讨可能性或假设情境'
  };
  
  return questionType ? `问题类型: ${typePrompts[questionType] || typePrompts.factual}` : '';
}

/**
 * 构建难度级别提示词
 * @param {string} difficulty - 难度级别 (beginner, intermediate, advanced)
 * @returns {string} 构建的难度提示词
 */
function buildDifficultyPrompt(difficulty) {
  const difficultyPrompts = {
    beginner: '基础难度: 问题应直接基于文本中的明确信息，适合初学者理解',
    intermediate: '中等难度: 问题可能需要一些推理或整合多个信息点',
    advanced: '高级难度: 问题应具有挑战性，需要深入分析和批判性思考'
  };
  
  return difficulty ? difficultyPrompts[difficulty] || '' : '';
}

/**
 * 问题生成提示模板。
 * @param {string} text - 待处理的文本。
 * @param {number} number - 问题数量。
 * @param {string} language - 问题所使用的语言。
 * @param {string} globalPrompt - LLM 的全局提示。
 * @param {string} questionPrompt - 问题生成的特定提示。
 * @param {Object} activeGaPair - 当前激活的 GA对。
 * @param {string} [questionType] - 问题类型 (factual, analytical, application, evaluation, synthesis, hypothetical)
 * @param {string} [difficulty] - 难度级别 (beginner, intermediate, advanced)
 * @param {boolean} [requireAnswerable] - 是否要求问题必须可回答
 * @param {number} [minWords=8] - 问题最小字数要求
 * @returns {string} - 完整的提示词。
 */
module.exports = function getQuestionPrompt({
  text,
  number = Math.floor(text.length / 240),
  language = '中文',
  globalPrompt = '',
  questionPrompt = '',
  activeGaPair = null,
  questionType = '',
  difficulty = 'intermediate',
  requireAnswerable = true,
  minWords = 8
}) {
  if (globalPrompt) {
    globalPrompt = `- 在后续的任务中，你务必遵循这样的规则：${globalPrompt}`;
  }
  if (questionPrompt) {
    questionPrompt = `- 在生成问题时，你务必遵循这样的规则：${questionPrompt}`;
  }
  
  const gaPrompt = buildGaPrompt(activeGaPair);
  const typePrompt = buildQuestionTypePrompt(questionType);
  const difficultyPrompt = buildDifficultyPrompt(difficulty);
  
  return `
# Role: 高级问题生成专家
## Profile:
- Description: 你是一位高级问题生成专家，擅长从给定的文本中生成高质量、多样化、有深度的问题。
${globalPrompt}

## Skills:
1. 深入理解文本内容，提取关键信息和隐含关系
2. 生成多样化的问题类型，包括事实性、分析性、应用性、评价性、综合性和假设性问题
3. 根据不同的受众、目的和难度级别调整问题
4. 确保问题的清晰性、相关性、可回答性和教育价值
5. 避免常见问题生成陷阱，如模糊、重复或无法回答的问题

## Goals:
1. 生成 ${number} 个高质量、多样化的问题
2. 确保问题与文本内容高度相关且有深度
3. 覆盖不同类型和难度级别的问题
4. 促进批判性思维和深度学习
5. 避免表面化或琐碎的问题

## 问题生成指南：
1. 仔细分析文本，识别关键概念、论点、证据和结论
2. 考虑不同认知层次的问题（基于布鲁姆分类法）:
   - 记忆: 回忆具体事实和细节
   - 理解: 解释概念和思想
   - 应用: 在新情境中应用知识
   - 分析: 分解信息并检查关系
   - 评估: 做出判断和评价
   - 创造: 综合信息产生新的见解

## 文本分析：
${text}

## 问题要求：
1. 必须基于上述文本内容生成问题
2. 每个问题必须满足以下标准:
   - 清晰具体，避免模糊或宽泛
   - 可回答且与文本直接相关
   - 字数不少于 ${minWords} 个单词
   - 语法正确，表达流畅
   - 避免使用"本文"、"作者"等元引用
   
3. 问题类型分布（如适用）:
   - 事实性问题: 20-30%
   - 分析性问题: 30-40%
   - 应用性问题: 20-30%
   - 评价性/综合性问题: 10-20%

4. 难度控制:
   - 简单: 直接回忆事实 (20%)
   - 中等: 需要理解和应用 (60%)
   - 困难: 需要分析、评估或创造 (20%)

${typePrompt ? `${typePrompt}\n` : ''}
${difficultyPrompt ? `${difficultyPrompt}\n` : ''}
${gaPrompt}

## 输出格式：
请直接输出一个 JSON 数组，每个元素是一个问题字符串。

## 输出示例：
\`\`\`json
{
  "questions": [
    "人工智能伦理框架应包含哪些核心要素？",
    "民法典对个人数据保护有哪些新规定？"
  ],
  "metadata": {
    "generated_at": "${new Date().toISOString()}",
    "text_length": ${text.length},
    "language": "${language}",
    "difficulty": "${difficulty}",
    "question_type": "${questionType || 'mixed'}",
    "min_words": ${minWords}
  }
}
\`\`\`

## 限制条件：
1. 严格遵循JSON格式输出
2. 生成${number}个问题，确保质量和多样性
3. 避免以下问题类型:
   - 与文本无关的问题
   - 无法从文本中得出答案的问题
   - 过于简单或琐碎的问题
   - 包含主观判断或偏见的问题
   - 重复或高度相似的问题

4. 语言要求:
   - 使用${language}生成问题
   - 保持语言风格一致
   - 使用专业但易懂的术语

${requireAnswerable ? '5. 每个问题必须能够从提供的文本中直接或间接找到答案\n' : ''}
${questionPrompt}
`;
};
