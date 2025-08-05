const logger = require('./utils/logger');
const feedbackLoop = require('./services/feedback/loop');

class AppInitializer {
  constructor() {
    this.logger = logger.child({ module: 'AppInitializer' });
    this.isInitialized = false;
  }

  /**
   * 初始化应用程序
   * @param {Object} options - 配置选项
   */
  async initialize(options = {}) {
    if (this.isInitialized) {
      this.logger.warn('应用程序已经初始化');
      return;
    }

    try {
      this.logger.info('正在初始化应用程序...');
      
      // 1. 初始化数据库连接
      await this.initializeDatabase();
      
      // 2. 启动反馈循环
      if (process.env.ENABLE_FEEDBACK_LOOP !== 'false') {
        await this.startFeedbackLoop(options.feedbackLoop);
      }
      
      // 3. 其他初始化任务...
      
      this.isInitialized = true;
      this.logger.info('应用程序初始化完成');
      
    } catch (error) {
      this.logger.error('应用程序初始化失败:', error);
      throw error;
    }
  }

  /**
   * 初始化数据库连接
   * @private
   */
  async initializeDatabase() {
    // 这里可以添加数据库连接初始化代码
    // 例如: await prisma.$connect();
    this.logger.info('数据库连接已初始化');
  }

  /**
   * 启动反馈循环
   * @private
   */
  async startFeedbackLoop(options = {}) {
    try {
      this.logger.info('正在启动反馈循环...');
      
      // 启动反馈循环
      await feedbackLoop.start({
        interval: options.interval || 24 * 60 * 60 * 1000, // 默认每天运行一次
        runOnStart: options.runOnStart !== false, // 默认立即运行一次
        projectId: options.projectId // 可选，指定项目ID
      });
      
      this.logger.info('反馈循环已启动');
      
    } catch (error) {
      this.logger.error('启动反馈循环时出错:', error);
      throw error;
    }
  }

  /**
   * 优雅关闭应用程序
   */
  async shutdown() {
    if (!this.isInitialized) {
      return;
    }

    this.logger.info('正在关闭应用程序...');
    
    try {
      // 停止反馈循环
      if (feedbackLoop && typeof feedbackLoop.stop === 'function') {
        feedbackLoop.stop();
      }
      
      // 关闭数据库连接
      // 例如: await prisma.$disconnect();
      
      this.isInitialized = false;
      this.logger.info('应用程序已关闭');
      
    } catch (error) {
      this.logger.error('关闭应用程序时出错:', error);
      throw error;
    }
  }
}

// 创建单例实例
const appInitializer = new AppInitializer();

// 处理进程退出事件
process.on('SIGINT', async () => {
  await appInitializer.shutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await appInitializer.shutdown();
  process.exit(0);
});

module.exports = appInitializer;
