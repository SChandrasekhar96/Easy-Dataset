const { PrismaClient } = require('@prisma/client');
const logger = require('../utils/logger');
const feedbackService = require('./feedback');
const feedbackAnalyzer = require('./feedbackAnalyzer');
const promptService = require('./promptService'); // 假设有一个处理提示模板的服务

const prisma = new PrismaClient();

class FeedbackLoop {
  constructor() {
    this.logger = logger.child({ module: 'FeedbackLoop' });
    this.isRunning = false;
    this.lastRun = null;
  }

  /**
   * 启动反馈循环
   * @param {Object} options - 配置选项
   */
  async start(options = {}) {
    const {
      interval = 24 * 60 * 60 * 1000, // 默认每天运行一次
      runOnStart = true,
      projectId = null
    } = options;

    this.logger.info('启动反馈循环', { interval });

    // 立即运行一次
    if (runOnStart) {
      await this.run(projectId);
    }

    // 设置定时器
    this.intervalId = setInterval(() => {
      this.run(projectId).catch(error => {
        this.logger.error('反馈循环执行出错:', error);
      });
    }, interval);
  }

  /**
   * 停止反馈循环
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.logger.info('已停止反馈循环');
    }
  }

  /**
   * 执行反馈循环
   * @param {string} projectId - 项目ID
   */
  async run(projectId = null) {
    if (this.isRunning) {
      this.logger.warn('反馈循环已在运行中');
      return;
    }

    this.isRunning = true;
    const startTime = Date.now();
    this.logger.info('开始执行反馈循环');

    try {
      // 1. 获取所有项目或指定项目
      const projects = projectId 
        ? [await prisma.project.findUnique({ where: { id: projectId } })]
        : await prisma.project.findMany();

      if (!projects || projects.length === 0) {
        this.logger.warn('没有找到项目');
        return;
      }

      // 2. 处理每个项目的反馈
      for (const project of projects) {
        if (!project) continue;
        
        try {
          await this.processProjectFeedback(project);
        } catch (error) {
          this.logger.error(`处理项目 ${project.id} 的反馈时出错:`, error);
        }
      }

      // 3. 记录运行时间
      const duration = (Date.now() - startTime) / 1000;
      this.lastRun = new Date();
      this.logger.info(`反馈循环执行完成，耗时 ${duration.toFixed(2)} 秒`);
      
    } catch (error) {
      this.logger.error('反馈循环执行失败:', error);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * 处理单个项目的反馈
   * @private
   * @param {Object} project - 项目对象
   */
  async processProjectFeedback(project) {
    this.logger.info(`处理项目反馈: ${project.name} (${project.id})`);
    
    // 1. 分析反馈
    const analysis = await feedbackAnalyzer.analyzeProjectFeedback(project.id);
    
    // 2. 根据分析结果更新系统
    await this.updateSystemBasedOnFeedback(project.id, analysis);
    
    // 3. 记录分析结果
    await this.recordAnalysis(project.id, analysis);
  }

  /**
   * 根据反馈分析结果更新系统
   * @private
   * @param {string} projectId - 项目ID
   * @param {Object} analysis - 反馈分析结果
   */
  async updateSystemBasedOnFeedback(projectId, analysis) {
    const updates = [];
    
    // 1. 处理低分反馈
    const lowRatingCount = (analysis.byRating[1] || 0) + (analysis.byRating[2] || 0);
    if (lowRatingCount > 0) {
      updates.push(this.handleLowRatings(projectId, analysis));
    }
    
    // 2. 处理负面情绪
    if (analysis.bySentiment.NEGATIVE > 0) {
      updates.push(this.handleNegativeSentiment(projectId, analysis));
    }
    
    // 3. 处理常见问题
    if (analysis.issues && analysis.issues.length > 0) {
      updates.push(this.handleCommonIssues(projectId, analysis));
    }
    
    // 4. 处理用户建议
    if (analysis.suggestions && analysis.suggestions.length > 0) {
      updates.push(this.handleSuggestions(projectId, analysis));
    }
    
    // 5. 更新提示模板
    updates.push(this.updatePrompts(projectId, analysis));
    
    // 并行执行所有更新
    await Promise.all(updates);
  }

  /**
   * 处理低分反馈
   * @private
   */
  async handleLowRatings(projectId, analysis) {
    try {
      this.logger.info(`处理低分反馈，共 ${analysis.byRating[1] + analysis.byRating[2]} 条`);
      
      // 获取低分反馈
      const { items: lowRatingFeedback } = await feedbackService.getProjectFeedback(projectId, {
        rating: { in: [1, 2] },
        limit: 50 // 限制数量
      });
      
      // 分析低分原因
      const reasons = this.analyzeLowRatingReasons(lowRatingFeedback);
      
      // 更新系统配置或提示
      if (reasons.length > 0) {
        await this.adjustSystemForLowRatings(projectId, reasons);
      }
      
      return { success: true, reasons };
      
    } catch (error) {
      this.logger.error('处理低分反馈时出错:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 分析低分原因
   * @private
   */
  analyzeLowRatingReasons(feedbacks) {
    const reasons = {
      inaccurate: 0,    // 不准确
      irrelevant: 0,    // 不相关
      unclear: 0,       // 不清晰
      incomplete: 0,    // 不完整
      other: 0          // 其他
    };
    
    const keywords = {
      inaccurate: ['不准确', '错误', '不对', '有问题', 'bug'],
      irrelevant: ['不相关', '无关', '跑题', '偏离'],
      unclear: ['不清楚', '模糊', '难懂', '晦涩', '不明白'],
      incomplete: ['不完整', '缺少', '遗漏', '不全面']
    };
    
    feedbacks.forEach(feedback => {
      if (!feedback.content) {
        reasons.other++;
        return;
      }
      
      const text = feedback.content.toLowerCase();
      let matched = false;
      
      for (const [reason, terms] of Object.entries(keywords)) {
        if (terms.some(term => text.includes(term))) {
          reasons[reason]++;
          matched = true;
          break;
        }
      }
      
      if (!matched) {
        reasons.other++;
      }
    });
    
    return Object.entries(reasons)
      .filter(([_, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => ({ reason, count }));
  }

  /**
   * 根据低分原因调整系统
   * @private
   */
  async adjustSystemForLowRatings(projectId, reasons) {
    const updates = [];
    
    for (const { reason, count } of reasons) {
      try {
        switch (reason) {
          case 'inaccurate':
            // 更新提示以提高准确性
            updates.push(
              promptService.updatePrompt(projectId, 'question', {
                instructions: '请确保生成的答案准确无误，基于可靠的信息来源。',
                constraints: '避免猜测，只提供经过验证的信息。'
              })
            );
            break;
            
          case 'irrelevant':
            // 更新提示以提高相关性
            updates.push(
              promptService.updatePrompt(projectId, 'question', {
                instructions: '确保问题与上下文高度相关。',
                constraints: '避免生成与主题无关的问题。'
              })
            );
            break;
            
          case 'unclear':
            // 更新提示以提高清晰度
            updates.push(
              promptService.updatePrompt(projectId, 'answer', {
                instructions: '提供清晰、简洁的答案，避免使用过于复杂的术语。',
                constraints: '确保答案易于理解。'
              })
            );
            break;
            
          case 'incomplete':
            // 更新提示以提高完整性
            updates.push(
              promptService.updatePrompt(projectId, 'answer', {
                instructions: '提供全面、完整的答案，涵盖所有关键点。',
                constraints: '确保答案没有遗漏重要信息。'
              })
            );
            break;
        }
      } catch (error) {
        this.logger.error(`调整系统以处理低分原因时出错 (${reason}):`, error);
      }
    }
    
    await Promise.all(updates);
  }

  /**
   * 处理负面情绪
   * @private
   */
  async handleNegativeSentiment(projectId, analysis) {
    try {
      this.logger.info(`处理负面情绪反馈，共 ${analysis.bySentiment.NEGATIVE} 条`);
      
      // 获取负面反馈
      const { items: negativeFeedback } = await feedbackService.getProjectFeedback(projectId, {
        sentiment: 'NEGATIVE',
        limit: 50 // 限制数量
      });
      
      // 分析负面情绪原因
      const reasons = this.analyzeNegativeSentiment(negativeFeedback);
      
      // 更新系统配置或提示
      if (reasons.length > 0) {
        await this.adjustSystemForNegativeSentiment(projectId, reasons);
      }
      
      return { success: true, reasons };
      
    } catch (error) {
      this.logger.error('处理负面情绪反馈时出错:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 分析负面情绪原因
   * @private
   */
  analyzeNegativeSentiment(feedbacks) {
    const reasons = {
      tone: 0,          // 语气问题
      complexity: 0,    // 复杂度问题
      length: 0,        // 长度问题
      relevance: 0,     // 相关性问题
      other: 0          // 其他
    };
    
    const keywords = {
      tone: ['不友好', '冒犯', '粗鲁', '不专业', '傲慢'],
      complexity: ['太复杂', '太难', '太简单', '太基础', '太高级'],
      length: ['太长', '太短', '啰嗦', '不完整', '不详细'],
      relevance: ['不相关', '跑题', '无关', '偏离']
    };
    
    feedbacks.forEach(feedback => {
      if (!feedback.content) {
        reasons.other++;
        return;
      }
      
      const text = feedback.content.toLowerCase();
      let matched = false;
      
      for (const [reason, terms] of Object.entries(keywords)) {
        if (terms.some(term => text.includes(term))) {
          reasons[reason]++;
          matched = true;
          break;
        }
      }
      
      if (!matched) {
        reasons.other++;
      }
    });
    
    return Object.entries(reasons)
      .filter(([_, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => ({ reason, count }));
  }

  /**
   * 根据负面情绪调整系统
   * @private
   */
  async adjustSystemForNegativeSentiment(projectId, reasons) {
    const updates = [];
    
    for (const { reason, count } of reasons) {
      try {
        switch (reason) {
          case 'tone':
            // 调整语气
            updates.push(
              promptService.updatePrompt(projectId, 'answer', {
                style: '专业且友好',
                constraints: '使用礼貌、尊重和专业的语气。'
              })
            );
            break;
            
          case 'complexity':
            // 调整复杂度
            updates.push(
              promptService.updatePrompt(projectId, 'answer', {
                style: '适合目标受众',
                constraints: '根据目标受众调整技术术语和解释的深度。'
              })
            );
            break;
            
          case 'length':
            // 调整长度
            updates.push(
              promptService.updatePrompt(projectId, 'answer', {
                style: '简洁明了',
                constraints: '提供足够详细但不冗长的答案。'
              })
            );
            break;
        }
      } catch (error) {
        this.logger.error(`调整系统以处理负面情绪时出错 (${reason}):`, error);
      }
    }
    
    await Promise.all(updates);
  }

  /**
   * 处理常见问题
   * @private
   */
  async handleCommonIssues(projectId, analysis) {
    try {
      this.logger.info(`处理常见问题，共 ${analysis.issues.length} 个`);
      
      // 分析问题类型
      const issueTypes = this.analyzeIssueTypes(analysis.issues);
      
      // 更新系统配置或提示
      if (issueTypes.length > 0) {
        await this.adjustSystemForCommonIssues(projectId, issueTypes);
      }
      
      return { success: true, issueTypes };
      
    } catch (error) {
      this.logger.error('处理常见问题时出错:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 分析问题类型
   * @private
   */
  analyzeIssueTypes(issues) {
    const issueTypes = {
      technical: 0,     // 技术问题
      content: 0,       // 内容问题
      interface: 0,     // 界面问题
      performance: 0,   // 性能问题
      other: 0          // 其他问题
    };
    
    const keywords = {
      technical: ['错误', 'bug', '崩溃', '异常', '失败'],
      content: ['不准确', '过时', '错误', '不正确', '不完整'],
      interface: ['界面', 'UI', 'UX', '按钮', '布局', '设计'],
      performance: ['慢', '卡顿', '加载', '响应', '性能']
    };
    
    issues.forEach(issue => {
      const text = (issue.content || '').toLowerCase();
      let matched = false;
      
      for (const [type, terms] of Object.entries(keywords)) {
        if (terms.some(term => text.includes(term))) {
          issueTypes[type]++;
          matched = true;
          break;
        }
      }
      
      if (!matched) {
        issueTypes.other++;
      }
    });
    
    return Object.entries(issueTypes)
      .filter(([_, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({ type, count }));
  }

  /**
   * 根据常见问题调整系统
   * @private
   */
  async adjustSystemForCommonIssues(projectId, issueTypes) {
    const updates = [];
    
    for (const { type, count } of issueTypes) {
      try {
        switch (type) {
          case 'technical':
            // 记录技术问题供开发团队查看
            this.logger.warn(`发现 ${count} 个技术问题，请开发团队关注`);
            break;
            
          case 'content':
            // 更新内容审核流程
            updates.push(
              promptService.updatePrompt(projectId, 'content_review', {
                instructions: '加强内容审核，确保信息准确性和时效性。',
                constraints: '所有内容必须经过验证才能发布。'
              })
            );
            break;
            
          case 'interface':
            // 记录界面问题供设计团队查看
            this.logger.warn(`发现 ${count} 个界面问题，请设计团队关注`);
            break;
            
          case 'performance':
            // 记录性能问题
            this.logger.warn(`发现 ${count} 个性能问题，请优化系统性能`);
            break;
        }
      } catch (error) {
        this.logger.error(`调整系统以处理常见问题时出错 (${type}):`, error);
      }
    }
    
    await Promise.all(updates);
  }

  /**
   * 处理用户建议
   * @private
   */
  async handleSuggestions(projectId, analysis) {
    try {
      this.logger.info(`处理用户建议，共 ${analysis.suggestions.length} 条`);
      
      // 分析建议类型
      const suggestionTypes = this.analyzeSuggestionTypes(analysis.suggestions);
      
      // 实施建议
      if (suggestionTypes.length > 0) {
        await this.implementSuggestions(projectId, suggestionTypes, analysis.suggestions);
      }
      
      return { success: true, suggestionTypes };
      
    } catch (error) {
      this.logger.error('处理用户建议时出错:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 分析建议类型
   * @private
   */
  analyzeSuggestionTypes(suggestions) {
    const suggestionTypes = {
      feature: 0,      // 新功能
      improvement: 0,  // 改进
      content: 0,      // 内容更新
      ui: 0,           // 界面改进
      other: 0         // 其他
    };
    
    const keywords = {
      feature: ['添加', '增加', '新功能', '新特性', '希望有'],
      improvement: ['改进', '优化', '提升', '加强', '完善'],
      content: ['更新', '添加', '更多', '示例', '说明'],
      ui: ['界面', 'UI', 'UX', '设计', '布局', '按钮']
    };
    
    suggestions.forEach(suggestion => {
      const text = (suggestion.content || '').toLowerCase();
      let matched = false;
      
      for (const [type, terms] of Object.entries(keywords)) {
        if (terms.some(term => text.includes(term))) {
          suggestionTypes[type]++;
          matched = true;
          break;
        }
      }
      
      if (!matched) {
        suggestionTypes.other++;
      }
    });
    
    return Object.entries(suggestionTypes)
      .filter(([_, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({ type, count }));
  }

  /**
   * 实施用户建议
   * @private
   */
  async implementSuggestions(projectId, suggestionTypes, suggestions) {
    const updates = [];
    
    for (const { type, count } of suggestionTypes) {
      try {
        switch (type) {
          case 'feature':
            // 记录功能请求
            this.logger.info(`收到 ${count} 条新功能建议，请产品团队评估`);
            break;
            
          case 'improvement':
            // 实施改进建议
            updates.push(
              promptService.updatePrompt(projectId, 'answer', {
                instructions: '根据用户反馈持续改进回答质量。',
                constraints: '不断优化回答的准确性、相关性和清晰度。'
              })
            );
            break;
            
          case 'content':
            // 更新内容
            updates.push(
              promptService.updatePrompt(projectId, 'content', {
                instructions: '根据用户建议更新和扩展内容。',
                constraints: '确保内容全面、准确且易于理解。'
              })
            );
            break;
            
          case 'ui':
            // 记录UI改进建议
            this.logger.info(`收到 ${count} 条UI改进建议，请设计团队评估`);
            break;
        }
      } catch (error) {
        this.logger.error(`实施用户建议时出错 (${type}):`, error);
      }
    }
    
    // 如果有具体的建议内容，可以记录到知识库中
    if (suggestions.length > 0) {
      try {
        await this.recordSuggestions(projectId, suggestions);
      } catch (error) {
        this.logger.error('记录用户建议时出错:', error);
      }
    }
    
    await Promise.all(updates);
  }

  /**
   * 更新提示模板
   * @private
   */
  async updatePrompts(projectId, analysis) {
    try {
      this.logger.info('根据反馈更新提示模板');
      
      // 根据反馈分析结果更新提示
      const updates = [];
      
      // 1. 更新问题生成提示
      if (analysis.byType.QUESTION) {
        const questionAnalysis = await feedbackAnalyzer.getTypeAnalysis(projectId, 'QUESTION');
        
        // 如果有低分问题，更新提示以提高质量
        if ((questionAnalysis.ratings[1] || 0) + (questionAnalysis.ratings[2] || 0) > 0) {
          updates.push(
            promptService.updatePrompt(projectId, 'question_generation', {
              instructions: '生成高质量、多样化的问题。',
              constraints: '避免生成模糊、重复或不相关的问题。'
            })
          );
        }
      }
      
      // 2. 更新答案生成提示
      if (analysis.byType.ANSWER) {
        const answerAnalysis = await feedbackAnalyzer.getTypeAnalysis(projectId, 'ANSWER');
        
        // 如果有低分答案，更新提示以提高质量
        if ((answerAnalysis.ratings[1] || 0) + (answerAnalysis.ratings[2] || 0) > 0) {
          updates.push(
            promptService.updatePrompt(projectId, 'answer_generation', {
              instructions: '提供准确、全面、清晰的答案。',
              constraints: '确保答案基于可靠的信息来源，并以用户友好的方式呈现。'
            })
          );
        }
      }
      
      await Promise.all(updates);
      
      return { success: true };
      
    } catch (error) {
      this.logger.error('更新提示模板时出错:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 记录分析结果
   * @private
   */
  async recordAnalysis(projectId, analysis) {
    try {
      // 将分析结果保存到数据库
      await prisma.feedbackAnalysis.create({
        data: {
          id: require('crypto').randomUUID(),
          projectId,
          data: analysis,
          summary: analysis.summary,
          actionItems: analysis.actionItems,
          createdAt: new Date()
        }
      });
      
      this.logger.info('已记录反馈分析结果');
      
    } catch (error) {
      this.logger.error('记录反馈分析结果时出错:', error);
    }
  }

  /**
   * 记录用户建议
   * @private
   */
  async recordSuggestions(projectId, suggestions) {
    try {
      // 将建议保存到数据库
      await prisma.suggestion.createMany({
        data: suggestions.map(suggestion => ({
          id: require('crypto').randomUUID(),
          projectId,
          content: suggestion.content,
          type: suggestion.type,
          rating: suggestion.rating,
          sentiment: suggestion.sentiment,
          metadata: {},
          status: 'PENDING',
          createdAt: new Date()
        })),
        skipDuplicates: true
      });
      
      this.logger.info(`已记录 ${suggestions.length} 条用户建议`);
      
    } catch (error) {
      this.logger.error('记录用户建议时出错:', error);
      throw error;
    }
  }
}

// 创建单例实例
const feedbackLoop = new FeedbackLoop();

// 导出单例
module.exports = feedbackLoop;
