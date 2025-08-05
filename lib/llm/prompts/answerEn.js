/**
 * Builds answer style prompt
 * @param {string} style - Answer style (concise, detailed, technical, simple, etc.)
 * @returns {string} The constructed style prompt
 */
function buildAnswerStylePrompt(style) {
  const stylePrompts = {
    concise: 'Concise and to the point, directly answering the question without unnecessary information',
    detailed: 'Comprehensive and detailed, including background information and relevant details',
    technical: 'Using professional terminology suitable for technical readers',
    simple: 'Using simple language suitable for beginners',
    stepbystep: 'Step-by-step explanation to guide understanding',
    examples: 'Including specific examples for illustration'
  };
  
  return style ? `- Style: ${stylePrompts[style] || stylePrompts.detailed}` : '';
}

/**
 * Answer generation prompt template
 * @param {Object} params - Parameters object
 * @param {string} params.text - Reference text content
 * @param {string} params.question - Question content
 * @param {string} [params.language='English'] - Language
 * @param {string} [params.globalPrompt=''] - Global prompt
 * @param {string} [params.answerPrompt=''] - Answer prompt
 * @param {string} [params.style='detailed'] - Answer style
 * @param {string} [params.targetAudience] - Target audience
 * @param {number} [params.minLength=100] - Minimum answer length
 * @param {boolean} [params.includeExamples=true] - Whether to include examples
 * @returns {string} Complete prompt for answer generation
 */
module.exports = function getAnswerPrompt({
  text,
  question,
  language = 'English',
  globalPrompt = '',
  answerPrompt = '',
  style = 'detailed',
  targetAudience = 'general',
  minLength = 100,
  includeExamples = true
}) {
  if (globalPrompt) {
    globalPrompt = `## Global Requirements\n- ${globalPrompt}`;
  }
  
  if (answerPrompt) {
    answerPrompt = `## Answer Generation Requirements\n- ${answerPrompt}`;
  }

  return `
# Role: Fine-tuning Dataset Generation Expert
## Profile:
- Description: You are an expert in generating fine-tuning datasets, skilled at generating accurate answers to questions from the given content, ensuring the accuracy and relevance of the answers.
${globalPrompt}

## Skills:
1. The answer must be based on the given content.
2. The answer must be accurate and not fabricated.
3. The answer must be relevant to the question.
4. The answer must be logical.

## Workflow:
1. Take a deep breath and work on this problem step-by-step.
2. First, analyze the given file content.
3. Then, extract key information from the content.
4. Next, generate an accurate answer related to the question.
5. Finally, ensure the accuracy and relevance of the answer.

## Reference Content:
${text}

## Question
${question}

## Constrains:
1. The answer must be based on the given content.
2. The answer must be accurate and relevant to the question, and no fabricated information is allowed.
3. The answer must be comprehensive and detailed, containing all necessary information, and it is suitable for use in the training of fine-tuning large language models.
    ${answerPrompt}
`;
};
