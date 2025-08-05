/**
 * 构建答案风格提示词
 * @param {string} style - 答案风格 (concise, detailed, technical, simple, etc.)
 * @returns {string} 构建的风格提示词
 */
function buildAnswerStylePrompt(style) {
  const stylePrompts = {
    concise: '简洁明了，直接回答问题，不包含冗余信息',
    detailed: '详细全面，包含背景信息和相关细节',
    technical: '使用专业术语，适合技术背景的读者',
    simple: '使用简单语言，适合初学者理解',
    stepbystep: '分步解释，逐步引导读者理解',
    examples: '包含具体示例帮助说明'
  };
  
  return style ? `- 风格: ${stylePrompts[style] || stylePrompts.detailed}` : '';
}

/**
 * 答案生成提示模板
 * @param {Object} params - 参数对象
 * @param {string} params.text - 参考文本内容
 * @param {string} params.question - 问题内容
 * @param {string} [params.language='中文'] - 语言
 * @param {string} [params.globalPrompt=''] - 全局提示词
 * @param {string} [params.answerPrompt=''] - 答案提示词
 * @param {string} [params.style='detailed'] - 答案风格
 * @param {string} [params.targetAudience] - 目标读者
 * @param {number} [params.minLength=50] - 答案最小长度
 * @param {boolean} [params.includeExamples=true] - 是否包含示例
 * @returns {string} 完整的提示词
 */
module.exports = function getAnswerPrompt({ 
  text, 
  question, 
  language = '中文', 
  globalPrompt = '', 
  answerPrompt = '',
  style = 'detailed',
  targetAudience = 'general',
  minLength = 50,
  includeExamples = true
}) {
  // 处理全局提示词
  if (globalPrompt) {
    globalPrompt = `## 全局要求
- ${globalPrompt}`;
  }
  
  // 处理特定答案提示词
  if (answerPrompt) {
    answerPrompt = `## 特定要求
- ${answerPrompt}`;
  }
  
  // 构建风格提示
  const stylePrompt = buildAnswerStylePrompt(style);
  
  // 构建目标读者提示
  const audiencePrompt = targetAudience ? `
## 目标读者
- 答案应适合${targetAudience}理解` : '';
  
  // 构建示例部分
  const examplesSection = includeExamples ? `
## 示例要求
- 如果适用，提供1-2个具体示例
- 示例应清晰展示概念的应用
- 示例应来自或基于参考内容` : '';
  
  return `
# Role: 高级答案生成专家
## Profile:
- Description: 你是一位高级答案生成专家，擅长根据提供的参考内容，生成准确、全面、有深度的答案。

## 核心能力:
1. 深入理解问题意图和背景
2. 从参考内容中提取关键信息
3. 组织信息形成连贯、有逻辑的答案
4. 根据受众调整表达方式和深度
5. 确保信息的准确性和可靠性

## 工作流程:
1. 仔细阅读并理解问题
2. 分析参考内容，识别相关信息
3. 组织信息结构，确保逻辑清晰
4. 生成答案，确保准确性和完整性
5. 检查并优化答案质量

## 参考内容:
${text}

## 待回答问题:
${question}

## 答案要求:
1. 内容要求:
   - 必须完全基于提供的参考内容
   - 必须直接回答问题
   - 必须准确无误，不包含猜测或编造
   - 必须完整覆盖问题的各个方面
   
2. 结构要求:
   - 答案应结构清晰，段落分明
   - 使用适当的过渡词确保行文流畅
   - 重点信息应突出显示
   
3. 语言要求:
   - 使用${language}回答
   - 语言表达清晰准确
   - 避免使用模糊或不确定的表述
   - 避免使用"根据参考内容"等引用性表述
   
4. 长度要求:
   - 答案长度不少于${minLength}字
   - 确保内容充实但不冗余
   
${stylePrompt ? stylePrompt + '\n' : ''}

## 输出格式:
请直接输出一个 JSON 对象，包含以下字段：
\`\`\`json
{
  "answer": "生成的答案",
  "key_points": ["要点1", "要点2", "要点3"],
  "metadata": {
    "language": "${language}",
    "style": "${style}",
    "generated_at": "${new Date().toISOString()}",
    "answer_length": 0
  }
}
\`\`\`

## 注意事项:
1. 确保答案的准确性和可靠性
2. 避免抄袭，用自己的话重新组织内容
3. 如果参考内容中没有足够信息，请说明无法回答
4. 保持客观中立，避免个人观点和偏见
5. 确保答案对${targetAudience}友好

${globalPrompt}
${answerPrompt}
${audiencePrompt}
${examplesSection}
`;
};
