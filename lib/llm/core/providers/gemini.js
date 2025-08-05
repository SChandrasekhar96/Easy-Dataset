
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import BaseClient from './base.js';

class GeminiClient extends BaseClient {
  constructor(config) {
    super(config);
    this.gemini = createGoogleGenerativeAI({
      apiKey: this.apiKey,
    });
  }

  _getModel() {
    return this.gemini(this.model);
  }
}

module.exports = GeminiClient;
